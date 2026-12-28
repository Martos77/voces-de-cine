// =====================================================================
// MODELO: MATCH
// =====================================================================
// Dos tipos de ronda:
//   - "gustos": la primera, al crear la cuenta. Películas muy
//     conocidas para saber qué le gusta al usuario.
//   - "todas" y "sin-ver": las rondas de Match. Al llegar a 20
//     "me apetece", se calcula la película que más se conecta con
//     todas las elegidas ("¡Es un match!").
//
// Este modelo hace dos cosas:
//   1. cartas():    las siguientes películas que se enseñan en la ronda.
//   2. resultado(): la película del match y otras que también encajan.
//
// La conexión entre películas se mide con PUNTOS (por cada película
// elegida con la que comparte algo):
//     una voz de doblaje ... 3     el director ... 2
//     un actor principal ... 2     sus géneros ... hasta 4
// =====================================================================

const db = require('../config/db');
const { primeraSinVer } = require('../services/sagas');

const PUNTOS = { voz: 3, actor: 2, director: 2, generos: 4 };

// Cartas que se envían en cada petición
const CARTAS_POR_PETICION = 10;

// Las películas "muy conocidas" entre las que se elige al principio
const POPULARES = 300;

// --- 1. Conexiones entre películas -------------------------------------

/**
 * Puntúa todas las películas según lo que comparten con las elegidas.
 * Una elegida también puede salir puntuada, por lo que comparte con
 * las DEMÁS elegidas (nunca consigo misma: "<> pelicula_id").
 * @param {number[]} elegidas - ids de las películas elegidas
 * @returns {Map} id de película → { puntos, voces, actores, director, generos }
 */
async function puntuar(elegidas) {
  const puntuadas = new Map();
  if (elegidas.length === 0) return puntuadas;

  // Ayudante: devuelve (y crea si no existe) la ficha de puntos de una película
  const ficha = (id) => {
    if (!puntuadas.has(id)) {
      puntuadas.set(id, { puntos: 0, voces: new Map(), actores: new Map(), director: null, conDirector: [], generos: 0 });
    }
    return puntuadas.get(id);
  };
  // Apunta un nombre (voz o actor) con la película elegida en la que coincide
  const anotar = (mapa, nombre, titulo) => {
    if (!mapa.has(nombre)) mapa.set(nombre, []);
    mapa.get(nombre).push(titulo);
  };

  const [[voces], [actores], [directores], [generos]] = await Promise.all([
    // Voces: misma voz de doblaje en las dos películas
    db.query(
      `SELECT DISTINCT pe2.pelicula_id AS id, ad.nombre AS voz, p1.titulo AS con
         FROM personajes pe1
         JOIN doblajes d1        ON d1.personaje_id = pe1.id AND d1.version = 'castellano'
         JOIN doblajes d2        ON d2.actor_doblaje_id = d1.actor_doblaje_id AND d2.version = 'castellano'
         JOIN personajes pe2     ON pe2.id = d2.personaje_id AND pe2.pelicula_id <> pe1.pelicula_id
         JOIN actores_doblaje ad ON ad.id = d1.actor_doblaje_id
         JOIN peliculas p1       ON p1.id = pe1.pelicula_id
        WHERE pe1.pelicula_id IN (?)`,
      [elegidas]
    ),
    // Actores: mismo actor principal (entre los 5 primeros del reparto)
    db.query(
      `SELECT DISTINCT pe2.pelicula_id AS id, ao.nombre AS actor, p1.titulo AS con
         FROM personajes pe1
         JOIN personajes pe2        ON pe2.actor_original_id = pe1.actor_original_id
                                   AND pe2.pelicula_id <> pe1.pelicula_id AND pe2.orden < 5
         JOIN actores_originales ao ON ao.id = pe1.actor_original_id
         JOIN peliculas p1          ON p1.id = pe1.pelicula_id
        WHERE pe1.pelicula_id IN (?) AND pe1.orden < 5`,
      [elegidas]
    ),
    // Director: el mismo en las dos películas
    db.query(
      `SELECT p2.id, p1.director, p1.titulo AS con
         FROM peliculas p1
         JOIN peliculas p2 ON p2.director = p1.director AND p2.id <> p1.id
        WHERE p1.id IN (?) AND p1.director IS NOT NULL AND p1.director <> ''`,
      [elegidas]
    ),
    // Géneros: cuántas veces coincide un género con los de las elegidas
    db.query(
      `SELECT pg2.pelicula_id AS id, COUNT(*) AS veces
         FROM peliculas_generos pg1
         JOIN peliculas_generos pg2 ON pg2.genero_id = pg1.genero_id
                                   AND pg2.pelicula_id <> pg1.pelicula_id
        WHERE pg1.pelicula_id IN (?)
        GROUP BY pg2.pelicula_id`,
      [elegidas]
    ),
  ]);

  for (const f of voces) {
    ficha(f.id).puntos += PUNTOS.voz;
    anotar(ficha(f.id).voces, f.voz, f.con);
  }
  for (const f of actores) {
    ficha(f.id).puntos += PUNTOS.actor;
    anotar(ficha(f.id).actores, f.actor, f.con);
  }
  for (const f of directores) {
    ficha(f.id).puntos += PUNTOS.director;
    ficha(f.id).director = f.director;
    ficha(f.id).conDirector.push(f.con);
  }
  // Los géneros cuentan en proporción al número de elegidas: si no,
  // con 20 elegidas de acción, cualquier película de acción ganaría
  // solo por el género
  for (const f of generos) {
    const p = ficha(f.id);
    p.generos = f.veces;
    p.puntos += (PUNTOS.generos * f.veces) / elegidas.length;
  }

  return puntuadas;
}

