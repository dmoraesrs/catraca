const express = require('express');
const { query } = require('../db');
const events = require('../events');
const { requirePartnerKey } = require('../partnerAuth');
const { purchaseTicket } = require('../purchase');
const { isoWithOffset } = require('../views');

const router = express.Router();
// Ordem: chave primeiro, depois o corpo. JSON mal formado vira 422 no tratador de erro abaixo.
router.use(requirePartnerKey);
router.use(express.json({ limit: '20kb' }));

const PURCHASE_ERRORS = { invalid_request: 422, event_not_available: 404, sold_out: 409 };

router.get('/events', async (req, res, next) => {
  try {
    const list = await events.findOnSale();
    const body = [];
    for (const event of list) {
      body.push({
        id: event.id, name: event.name, startsAt: isoWithOffset(event.starts_at),
        priceCents: event.price_cents, availableSeats: await events.availableSeats(event),
      });
    }
    res.json(body);
  } catch (error) {
    next(error);
  }
});

router.post('/events/:eventId/purchases', async (req, res, next) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const result = await purchaseTicket({
      eventId: req.params.eventId, channel: 'api', buyerEmail: body.buyerEmail, cardNumber: body.cardNumber,
    });
    if (!result.ok) return res.status(PURCHASE_ERRORS[result.error]).json({ error: result.error });
    const { ticket } = result;
    return res.status(202).json({ ticketId: ticket.id, code: ticket.code, status: ticket.status });
  } catch (error) {
    return next(error);
  }
});

// Vale para ingresso de qualquer canal (vitrine ou API).
router.get('/tickets/:ticketId', async (req, res, next) => {
  try {
    const { rows } = await query(
      'SELECT id, code, event_id, status, checked_in_at FROM tickets WHERE id = $1', [req.params.ticketId],
    );
    const ticket = rows[0];
    if (!ticket) return res.status(404).json({ error: 'ticket_not_found' });
    return res.json({
      ticketId: ticket.id, code: ticket.code, eventId: ticket.event_id, status: ticket.status,
      checkedIn: ticket.checked_in_at !== null,
    });
  } catch (error) {
    return next(error);
  }
});

// Erro de leitura do corpo (JSON quebrado, tamanho, charset) é 422; o resto responde JSON 500.
// eslint-disable-next-line no-unused-vars
router.use((error, req, res, next) => {
  if (typeof error.type === 'string' && error.status >= 400 && error.status < 500) {
    return res.status(422).json({ error: 'invalid_request' });
  }
  console.error(JSON.stringify({
    ts: new Date().toISOString(), level: 'error', service: 'catraca', msg: 'unhandled', route: 'partner', error: error.message,
  }));
  return res.status(500).json({ error: 'internal_error' });
});

module.exports = router;
