// =====================================================================
// RUTA DEL BUSCADOR GENERAL (la lupa de la cabecera)
// =====================================================================
//   GET /api/buscar?texto=woody → películas, personajes, voces y actores
// =====================================================================

const express = require('express');
const buscadorModel = require('../models/buscadorModel');

const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const texto = typeof req.query.texto === 'string' ? req.query.texto.trim().slice(0, 100) : '';
    if (texto.length < 2) return res.json([]);   // con una letra saldría de todo
    res.json(await buscadorModel.buscar(texto));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
