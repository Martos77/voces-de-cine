// =====================================================================
// MODELO: RECOMENDACIONES (F22–F24)
// =====================================================================
// Recomienda películas a partir de lo que le ha gustado al usuario.
//
// 1. Películas de partida ("base"): las favoritas, las valoradas con
//    4 o 5 estrellas, las vistas que no ha valorado mal y las que ha
//    respondido en Match con "me gusta" o "me apetece". Las favoritas,
//    las de 4-5 estrellas y las de "me gusta" cuentan el doble (peso 2).
//    Una película con "no me gusta" nunca es de partida.
// 2. Cada película candidata suma puntos por lo que tiene en común:
//      - sus géneros (según cuánto le gustan) ..... hasta 5 por género
//      - una voz de una película de partida ....... hasta 3 × peso
//      - un actor original de una película base ... 2 × peso
//      - una voz de sus voces favoritas ........... 3
//      - uno de sus actores favoritos ............. 3
//      - cada género que NO le gusta .............. −5
//    Los géneros y los actores favoritos salen del cuestionario
//    "Tus gustos"; los géneros que gustan se suman a los de sus películas.
//    Tras las pruebas con usuarios, los géneros pesan más que las voces
//    (una película se elige sobre todo por su género), y una voz cuenta
//    más cuanto más importantes son los personajes en sus dos películas:
//    no es lo mismo compartir la voz del protagonista que la de un
//    secundario. Las voces y los actores tienen un tope por película,
//    para que una saga con muchas voces en común no lo tape todo.
// 3. Se ordenan por puntos (y, si empatan, por popularidad). Cada una
//    lleva el motivo que más ha pesado y, si es por sus géneros, también
//    lo siguiente que más pesa entre las voces y los actores:
//    "Por tus géneros: Acción, Aventura · Comparte la voz de Woody (Toy Story)".
// 4. Sin historial (o si faltan), se completa con las más populares.
//
// Nunca se recomienda una película que el usuario ya tenga en sus
// listas (vista, favorita o pendiente).
// =====================================================================

const db = require('../config/db');
const { primeraSinVer } = require('../services/sagas');

// Cuántas películas se recomiendan como máximo
const LIMITE = 12;

// Puntos de cada tipo de coincidencia y tope por película
const PUNTOS = { genero: 5, voz: 3, actor: 2, vozFavorita: 3, actorFavorito: 3, generoNo: -5 };
const TOPES = { voz: 5, actor: 4, vozFavorita: 3, actorFavorito: 3 };

// Lo que suma a la proporción de un género que el usuario ha dicho que
// le gusta en "Tus gustos" (como si fuera más de la mitad de sus películas)
const BONUS_GENERO_ELEGIDO = 0.6;

/**
 * Importancia de un personaje según su posición en el reparto (orden,
 * empezando en 0): protagonistas 1, secundarios 0,6 y el resto 0,25.
 */
function importancia(orden) {
  if (orden === null || orden === undefined) return 0.25;
  if (orden <= 2) return 1;
  if (orden <= 6) return 0.6;
  return 0.25;
}

// Subconsulta con las películas de partida y su peso.
// Se reutiliza en varias consultas (siempre con el id del usuario como "?").
const BASE = `
  SELECT pelicula_id,
         CASE WHEN favorita OR valoracion >= 4 OR gusto = 1 THEN 2 ELSE 1 END AS peso
    FROM usuarios_peliculas
   WHERE usuario_id = ?
     AND (favorita OR vista OR interes = 1 OR gusto = 1)
     AND (valoracion IS NULL OR valoracion >= 3)
     AND (gusto IS NULL OR gusto = 1)`;

// Condición para descartar las películas que el usuario ya tiene
const NO_SUYA = `
  NOT EXISTS (SELECT 1 FROM usuarios_peliculas up
               WHERE up.usuario_id = ? AND up.pelicula_id = %s)`;

/**
 * Películas con voces que el usuario ha marcado como favoritas.
 */
async function porVocesFavoritas(usuarioId) {
  const [filas] = await db.query(
    `SELECT DISTINCT pe.pelicula_id AS id, ad.nombre AS voz
       FROM usuarios_voces uv
       JOIN actores_doblaje ad ON ad.id = uv.actor_doblaje_id
       JOIN doblajes d         ON d.actor_doblaje_id = uv.actor_doblaje_id AND d.version = 'castellano'
       JOIN personajes pe      ON pe.id = d.personaje_id
      WHERE uv.usuario_id = ?
        AND ${NO_SUYA.replace('%s', 'pe.pelicula_id')}`,
    [usuarioId, usuarioId]
  );
  return filas;
}

/**
 * Películas que comparten voz con alguna película de partida.
 * Es la misma idea que "Con las mismas voces" de la ficha de película,
 * pero partiendo de todas las películas que le han gustado.
 */