/**
 * Explica en una frase por qué una película encaja, con sus dos
 * motivos más importantes. Por ejemplo:
 * "Comparte la voz de Miguel Ángel Jenner con Iron Man y Thor, y el director (Jon Favreau) con Iron Man 2"
 */
function motivo(p) {
  // Lista corta de títulos: "Iron Man", "Iron Man y Thor", "Iron Man, Thor y 2 más"
  const titulos = (lista) => {
    const unicos = [...new Set(lista)];
    if (unicos.length === 1) return unicos[0];
    if (unicos.length === 2) return `${unicos[0]} y ${unicos[1]}`;
    return `${unicos[0]}, ${unicos[1]} y ${unicos.length - 2} más`;
  };
  // El nombre (voz o actor) que coincide con más películas
  const mejor = (mapa) => [...mapa.entries()].sort((a, b) => b[1].length - a[1].length)[0];

  // Cada motivo, sin el verbo: "la voz de X con Iron Man"
  const partes = [];
  if (p.voces.size > 0) {
    const [voz, con] = mejor(p.voces);
    partes.push(`la voz de ${voz} con ${titulos(con)}`);
  }
  if (p.director) partes.push(`el director (${p.director}) con ${titulos(p.conDirector)}`);
  if (p.actores.size > 0) {
    const [actor, con] = mejor(p.actores);
    partes.push(`a ${actor} con ${titulos(con)}`);
  }
  if (partes.length === 0) return 'Es del tipo de películas que has elegido';

  // Los dos más importantes: "Comparte la voz de... y el director..."
  return `Comparte ${partes.slice(0, 2).join(', y ')}`;
}

// --- 2. Datos de las cartas --------------------------------------------

/**
 * Datos de cada carta: la película, sus géneros, sus voces principales
 * (hasta 3, con su personaje) y un fragmento de audio si lo hay.
 * Se devuelven en el mismo orden que los ids.
 */
