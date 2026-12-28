// =====================================================================
// SAGAS: no recomendar la tercera parte a quien no ha visto la primera
// =====================================================================
// En las pruebas, Match propuso «Dune: Parte tres» a alguien que tenía
// ganas de ver Dune y Dune: Parte dos pero no las había visto. Ahora, si
// la película elegida es una continuación y el usuario no ha visto las
// partes anteriores, se propone la primera que le falta.
//
// El catálogo no guarda a qué saga pertenece cada película, así que se
// deduce del título: se quita el subtítulo (lo que va tras «:»), el
// número de la parte (2, 3, II, «Parte dos»…) y el artículo inicial.
//   «Dune: Parte tres» → dune      «Iron Man 3» → iron man
//   «El padrino II»    → padrino   «Toy Story 2: Los juguetes…» → toy story
// =====================================================================

const db = require('../config/db');
const { normalizar } = require('./importacion');

// Números de parte que se quitan del final del título
const NUMEROS = /\s+(\d+|ii|iii|iv|v|vi|vii|viii|ix|x|parte\s+\w+|segunda parte|tercera parte|vol(umen)?\.?\s*\d+)$/;
const ARTICULO = /^(el|la|los|las|the)\s+/;

// Más años que estos entre dos partes: no es la misma saga, es otra versión
const MAX_ANIOS_ENTRE_PARTES = 20;

/**
 * Título "base" de una película, para saber si dos son de la misma saga.
 * Devuelve null si queda demasiado corto para ser fiable.
 */
function tituloBase(titulo) {
  let base = normalizar(titulo).split(':')[0].trim();
  base = base.replace(NUMEROS, '').replace(ARTICULO, '').trim();
  return base.length >= 3 ? base : null;
}

// El catálogo se lee una vez y se guarda unos minutos (son ~1.000 títulos)
let cache = null;
let leidoEn = 0;
const DURACION_CACHE_MS = 10 * 60 * 1000;

async function catalogo() {
  if (!cache || Date.now() - leidoEn > DURACION_CACHE_MS) {
    const [filas] = await db.query('SELECT id, titulo, anio FROM peliculas WHERE anio IS NOT NULL');
    cache = filas.map((f) => ({ ...f, base: tituloBase(f.titulo) }));
    leidoEn = Date.now();
  }
  return cache;
}

/**
 * Si la película es una continuación y el usuario no ha visto alguna
 * parte anterior, devuelve la primera que le falta y la saga entera.
 * @param {number} peliculaId
 * @param {number} usuarioId
 * @returns {{ primera: object, saga: Array }|null} null si no hace falta cambiarla
 */
async function primeraSinVer(peliculaId, usuarioId) {
  const peliculas = await catalogo();
  const pelicula = peliculas.find((p) => p.id === peliculaId);
  if (!pelicula || !pelicula.base) return null;

  // La saga, de la más antigua a la más reciente. Se recorre hacia atrás
  // desde la película y se corta si entre dos partes hay más de 20 años:
  // así no se cuela una película antigua con el mismo título (Dune, 1984,
  // no es la primera parte de Dune: Parte tres)
  const mismoTitulo = peliculas
    .filter((p) => p.base === pelicula.base)
    .sort((a, b) => a.anio - b.anio);
  const posicion = mismoTitulo.findIndex((p) => p.id === pelicula.id);
  let inicio = posicion;
  while (inicio > 0 && mismoTitulo[inicio].anio - mismoTitulo[inicio - 1].anio <= MAX_ANIOS_ENTRE_PARTES) inicio--;
  const saga = mismoTitulo.slice(inicio);
  const anteriores = saga.filter((p) => p.anio < pelicula.anio);
  if (anteriores.length === 0) return null;

  // Vistas: marcadas como vistas o favoritas, valoradas o con "me gusta"
  const [vistas] = await db.query(
    `SELECT pelicula_id AS id FROM usuarios_peliculas
      WHERE usuario_id = ? AND pelicula_id IN (?)
        AND (vista OR favorita OR valoracion IS NOT NULL OR gusto = 1)`,
    [usuarioId, anteriores.map((p) => p.id)]
  );
  const idsVistas = new Set(vistas.map((v) => v.id));
  const primera = anteriores.find((p) => !idsVistas.has(p.id));
  if (!primera) return null;

  return {
    primera,
    saga: saga.map(({ id, titulo, anio }) => ({ id, titulo, anio, vista: idsVistas.has(id) })),
  };
}

module.exports = { primeraSinVer, tituloBase };