async function porVocesCompartidas(usuarioId) {
  const [filas] = await db.query(
    `SELECT DISTINCT pe2.pelicula_id AS id, ad.nombre AS voz,
            origen.titulo AS origen, base.peso,
            pe1.nombre AS personaje, pe1.orden AS orden_origen, pe2.orden AS orden_destino
       FROM (${BASE}) base
       JOIN peliculas origen   ON origen.id = base.pelicula_id
       JOIN personajes pe1     ON pe1.pelicula_id = base.pelicula_id
       JOIN doblajes d1        ON d1.personaje_id = pe1.id AND d1.version = 'castellano'
       JOIN doblajes d2        ON d2.actor_doblaje_id = d1.actor_doblaje_id AND d2.version = 'castellano'
       JOIN personajes pe2     ON pe2.id = d2.personaje_id
       JOIN actores_doblaje ad ON ad.id = d1.actor_doblaje_id
      WHERE ${NO_SUYA.replace('%s', 'pe2.pelicula_id')}`,
    [usuarioId, usuarioId]
  );
  return filas;
}

/**
 * Películas con los mismos actores originales que las de partida.
 * Solo se cuentan los papeles principales (los 5 primeros del reparto),
 * para no recomendar algo por un actor que salía de figurante.
 */
async function porActores(usuarioId) {
  const [filas] = await db.query(
    `SELECT DISTINCT pe2.pelicula_id AS id, ao.nombre AS actor,
            origen.titulo AS origen, base.peso
       FROM (${BASE}) base
       JOIN peliculas origen      ON origen.id = base.pelicula_id
       JOIN personajes pe1        ON pe1.pelicula_id = base.pelicula_id AND pe1.orden < 5
       JOIN personajes pe2        ON pe2.actor_original_id = pe1.actor_original_id AND pe2.orden < 5
       JOIN actores_originales ao ON ao.id = pe1.actor_original_id
      WHERE ${NO_SUYA.replace('%s', 'pe2.pelicula_id')}`,
    [usuarioId, usuarioId]
  );
  return filas;
}

/**
 * Películas de los géneros que más le gustan.
 * "perfil" calcula qué parte de sus películas es de cada género
 * (por ejemplo, Animación 0.75 si 3 de cada 4 son de animación).
 * Cada candidata suma esa proporción por cada género que tenga.
 */
async function porGeneros(usuarioId) {
  const [filas] = await db.query(
    `SELECT pg.pelicula_id AS id,
            SUM(perfil.proporcion) AS proporcion,
            GROUP_CONCAT(g.nombre ORDER BY perfil.proporcion DESC SEPARATOR ', ') AS generos
       FROM (SELECT genero_id, SUM(proporcion) AS proporcion
               FROM (
                 -- Lo que pesa cada género en sus películas de partida
                 SELECT pg.genero_id,
                        SUM(base.peso) / (SELECT SUM(peso) FROM (${BASE}) total) AS proporcion
                   FROM (${BASE}) base
                   JOIN peliculas_generos pg ON pg.pelicula_id = base.pelicula_id
                  GROUP BY pg.genero_id
                 UNION ALL
                 -- Más los géneros que ha dicho que le gustan
                 SELECT genero_id, ${BONUS_GENERO_ELEGIDO}
                   FROM usuarios_generos WHERE usuario_id = ? AND gusta = 1
               ) partes
              -- Sin los géneros que ha dicho que no le gustan
              WHERE genero_id NOT IN (SELECT genero_id FROM usuarios_generos
                                       WHERE usuario_id = ? AND gusta = 0)
              GROUP BY genero_id) perfil
       JOIN peliculas_generos pg ON pg.genero_id = perfil.genero_id
       JOIN generos g            ON g.id = perfil.genero_id
      WHERE ${NO_SUYA.replace('%s', 'pg.pelicula_id')}
      GROUP BY pg.pelicula_id
      ORDER BY proporcion DESC
      LIMIT 200`,
    [usuarioId, usuarioId, usuarioId, usuarioId, usuarioId]
  );
  return filas;
}

/**
 * Películas con alguno de sus actores o actrices favoritos ("Tus gustos")
 * en un papel principal (los 5 primeros del reparto).
 */
async function porActoresFavoritos(usuarioId) {
  const [filas] = await db.query(
    `SELECT DISTINCT pe.pelicula_id AS id, ao.nombre AS actor
       FROM usuarios_actores ua
       JOIN personajes pe         ON pe.actor_original_id = ua.actor_original_id AND pe.orden < 5
       JOIN actores_originales ao ON ao.id = ua.actor_original_id
      WHERE ua.usuario_id = ?
        AND ${NO_SUYA.replace('%s', 'pe.pelicula_id')}`,
    [usuarioId, usuarioId]
  );
  return filas;
}

