const express = require('express');
const { requireOrganizer } = require('../auth');
const { page } = require('../views');

// Área de organizador: tudo aqui passa por requireOrganizer. F02 preenche as rotas de eventos.
const router = express.Router();
router.use(requireOrganizer);
router.get('/events', (req, res) => res.send(page(req, 'Meus eventos', '<p>Nenhum evento ainda.</p>')));

module.exports = router;
