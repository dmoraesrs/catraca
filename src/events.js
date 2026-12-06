const { query, tx } = require('./db');
const { newEventId } = require('./ids');
const { parseLocalInput } = require('./views');
const { page } = require('./views');

const OCCUPYING = "status IN ('pending', 'confirmed')";

function parsePriceCents(raw) {
  const value = String(raw ?? '').trim().replace(/^R\$\s*/, '');
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(value)) return null;
  const [reais, centavos = ''] = value.split(/[.,]/);
  return Number(reais) * 100 + Number(centavos.padEnd(2, '0'));
}

// R01: devolve { value } ou { errors } com as mensagens exibidas na tela.
function validateEventInput(body, now = new Date()) {
  const errors = [];
  const name = String(body.name ?? '').trim();
  const venue = String(body.venue ?? '').trim();
  const startsAt = parseLocalInput(body.startsAt);
  const capacityRaw = String(body.capacity ?? '').trim();
  const capacity = /^\d+$/.test(capacityRaw) ? Number(capacityRaw) : NaN;
  const priceCents = parsePriceCents(body.price);
  if (!name) errors.push('Nome é obrigatório');
  if (!venue) errors.push('Local é obrigatório');
  if (!startsAt) errors.push('Data de início inválida');
  else if (startsAt <= now) errors.push('Data de início deve estar no futuro');
  if (!Number.isInteger(capacity) || capacity < 1) errors.push('Lotação deve ser um inteiro maior ou igual a 1');
  if (priceCents === null || priceCents <= 0) errors.push('Preço deve ser maior que zero');
  return errors.length ? { errors } : { value: { name, venue, startsAt, capacity, priceCents } };
}

async function occupiedSeats(eventId, client = { query }) {
  const { rows } = await client.query(
    `SELECT count(*)::int AS n FROM tickets WHERE event_id = $1 AND ${OCCUPYING}`, [eventId],
  );
  return rows[0].n;
}

// R05: lotação menos ocupadas; zero em evento cancelado.
async function availableSeats(event, client = { query }) {
  if (event.status === 'cancelled') return 0;
  return Math.max(0, event.capacity - (await occupiedSeats(event.id, client)));
}

async function createEvent(organizerId, v) {
  const id = newEventId();
  await query(
    `INSERT INTO events (id, organizer_id, name, venue, starts_at, capacity, price_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [id, organizerId, v.name, v.venue, v.startsAt, v.capacity, v.priceCents],
  );
  return id;
}

class EventRuleError extends Error {}

// R03: a redução de lotação trava a linha do evento, a mesma trava da compra.
async function updateEvent(eventId, v) {
  return tx(async (client) => {
    const { rows } = await client.query('SELECT * FROM events WHERE id = $1 FOR UPDATE', [eventId]);
    const event = rows[0];
    if (event.status === 'cancelled') throw new EventRuleError('Evento cancelado não pode ser alterado');
    const occupied = await occupiedSeats(eventId, client);
    if (v.capacity < occupied) {
      throw new EventRuleError(`Lotação não pode ser menor que as vagas ocupadas (${occupied})`);
    }
    await client.query(
      `UPDATE events SET name = $2, venue = $3, starts_at = $4, capacity = $5, price_cents = $6 WHERE id = $1`,
      [eventId, v.name, v.venue, v.startsAt, v.capacity, v.priceCents],
    );
  });
}

async function publishEvent(eventId) {
  const { rows } = await query('SELECT status FROM events WHERE id = $1', [eventId]);
  if (rows[0].status === 'cancelled') throw new EventRuleError('Evento cancelado não pode ser alterado');
  if (rows[0].status !== 'draft') throw new EventRuleError('Só rascunho pode ser publicado');
  await query("UPDATE events SET status = 'published' WHERE id = $1 AND status = 'draft'", [eventId]);
}

// R02: à venda = publicado e não cancelado, ordenado pela data.
async function findOnSale() {
  const { rows } = await query("SELECT * FROM events WHERE status = 'published' ORDER BY starts_at, id");
  return rows;
}

async function findOnSaleById(id) {
  const { rows } = await query("SELECT * FROM events WHERE id = $1 AND status = 'published'", [id]);
  return rows[0] || null;
}

async function findByOrganizer(organizerId) {
  const { rows } = await query('SELECT * FROM events WHERE organizer_id = $1 ORDER BY starts_at, id', [organizerId]);
  return rows;
}

// R13: evento de outro organizador responde 404 sem nenhum dado.
async function loadOwnedEvent(req, res, next) {
  try {
    const { rows } = await query('SELECT * FROM events WHERE id = $1 AND organizer_id = $2', [req.params.id, req.user.id]);
    if (!rows[0]) return res.status(404).send(page(req, 'Evento não encontrado', '<p>Evento não encontrado.</p>'));
    req.event = rows[0];
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  validateEventInput, parsePriceCents, occupiedSeats, availableSeats, createEvent, updateEvent, publishEvent,
  findOnSale, findOnSaleById, findByOrganizer, loadOwnedEvent, EventRuleError,
};
