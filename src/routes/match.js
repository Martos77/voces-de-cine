// =====================================================================
// RUTAS DE MATCH (solo con la sesión iniciada)
// =====================================================================
//   POST /api/match/cartas     { modo, vistas: [ids], elegidas: [ids] }
//        → las siguientes cartas de la ronda
//   POST /api/match/resultado  { modo, elegidas: [ids], pasadas: [ids] }
//        → { principal, otras }: "¡Es un match!"
//
// Son POST (y no GET) porque envían listas de ids que pueden ser largas.
// No cambian nada en la base de datos: las respuestas de cada carta se
// guardan con PUT /api/usuario/peliculas/:id (como los botones de la ficha).
// =====================================================================

const express = require('express');
const requiereSesion = require('../middleware/requiereSesion');
const matchModel = require('../models/matchModel');

const router = express.Router();
router.use(requiereSesion);

/**
 * Lista de ids válida: un array de enteros positivos (como mucho 500).
 * Si no lo es, devuelve null.
 */
function leerIds(valor) {
  if (valor === undefined) return [];
  if (!Array.isArray(valor) || valor.length > 500) return null;
  return valor.every((id) => Number.isInteger(id) && id > 0) ? valor : null;
}

// POST /api/match/cartas
router.post('/cartas', async (req, res, next) => {
  try {
    const { modo } = req.body;
    const vistas = leerIds(req.body.vistas);
    const elegidas = leerIds(req.body.elegidas);
    if (!matchModel.MODOS.includes(modo) || !vistas || !elegidas) {
      return res.status(400).json({ error: 'Los datos de la ronda no son válidos.' });
    }
    res.json(await matchModel.cartas(req.session.usuarioId, modo, vistas, elegidas));
  } catch (error) {
    next(error);
  }
});

// POST /api/match/resultado
router.post('/resultado', async (req, res, next) => {
  try {
    const { modo } = req.body;
    const elegidas = leerIds(req.body.elegidas);
    const pasadas = leerIds(req.body.pasadas);
    if (!['todas', 'sin-ver'].includes(modo) || !elegidas || !pasadas || elegidas.length === 0) {
      return res.status(400).json({ error: 'Los datos de la ronda no son válidos.' });
    }
    const match = await matchModel.resultado(req.session.usuarioId, modo, elegidas, pasadas);
    if (!match) {
      return res.status(404).json({ error: 'No hemos encontrado ninguna película que encaje. Prueba con otra ronda.' });
    }
    res.json(match);
  } catch (error) {
    next(error);
  }
});

module.exports = router;