/**
 * Cuántos géneros que NO le gustan tiene cada película.
 * @returns {Map<number, number>} id de película → número de géneros
 */
async function generosQueNoGustan(usuarioId) {
  const [filas] = await db.query(
    `SELECT pg.pelicula_id AS id, COUNT(*) AS num
       FROM usuarios_generos ug
       JOIN peliculas_generos pg ON pg.genero_id = ug.genero_id
      WHERE ug.usuario_id = ? AND ug.gusta = 0
      GROUP BY pg.pelicula_id`,
    [usuarioId]
  );
  return new Map(filas.map((f) => [f.id, Number(f.num)]));
}

/**
 * Las películas más populares que el usuario no tiene en sus listas.
 * Primero las que tienen doblaje registrado. Sirven para quien aún no
 * tiene historial y para completar la lista si faltan recomendaciones.
 */
async function populares(usuarioId, cuantas, excluir = []) {
  const [filas] = await db.query(
    `SELECT p.id
       FROM peliculas p
      WHERE ${NO_SUYA.replace('%s', 'p.id')}
        AND NOT EXISTS (SELECT 1 FROM peliculas_generos pg
                          JOIN usuarios_generos ug ON ug.genero_id = pg.genero_id
                         WHERE pg.pelicula_id = p.id AND ug.usuario_id = ? AND ug.gusta = 0)
        ${excluir.length > 0 ? 'AND p.id NOT IN (?)' : ''}
      ORDER BY EXISTS (SELECT 1 FROM personajes pe JOIN doblajes d ON d.personaje_id = pe.id
                        WHERE pe.pelicula_id = p.id) DESC,
               p.popularidad DESC
      LIMIT ?`,
    excluir.length > 0 ? [usuarioId, usuarioId, excluir, cuantas] : [usuarioId, usuarioId, cuantas]
  );
  return filas.map((f) => f.id);
}

/**
 * Datos para las tarjetas de una lista de películas, en el mismo orden.
 */
async function datosPeliculas(ids) {
  if (ids.length === 0) return [];
  const [filas] = await db.query(
    `SELECT p.id, p.titulo, p.anio, p.poster_path, p.popularidad,
            EXISTS (SELECT 1 FROM personajes pe JOIN doblajes d ON d.personaje_id = pe.id
                     WHERE pe.pelicula_id = p.id) AS tiene_doblaje
       FROM peliculas p
      WHERE p.id IN (?)`,
    [ids]
  );
  const porId = new Map(filas.map((f) => [f.id, f]));
  return ids.map((id) => porId.get(id)).filter(Boolean);
}

/**
 * Recomendaciones para un usuario.
 * @returns {{ personalizadas: boolean, peliculas: Array }}
 *   personalizadas es false si no tiene historial (solo populares).
 *   Cada película lleva "motivo": por qué se recomienda.
 */