async function datosCartas(ids) {
  if (ids.length === 0) return [];

  const [[peliculas], [voces], [audios]] = await Promise.all([
    db.query(
      `SELECT p.id, p.titulo, p.anio, p.poster_path, p.director, p.sinopsis,
              GROUP_CONCAT(g.nombre ORDER BY g.nombre SEPARATOR ', ') AS generos
         FROM peliculas p
         LEFT JOIN peliculas_generos pg ON pg.pelicula_id = p.id
         LEFT JOIN generos g            ON g.id = pg.genero_id
        WHERE p.id IN (?)
        GROUP BY p.id`,
      [ids]
    ),
    db.query(
      `SELECT pe.pelicula_id, pe.nombre AS personaje, ad.nombre AS voz
         FROM personajes pe
         JOIN doblajes d         ON d.personaje_id = pe.id AND d.version = 'castellano'
         JOIN actores_doblaje ad ON ad.id = d.actor_doblaje_id
        WHERE pe.pelicula_id IN (?)
        ORDER BY pe.orden`,
      [ids]
    ),
    db.query(
      `SELECT pe.pelicula_id, pe.nombre AS personaje, a.version, a.archivo
         FROM audios a
         JOIN personajes pe ON pe.id = a.personaje_id
        WHERE pe.pelicula_id IN (?)
        ORDER BY pe.orden`,
      [ids]
    ),
  ]);

  const porId = new Map(peliculas.map((p) => [p.id, { ...p, voces: [], audio: null }]));
  for (const v of voces) {
    const carta = porId.get(v.pelicula_id);
    if (carta.voces.length < 3) carta.voces.push({ voz: v.voz, personaje: v.personaje });
  }
  // Un fragmento por película: el del primer personaje que tenga audio
  for (const a of audios) {
    const carta = porId.get(a.pelicula_id);
    if (!carta.audio) carta.audio = { personaje: a.personaje };
    if (carta.audio.personaje === a.personaje) carta.audio[a.version] = a.archivo;
  }
  return ids.map((id) => porId.get(id)).filter(Boolean);
}

// --- 3. Las cartas de una ronda ----------------------------------------

/**
 * Condición SQL de las películas que pueden salir según el modo.
 * Siempre se descartan las que ya han salido en esta ronda.
 */
function condicionModo(modo) {
  if (modo === 'gustos') {
    // Primera ronda: las que aún no ha dicho si le gustan
    return 'AND (up.gusto IS NULL)';
  }
  if (modo === 'sin-ver') {
    return 'AND (up.vista IS NULL OR up.vista = 0)';
  }
  return '';   // "todas": también las vistas
}

/**
 * Las siguientes cartas de una ronda.
 * - Al principio (menos de 3 elegidas): películas populares al azar,
 *   de géneros variados.
 * - Después: la mitad, relacionadas con lo elegido (las que más
 *   puntos tienen); la otra mitad, populares, para seguir descubriendo.
 * - Las que pasó en rondas anteriores (✕) van al final de la cola.
 * @param {number} usuarioId
 * @param {string} modo - 'gustos', 'todas' o 'sin-ver'
 * @param {number[]} vistasRonda - ids que ya han salido en esta ronda
 * @param {number[]} elegidas - ids elegidas en esta ronda (♥ o 👍)
 */
async function cartas(usuarioId, modo, vistasRonda, elegidas) {
  // -1 para que "NOT IN (?)" funcione aunque la lista esté vacía
  const excluir = vistasRonda.length > 0 ? vistasRonda : [-1];

  // Candidatas: las más populares que cumplen el modo y no han salido.
  // up es la relación del usuario con cada película (puede no existir).
  const [candidatas] = await db.query(
    `SELECT p.id,
            (SELECT MIN(pg.genero_id) FROM peliculas_generos pg WHERE pg.pelicula_id = p.id) AS genero,
            COALESCE(up.interes = 0, 0) AS pasada
       FROM peliculas p
       LEFT JOIN usuarios_peliculas up ON up.pelicula_id = p.id AND up.usuario_id = ?
      WHERE p.id NOT IN (?) ${condicionModo(modo)}
        -- Sin películas de los géneros que ha dicho que no le gustan ("Tus gustos")
        AND NOT EXISTS (SELECT 1 FROM peliculas_generos pg
                          JOIN usuarios_generos ug ON ug.genero_id = pg.genero_id
                         WHERE pg.pelicula_id = p.id AND ug.usuario_id = ? AND ug.gusta = 0)
      ORDER BY pasada, p.popularidad DESC
      LIMIT ?`,
    [usuarioId, excluir, usuarioId, POPULARES]
  );
  if (candidatas.length === 0) return [];

  // Barajamos las populares y elegimos variando el género: una de
  // cada género, luego otra de cada uno... (las pasadas, siempre al final)
  const barajar = (lista) => lista
    .map((c) => ({ c, azar: Math.random() + (c.pasada ? 1 : 0) }))
    .sort((a, b) => a.azar - b.azar)
    .map((x) => x.c);
  const porGenero = new Map();
  for (const c of barajar(candidatas)) {
    if (!porGenero.has(c.genero)) porGenero.set(c.genero, []);
    porGenero.get(c.genero).push(c.id);
  }
  const variadas = [];
  while (variadas.length < candidatas.length) {
    for (const lista of porGenero.values()) if (lista.length > 0) variadas.push(lista.shift());
  }

  let ids;
  if (elegidas.length < 3) {
    ids = variadas.slice(0, CARTAS_POR_PETICION);
  } else {
    // Relacionadas: las candidatas con más puntos (de las 20 mejores,
    // al azar, para que no salgan siempre en el mismo orden)
    const puntuadas = await puntuar(elegidas);
    const posibles = new Set(candidatas.map((c) => c.id));
    const relacionadas = barajar(
      [...puntuadas.entries()]
        .filter(([id]) => posibles.has(id))
        .sort((a, b) => b[1].puntos - a[1].puntos)
        .slice(0, 20)
        .map(([id]) => ({ id, pasada: 0 }))
    ).map((c) => c.id).slice(0, CARTAS_POR_PETICION / 2);

    // Se intercalan: relacionada, popular, relacionada, popular...
    const resto = variadas.filter((id) => !relacionadas.includes(id));
    ids = [];
    while (ids.length < CARTAS_POR_PETICION && (relacionadas.length || resto.length)) {
      if (relacionadas.length) ids.push(relacionadas.shift());
      if (resto.length && ids.length < CARTAS_POR_PETICION) ids.push(resto.shift());
    }
  }

  return datosCartas(ids);
}

