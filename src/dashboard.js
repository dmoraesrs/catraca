const { query } = require('./db');
const events = require('./events');
const { money } = require('./views');

// R12: uma consulta agregada sobre os ingressos do evento.
async function dashboardNumbers(event) {
  const { rows } = await query(
    `SELECT count(*) FILTER (WHERE status = 'confirmed')::int AS confirmed,
            count(*) FILTER (WHERE status = 'pending')::int AS pending,
            count(*) FILTER (WHERE status = 'confirmed' AND checked_in_at IS NOT NULL)::int AS checkins,
            count(*) FILTER (WHERE status = 'refunded')::int AS refunded,
            COALESCE(sum(price_cents) FILTER (WHERE status = 'confirmed'), 0)::bigint AS revenue
       FROM tickets WHERE event_id = $1`,
    [event.id],
  );
  const r = rows[0];
  return {
    confirmed: r.confirmed,
    pending: r.pending,
    checkins: r.checkins,
    available: await events.availableSeats(event),
    revenueCents: Number(r.revenue),
    refunded: r.refunded,
  };
}

const metric = (label, key, value) => `<div>${label}<br><strong data-metric="${key}">${value}</strong></div>`;

// Seção da página de gestão com o painel do evento.
async function dashboardSection(event) {
  const n = await dashboardNumbers(event);
  return `<section class="card"><h2>Painel</h2><div class="metrics">
${metric('Confirmados', 'confirmed', n.confirmed)}
${metric('Pendentes', 'pending', n.pending)}
${metric('Check-ins', 'checkins', n.checkins)}
${metric('Vagas disponíveis', 'available', n.available)}
${metric('Receita', 'revenue', money(n.revenueCents))}
${metric('Estornados', 'refunded', n.refunded)}
</div></section>`;
}

module.exports = { dashboardNumbers, dashboardSection };
