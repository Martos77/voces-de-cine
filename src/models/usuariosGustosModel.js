// =====================================================================
// MODELO: TUS GUSTOS (entrega final)
// =====================================================================
// Las respuestas del cuestionario "Tus gustos":
//   - géneros que le gustan y que no (tabla usuarios_generos);
//   - películas favoritas (usuarios_peliculas, campo favorita);
//   - actores y actrices favoritos (tabla usuarios_actores).
// Se añadió tras las pruebas con usuarios, en lugar de valorar 20
// películas una a una, que resultaba lento.
// =====================================================================

const db = require('../config/db');

// Cuántos elementos se pueden elegir en cada pregunta
const MAXIMO = 3;

/**
 * Lo que ha respondido el usuario (para volver a rellenar el formulario).
 * Las películas favoritas son las tres últimas que ha marcado.
 */
async function obtener(usuarioId) {
  const [[generos], [peliculas], [actores]] = await Promise.all([
    db.query(
      `SELECT ug.genero_id AS id, g.nombre, ug.gusta
         FROM usuarios_generos ug JOIN generos g ON g.id = ug.genero_id
        WHERE ug.usuario_id = ?`,
      [usuarioId]
    ),
    db.query(
      `SELECT p.id, p.titulo, p.anio, p.poster_path
         FROM usuarios_peliculas up JOIN peliculas p ON p.id = up.pelicula_id
        WHERE up.usuario_id = ? AND up.favorita
        ORDER BY up.actualizado_en DESC
        LIMIT ?`,
      [usuarioId, MAXIMO]
    ),
    db.query(
      `SELECT ao.id, ao.nombre, ao.foto_path
         FROM usuarios_actores ua JOIN actores_originales ao ON ao.id = ua.actor_original_id
        WHERE ua.usuario_id = ?`,
      [usuarioId]
    ),
  ]);

  return {
    generosSi: generos.filter((g) => g.gusta).map(({ id, nombre }) => ({ id, nombre })),
    generosNo: generos.filter((g) => !g.gusta).map(({ id, nombre }) => ({ id, nombre })),
    peliculas,
    actores,
  };
}

/**
 * Guarda las respuestas. Los géneros y los actores se sustituyen por
 * los nuevos; las películas se marcan como favoritas (sin quitar las
 * favoritas que ya tuviera).
 * Todo en una transacción: o se guarda todo o nada.
 * @param {number} usuarioId
 * @param {{ generosSi: number[], generosNo: number[], peliculas: number[], actores: number[] }} gustos
 */
async function guardar(usuarioId, { generosSi, generosNo, peliculas, actores }) {
  const conexion = await db.getConnection();
  try {
    await conexion.beginTransaction();

    await conexion.query('DELETE FROM usuarios_generos WHERE usuario_id = ?', [usuarioId]);
    const filasGeneros = [
      ...generosSi.map((id) => [usuarioId, id, 1]),
      ...generosNo.map((id) => [usuarioId, id, 0]),
    ];
    if (filasGeneros.length > 0) {
      await conexion.query('INSERT INTO usuarios_generos (usuario_id, genero_id, gusta) VALUES ?', [filasGeneros]);
    }

    await conexion.query('DELETE FROM usuarios_actores WHERE usuario_id = ?', [usuarioId]);
    if (actores.length > 0) {
      await conexion.query('INSERT INTO usuarios_actores (usuario_id, actor_original_id) VALUES ?',
        [actores.map((id) => [usuarioId, id])]);
    }

    for (const peliculaId of peliculas) {
      // Si ya tenía la película en sus listas, solo se marca como favorita
      await conexion.query(
        `INSERT INTO usuarios_peliculas (usuario_id, pelicula_id, favorita) VALUES (?, ?, TRUE)
         ON DUPLICATE KEY UPDATE favorita = TRUE`,
        [usuarioId, peliculaId]
      );
    }

    await conexion.commit();
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
}

module.exports = { obtener, guardar, MAXIMO };
