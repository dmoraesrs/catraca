const express = require('express');
const { requireOrganizer } = require('./auth');
const { query } = require('./db');
const events = require('./events');
const metrics = require('./metrics');
const { esc } = require('./views');

const MESSAGES = {
  invalid: 'Ingresso inválido para este evento',
  cancelled: 'Evento cancelado',
  not_confirmed: 'Ingresso não confirmado',
  used: 'Ingresso já utilizado',
  ok: 'Entrada liberada',
};

const normalizeCode = (raw) => String(raw ?? '').trim().toUpperCase();

// R10: a primeira condição verdadeira define o resultado. `ticket` é null quando o código não
// existe neste evento.
function checkinMessage(event, ticket) {
  let result = 'ok';
  if (!ticket || ticket.event_id !== event.id) result = 'invalid';
  else if (event.status === 'cancelled') result = 'cancelled';
  else if (ticket.status !== 'confirmed') result = 'not_confirmed';
  else if (ticket.checked_in_at) result = 'used';
  return { result, text: MESSAGES[result] };
}

// Grava o check-in só se o ingresso ainda estiver confirmado e sem entrada; na corrida, quem chega
// depois vê "Ingresso já utilizado".
async function checkin(event, rawCode) {
  const code = normalizeCode(rawCode);
  const { rows } = await query('SELECT * FROM tickets WHERE code = $1 AND event_id = $2', [code, event.id]);
  let outcome = checkinMessage(event, rows[0] || null);
  if (outcome.result === 'ok') {
    const update = await query(
      "UPDATE tickets SET checked_in_at = now() WHERE id = $1 AND checked_in_at IS NULL AND status = 'confirmed'",
      [rows[0].id],
    );
    if (update.rowCount === 0) outcome = { result: 'used', text: MESSAGES.used };
  }
  metrics.inc('checkins_total', { result: outcome.result });
  return outcome;
}

// Seção da página de gestão com o formulário de check-in.
async function checkinSection(event) {
  if (event.status === 'cancelled') {
    return `<section class="card"><h2>Check-in</h2><p class="msg erro">${MESSAGES.cancelled}</p></section>`;
  }
  return `<section class="card"><h2>Check-in</h2>
<form method="post" action="/org/events/${esc(event.id)}/checkin">
<label>Código do ingresso <input name="code" maxlength="20" autocomplete="off" required></label>
<button>Validar entrada</button></form></section>`;
}

const router = express.Router();
router.use(requireOrganizer);

router.post('/events/:id/checkin', events.loadOwnedEvent, async (req, res, next) => {
  try {
    const outcome = await checkin(req.event, req.body.code);
    // Carregado aqui para evitar o ciclo routes/org -> manage -> checkin -> routes/org.
    const { renderManage } = require('./routes/org');
    return renderManage(req, res, { flash: { text: outcome.text, kind: outcome.result === 'ok' ? '' : 'erro' } });
  } catch (error) {
    return next(error);
  }
});

module.exports = { checkinMessage, checkin, checkinSection, normalizeCode, router, MESSAGES };