async function obtener(usuarioId) {
  const [vocesFavoritas, voces, actores, generos, actoresFavoritos, generosNo] = await Promise.all([
    porVocesFavoritas(usuarioId),
    porVocesCompartidas(usuarioId),
    porActores(usuarioId),
    porGeneros(usuarioId),
    porActoresFavoritos(usuarioId),
    generosQueNoGustan(usuarioId),
  ]);

  // candidatas: id de película → puntos de cada tipo y su mejor motivo
  const candidatas = new Map();
  function candidata(id) {
    if (!candidatas.has(id)) {
      candidatas.set(id, {
        genero: 0, voz: 0, actor: 0, vozFavorita: 0, actorFavorito: 0,
        motivos: {}, vozImportante: false, porVoz: new Map(),
      });
    }
    return candidatas.get(id);
  }
  // Guarda el texto del motivo de un tipo si es el que más puntos da
  function motivo(c, tipo, puntos, texto) {
    if (!c.motivos[tipo] || puntos > c.motivos[tipo].puntos) c.motivos[tipo] = { puntos, texto };
  }

  for (const f of generos) {
    const c = candidata(f.id);
    c.genero = PUNTOS.genero * f.proporcion;
    // Solo los dos géneros que más le gustan, para que el texto sea corto
    const nombres = f.generos.split(', ').slice(0, 2).join(', ');
    motivo(c, 'genero', c.genero, `Por tus géneros: ${nombres}`);
  }
  for (const f of voces) {
    const c = candidata(f.id);
    const imp = importancia(f.orden_origen) * importancia(f.orden_destino);
    const puntos = PUNTOS.voz * f.peso * imp;
    // Cada voz cuenta una vez por película (la combinación que más puntúa)
    c.porVoz.set(f.voz, Math.max(c.porVoz.get(f.voz) || 0, puntos));
    if (imp >= 0.6) c.vozImportante = true;
    motivo(c, 'voz', puntos, `Comparte la voz de ${f.personaje} (${f.origen})`);
  }
  for (const f of actores) {
    const c = candidata(f.id);
    c.actor = Math.min(TOPES.actor, c.actor + PUNTOS.actor * f.peso);
    motivo(c, 'actor', PUNTOS.actor * f.peso, `Con ${f.actor}, como en ${f.origen}`);
  }
  for (const f of vocesFavoritas) {
    const c = candidata(f.id);
    c.vozFavorita = TOPES.vozFavorita;
    motivo(c, 'vozFavorita', PUNTOS.vozFavorita, `Con ${f.voz}, una de tus voces favoritas`);
  }

  for (const f of actoresFavoritos) {
    const c = candidata(f.id);
    c.actorFavorito = TOPES.actorFavorito;
    motivo(c, 'actorFavorito', PUNTOS.actorFavorito, `Con ${f.actor}, de tus actores favoritos`);
  }

  // Total de cada candidata (las voces, con su tope) y el motivo que se muestra
  for (const [id, c] of candidatas) {
    c.voz = Math.min(TOPES.voz, [...c.porVoz.values()].reduce((suma, p) => suma + p, 0));
    // Cada género que no le gusta resta
    const penalizacion = PUNTOS.generoNo * (generosNo.get(id) || 0);
    c.puntos = c.genero + c.voz + c.actor + c.vozFavorita + c.actorFavorito + penalizacion;

    const principal = ['genero', 'voz', 'actor', 'vozFavorita', 'actorFavorito']
      .filter((tipo) => c.motivos[tipo])
      .reduce((mejor, tipo) => (c[tipo] > c[mejor] ? tipo : mejor));
    let texto = c.motivos[principal].texto;
    // Si gana el género, se añade lo que más pesa después entre las voces
    // y los actores (la voz, solo si es de un personaje importante): es lo
    // que diferencia a Voces de Cine de una recomendación por géneros
    if (principal === 'genero') {
      // Primero lo que ha elegido él (actores y voces favoritos); si no,
      // lo que más pesa entre las voces y los actores
      const extra = ['actorFavorito', 'vozFavorita'].find((tipo) => c.motivos[tipo])
        || ['voz', 'actor']
          .filter((tipo) => c.motivos[tipo] && (tipo !== 'voz' || c.vozImportante))
          .sort((a, b) => c[b] - c[a])[0];
      if (extra) texto += ` · ${c.motivos[extra].texto}`;
    }
    c.texto = texto;
  }

  const personalizadas = candidatas.size > 0;
  // Las que restan (por sus géneros) no se recomiendan
  const ordenadas = [...candidatas.entries()]
    .filter(([, c]) => c.puntos > 0)
    .map(([id, c]) => ({ id, puntos: c.puntos, texto: c.texto }));

  // Para desempatar por popularidad necesitamos los datos de las películas
  const datos = await datosPeliculas(ordenadas.map((c) => c.id));
  const popularidad = new Map(datos.map((p) => [p.id, Number(p.popularidad) || 0]));

  ordenadas.sort((a, b) => b.puntos - a.puntos || popularidad.get(b.id) - popularidad.get(a.id));
  const elegidas = ordenadas.slice(0, LIMITE);

  const motivoDe = new Map(elegidas.map((c) => [c.id, c.texto]));

  // Sagas: si una recomendada es una continuación y no ha visto las partes
  // anteriores, se recomienda la primera que le falta (sin repetir)
  for (let i = 0; i < elegidas.length; i++) {
    const saga = await primeraSinVer(elegidas[i].id, usuarioId);
    if (!saga) continue;
    if (elegidas.some((c) => c.id === saga.primera.id)) {
      elegidas.splice(i, 1);   // la primera parte ya estaba: se quita la continuación
      i--;
      continue;
    }
    motivoDe.set(saga.primera.id, `${motivoDe.get(elegidas[i].id)} · Es la primera de su saga que te falta por ver`);
    elegidas[i] = { ...elegidas[i], id: saga.primera.id };
  }

  // Si faltan, se completa con populares
  const ids = elegidas.map((c) => c.id);
  if (ids.length < LIMITE) {
    for (const id of await populares(usuarioId, LIMITE - ids.length, ids)) {
      ids.push(id);
      motivoDe.set(id, 'Popular en el catálogo');
    }
  }

  const peliculas = (await datosPeliculas(ids)).map((p) => ({
    id: p.id,
    titulo: p.titulo,
    anio: p.anio,
    poster_path: p.poster_path,
    tiene_doblaje: !!p.tiene_doblaje,
    motivo: motivoDe.get(p.id),
  }));

  return { personalizadas, peliculas };
}

module.exports = { obtener };