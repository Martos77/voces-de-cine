// =====================================================================
// MODELO: BUSCADOR GENERAL (la lupa de la cabecera)
// =====================================================================
// Busca a la vez películas, personajes, voces en castellano y actores
// originales. Se añadió tras las pruebas con usuarios: desde una ficha
// había que volver atrás para encontrar un buscador.
//
// A diferencia del buscador de Conexiones:
//   - las películas son las de todo el catálogo, tengan o no doblaje;
//   - cada resultado lleva a su ficha (no al grafo).
// =====================================================================

const db = require('../config/db');

// Cuántos resultados de cada tipo como máximo
const MAX_POR_TIPO = 5;

/**
 * @param {string} texto - lo que ha escrito el usuario (2 letras o más)
 * @returns {Array} [{ tipo, nombre, detalle, enlace }]
 *   tipo: 'pelicula', 'personaje', 'voz' o 'actor'
 */
async function buscar(texto) {
  const patron = `%${texto}%`;

  const [[peliculas], [personajes], [voces], [actores]] = await Promise.all([
    // Películas de todo el catálogo; primero las que tienen doblaje
    db.query(
      `SELECT p.id, p.titulo, p.anio,
              EXISTS (SELECT 1 FROM personajes pe JOIN doblajes d ON d.personaje_id = pe.id
                       WHERE pe.pelicula_id = p.id) AS con_doblaje
         FROM peliculas p
        WHERE p.titulo LIKE ? OR p.titulo_original LIKE ?
        ORDER BY con_doblaje DESC, p.popularidad DESC
        LIMIT ?`,
      [patron, patron, MAX_POR_TIPO]
    ),
    // Personajes con voz en castellano, con su voz y su película
    db.query(
      `SELECT pe.nombre, p.id AS pelicula_id, p.titulo, ad.nombre AS voz
         FROM personajes pe
         JOIN doblajes d         ON d.personaje_id = pe.id
         JOIN actores_doblaje ad ON ad.id = d.actor_doblaje_id
         JOIN peliculas p        ON p.id = pe.pelicula_id
        WHERE pe.nombre LIKE ?
        ORDER BY pe.orden <= 3 DESC, p.popularidad DESC
        LIMIT ?`,
      [patron, MAX_POR_TIPO]
    ),
    // Voces, con su personaje más conocido (para distinguir homónimos)
    db.query(
      `SELECT ad.id, ad.nombre,
              (SELECT CONCAT(pe.nombre, ' en ', p.titulo)
                 FROM doblajes d
                 JOIN personajes pe ON pe.id = d.personaje_id
                 JOIN peliculas p   ON p.id = pe.pelicula_id
                WHERE d.actor_doblaje_id = ad.id
                ORDER BY pe.orden <= 3 DESC, p.popularidad DESC
                LIMIT 1) AS conocido
         FROM actores_doblaje ad
        WHERE ad.nombre LIKE ?
        ORDER BY ad.nombre
        LIMIT ?`,
      [patron, MAX_POR_TIPO]
    ),
    // Actores originales que tienen alguna voz registrada
    db.query(
      `SELECT ao.id, ao.nombre,
              (SELECT p.titulo FROM personajes pe
                 JOIN doblajes d  ON d.personaje_id = pe.id
                 JOIN peliculas p ON p.id = pe.pelicula_id
                WHERE pe.actor_original_id = ao.id
                ORDER BY p.popularidad DESC LIMIT 1) AS conocido
         FROM actores_originales ao
        WHERE ao.nombre LIKE ?
          AND EXISTS (SELECT 1 FROM personajes pe JOIN doblajes d ON d.personaje_id = pe.id
                       WHERE pe.actor_original_id = ao.id)
        ORDER BY ao.nombre
        LIMIT ?`,
      [patron, MAX_POR_TIPO]
    ),
  ]);

  return [
    ...peliculas.map((p) => ({
      tipo: 'pelicula', nombre: p.titulo,
      detalle: [p.anio, p.con_doblaje ? 'con doblaje' : null].filter(Boolean).join(' · '),
      enlace: `pelicula.html?id=${p.id}`,
    })),
    ...personajes.map((p) => ({
      tipo: 'personaje', nombre: p.nombre,
      detalle: `${p.titulo} · voz de ${p.voz}`,
      enlace: `pelicula.html?id=${p.pelicula_id}`,
    })),
    ...voces.map((v) => ({
      tipo: 'voz', nombre: v.nombre,
      detalle: v.conocido ? `Voz de ${v.conocido}` : 'Voz en castellano',
      enlace: `actor-doblaje.html?id=${v.id}`,
    })),
    ...actores.map((a) => ({
      tipo: 'actor', nombre: a.nombre,
      detalle: a.conocido ? `Actor o actriz original · ${a.conocido}` : 'Actor o actriz original',
      enlace: `actor-original.html?id=${a.id}`,
    })),
  ];
}

module.exports = { buscar };
