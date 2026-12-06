const express = require('express');
const { requireParticipant } = require('../auth');
const { query } = require('../db');
const events = require('../events');
const { purchaseTicket } = require('../purchase');
const { page, esc, money, dateTime, message } = require('../views');

const STATUS_LABEL = {
  pending: 'pendente', confirmed: 'confirmado', declined: 'recusado', cancelled: 'cancelado', refunded: 'estornado',
};
const SOLD_OUT = 'Ingressos esgotados';
const router = express.Router();

async function eventCard(event, req) {
  const seats = await events.availableSeats(event);
  const action = seats > 0
    ? `<form method="post" action="/events/${esc(event.id)}/purchase">
<label>Número do cartão <input name="cardNumber" inputmode="numeric" placeholder="4000000000000001" required></label>
<button>Comprar</button></form>`
    : `<p class="msg erro" data-sold-out>${SOLD_OUT}</p>`;
  return `<article class="card" data-event-id="${esc(event.id)}"><h2>${esc(event.name)}</h2>
<p>${dateTime(event.starts_at)} · ${esc(event.venue)} · ${money(event.price_cents)}</p>
<p>Vagas disponíveis: <span data-available>${seats}</span></p>${req.user?.role === 'organizer' ? '' : action}</article>`;
}

async function showcase(req, flash = null) {
  const list = await events.findOnSale();
  const cards = [];
  for (const event of list) cards.push(await eventCard(event, req));
  return page(req, 'Eventos', `${flash ? message(flash.text, flash.kind) : ''}
${cards.length ? cards.join('\n') : '<p>Nenhum evento à venda no momento.</p>'}`);
}

router.get('/', async (req, res, next) => {
  try {
    res.send(await showcase(req));
  } catch (error) {
    next(error);
  }
});

const PURCHASE_ERRORS = {
  invalid_request: [422, 'Número do cartão deve ter 16 dígitos'],
  event_not_available: [404, 'Evento indisponível'],
  sold_out: [409, SOLD_OUT],
};

router.post('/events/:id/purchase', requireParticipant, async (req, res, next) => {
  try {
    const result = await purchaseTicket({
      eventId: req.params.id, channel: 'web', userId: req.user.id,
      buyerEmail: req.user.email, cardNumber: String(req.body.cardNumber || '').trim(),
    });
    if (result.ok) return res.redirect('/me/tickets');
    const [status, text] = PURCHASE_ERRORS[result.error];
    return res.status(status).send(await showcase(req, { text, kind: 'erro' }));
  } catch (error) {
    return next(error);
  }
});

router.get('/me/tickets', requireParticipant, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT t.code, t.status, t.created_at, e.name, e.starts_at FROM tickets t JOIN events e ON e.id = t.event_id
       WHERE t.user_id = $1 ORDER BY t.created_at DESC`,
      [req.user.id],
    );
    const lines = rows.map((t) => `<tr><td>${esc(t.name)}</td><td>${dateTime(t.starts_at)}</td>
<td data-status="${t.status}">${STATUS_LABEL[t.status]}</td><td><code>${esc(t.code)}</code></td></tr>`).join('');
    res.send(page(req, 'Meus ingressos', rows.length
      ? `<p>Recarregue a página para ver o status mais recente.</p>
<table><tr><th>Evento</th><th>Início</th><th>Status</th><th>Código</th></tr>${lines}</table>`
      : '<p>Você ainda não comprou ingressos.</p>'));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
