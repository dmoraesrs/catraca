const express = require('express');
const { requireOrganizer } = require('./auth');
const { tx } = require('./db');
const events = require('./events');
const metrics = require('./metrics');
const { esc } = require('./views');

const NOT_CANCELLABLE = 'Só evento publicado pode ser cancelado';

// R11: cancelamento irreversível, numa transação com a linha do evento travada (a mesma trava da
// compra). Confirmados viram estornados e pendentes viram cancelados na hora; como o laço do gateway
// só altera pendentes, resposta que chegue depois não muda nada.
async function cancelEvent(eventId) {
  return tx(async (client) => {
    const { rows } = await client.query('SELECT status FROM events WHERE id = $1 FOR UPDATE', [eventId]);
    if (rows[0]?.status !== 'published') return { ok: false };
    await client.query("UPDATE events SET status = 'cancelled', cancelled_at = now() WHERE id = $1", [eventId]);
    const refunded = await client.query(
      "UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'", [eventId],
    );
    const cancelled = await client.query(
      "UPDATE tickets SET status = 'cancelled' WHERE event_id = $1 AND status = 'pending'", [eventId],
    );
    metrics.inc('events_cancelled_total');
    return { ok: true, refunded: refunded.rowCount, cancelled: cancelled.rowCount };
  });
}

// Seção da página de gestão: botão de cancelar só para evento publicado.
async function cancelSection(event) {
  if (event.status !== 'published') return '';
  return `<section class="card"><h2>Cancelar evento</h2>
<p>O cancelamento é irreversível: ingressos confirmados são estornados e pendentes, cancelados.</p>
<form method="post" action="/org/events/${esc(event.id)}/cancel"><button>Cancelar evento</button></form></section>`;
}

const router = express.Router();
router.use(requireOrganizer);

router.post('/events/:id/cancel', events.loadOwnedEvent, async (req, res, next) => {
  try {
    const result = await cancelEvent(req.event.id);
    if (!result.ok) {
      const { renderManage } = require('./routes/org');
      return renderManage(req, res, { status: 409, flash: { text: NOT_CANCELLABLE, kind: 'erro' } });
    }
    return res.redirect(`/org/events/${req.event.id}`);
  } catch (error) {
    return next(error);
  }
});

module.exports = { cancelEvent, cancelSection, router, NOT_CANCELLABLE };