// --- 4. El resultado: "¡Es un match!" ----------------------------------

/**
 * La película que más se conecta con todas las elegidas, y otras 4 que
 * también encajan. Puede ser una de las elegidas o una nueva.
 * @param {number} usuarioId
 * @param {string} modo - 'todas' o 'sin-ver'
 * @param {number[]} elegidas - ids con ♥ en esta ronda
 * @param {number[]} pasadas - ids con ✕ en esta ronda (nunca son el resultado)
 */
async function resultado(usuarioId, modo, elegidas, pasadas) {
  const puntuadas = await puntuar(elegidas);

  // Lo que no puede salir: las pasadas en esta ronda, las que no le
  // gustan (👎) y, en el modo "sin ver", las vistas
  const [descartes] = await db.query(
    `SELECT pelicula_id AS id FROM usuarios_peliculas
      WHERE usuario_id = ? AND (gusto = 0 ${modo === 'sin-ver' ? 'OR vista = 1' : ''})`,
    [usuarioId]
  );
  const prohibidas = new Set([...pasadas, ...descartes.map((d) => d.id)]);

  const ordenadas = [...puntuadas.entries()]
    .filter(([id]) => !prohibidas.has(id))
    .sort((a, b) => b[1].puntos - a[1].puntos)
    .slice(0, 5);
  if (ordenadas.length === 0) return null;

  const datos = await datosCartas(ordenadas.map(([id]) => id));
  const peliculas = datos.map((d, i) => ({
    ...d,
    motivo: motivo(ordenadas[i][1]),
    elegida: elegidas.includes(d.id),   // ¿es una de las que eligió?
  }));

  return empezarPorElPrincipio({ principal: peliculas[0], otras: peliculas.slice(1) }, usuarioId);
}

const MODOS = ['gustos', 'todas', 'sin-ver'];

/**
 * Si el match es una continuación (Dune: Parte tres) y el usuario no ha
 * visto las partes anteriores, propone la primera que le falta y añade
 * la saga para mostrarla. Se añadió tras las pruebas con usuarios.
 * @param {{ principal, otras }} match
 */
async function empezarPorElPrincipio(match, usuarioId) {
  const saga = await primeraSinVer(match.principal.id, usuarioId);
  if (!saga) return match;

  const [primera] = await datosCartas([saga.primera.id]);
  const original = match.principal;
  return {
    principal: {
      ...primera,
      motivo: `Te ha salido ${original.titulo}, pero no has visto las partes anteriores: mejor empieza por esta`,
      saga: saga.saga,
    },
    // La continuación pasa a las otras opciones (si no estaba ya)
    otras: [original, ...match.otras.filter((p) => p.id !== primera.id)].slice(0, match.otras.length),
  };
}

module.exports = { cartas, resultado, MODOS };