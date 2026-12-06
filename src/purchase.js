const { tx } = require('./db');
const { newTicketId, newTicketCode } = require('./ids');
const { EMAIL_RE } = require('./auth');
const gateway = require('./gateway');
const metrics = require('./metrics');

const CARD_RE = /^\d{16}$/;
const UNIQUE_VIOLATION = '23505';
const MAX_CODE_ATTEMPTS = 5;

// Compra de um ingresso (R06, R07), usada pela vitrine e pela API de parceiros.
// A linha do evento fica travada (FOR UPDATE) durante a contagem e a inserção: compras simultâneas
// do mesmo evento entram uma de cada vez, então as vagas ocupadas nunca passam da lotação.
async function purchaseTicket({ eventId, channel, userId = null, buyerEmail, cardNumber }) {
  if (typeof buyerEmail !== 'string' || !EMAIL_RE.test(buyerEmail.trim())) return fail('invalid_request');
  if (typeof cardNumber !== 'string' || !CARD_RE.test(cardNumber)) return fail('invalid_request');
  const decision = gateway.decide(cardNumber);
  for (let attempt = 1; attempt <= MAX_CODE_ATTEMPTS; attempt += 1) {
    try {
      return await tx(async (client) => {
        const { rows } = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId]);
        const event = rows[0];
        if (!event || event.status !== 'published') return fail('event_not_available');
        const occupied = await client.query(
          "SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND status IN ('pending', 'confirmed')",
          [eventId],
        );
        if (occupied.rows[0].n >= event.capacity) return fail('sold_out');
        const ticket = { id: newTicketId(), code: newTicketCode(), status: 'pending', eventId };
        await client.query(
          `INSERT INTO tickets (id, event_id, code, channel, user_id, buyer_email, price_cents, status,
                                gateway_outcome, gateway_due_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8, now() + make_interval(secs => $9))`,
          [ticket.id, eventId, ticket.code, channel, userId, buyerEmail.trim().toLowerCase(),
            event.price_cents, decision.outcome, decision.delaySeconds],
        );
        metrics.inc('purchases_total', { channel, result: 'pending' });
        return { ok: true, ticket };
      });
    } catch (error) {
      if (error.code !== UNIQUE_VIOLATION || attempt === MAX_CODE_ATTEMPTS) throw error;
    }
  }
  return fail('invalid_request');
}

function fail(error) {
  metrics.inc('purchases_total', { result: error });
  return { ok: false, error };
}

module.exports = { purchaseTicket, CARD_RE };
