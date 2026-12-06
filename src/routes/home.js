const express = require('express');
const { page } = require('../views');

// Vitrine provisória; F03 substitui por src/routes/public.js.
const router = express.Router();
router.get('/', (req, res) => res.send(page(req, 'Eventos', '<p>Nenhum evento à venda no momento.</p>')));

module.exports = router;
