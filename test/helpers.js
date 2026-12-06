// Utilitários dos testes: banco limpo, aplicação numa porta livre e cliente HTTP com cookie.
process.env.NODE_ENV = 'test-quiet';
const { createApp } = require('../src/app');
const { migrate, query, pool } = require('../src/db');
const { seed, SEED_PASSWORD } = require('../src/seed');
const routes = require('../src/routes');
const background = require('../src/background');

async function startApp() {
  await migrate();
  await query('TRUNCATE tickets, events, sessions, users RESTART IDENTITY CASCADE');
  await seed();
  const stopBackground = background.start();
  const server = createApp({ routers: routes() }).listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = async () => {
    stopBackground();
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  };
  return { base, stop };
}

class Client {
  constructor(base) {
    this.base = base;
    this.cookie = '';
  }

  async request(method, path, { form, json, headers = {} } = {}) {
    const init = { method, redirect: 'manual', headers: { ...headers } };
    if (this.cookie) init.headers.cookie = this.cookie;
    if (form) {
      init.body = new URLSearchParams(form).toString();
      init.headers['content-type'] = 'application/x-www-form-urlencoded';
    }
    if (json !== undefined) {
      init.body = typeof json === 'string' ? json : JSON.stringify(json);
      init.headers['content-type'] = 'application/json';
    }
    const res = await fetch(this.base + path, init);
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) {
      const pair = setCookie.split(';')[0];
      this.cookie = pair.endsWith('=') ? '' : pair;
    }
    const text = await res.text();
    return { status: res.status, location: res.headers.get('location'), text, headers: res.headers };
  }

  get(path, opts) { return this.request('GET', path, opts); }

  post(path, form, opts = {}) { return this.request('POST', path, { ...opts, form }); }

  async login(email, password = SEED_PASSWORD) {
    const res = await this.post('/login', { email, password });
    if (res.status !== 302) throw new Error(`login falhou para ${email}: ${res.status}`);
    return res;
  }
}

const ORG_A = 'org.a@catraca.test';
const ORG_B = 'org.b@catraca.test';
const PARTICIPANT = 'participante@catraca.test';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

module.exports = { startApp, Client, ORG_A, ORG_B, PARTICIPANT, sleep, query };

// Data no futuro em datetime-local (fuso do produto), N dias à frente.
function futureLocal(days = 30) {
  const d = new Date(Date.now() + days * 86400000 - 3 * 3600000);
  return `${d.toISOString().slice(0, 10)}T21:00`;
}

// Cria um evento pela tela do organizador e devolve o id.
async function createEvent(client, overrides = {}) {
  const form = { name: 'Jazz no Porão', venue: 'Bar do Centro', startsAt: futureLocal(), capacity: '2', price: '100,00', ...overrides };
  const res = await client.post('/org/events', form);
  if (res.status !== 302) throw new Error(`criação falhou: ${res.status} ${res.text.slice(0, 300)}`);
  return res.location.split('/').pop();
}

async function createPublishedEvent(client, overrides = {}) {
  const id = await createEvent(client, overrides);
  const res = await client.post(`/org/events/${id}/publish`, {});
  if (res.status !== 302) throw new Error(`publicação falhou: ${res.status}`);
  return id;
}

// Insere um ingresso direto no banco (para testar regras de vaga antes da compra existir).
async function insertTicket(eventId, status = 'pending', priceCents = 10000) {
  const { newTicketId, newTicketCode } = require('../src/ids');
  const id = newTicketId();
  const code = newTicketCode();
  await query(
    `INSERT INTO tickets (id, event_id, code, channel, buyer_email, price_cents, status, gateway_outcome, gateway_due_at)
     VALUES ($1, $2, $3, 'api', 'fixture@example.com', $4, $5, 'decline', now() + interval '1 day')`,
    [id, eventId, code, priceCents, status],
  );
  return { id, code };
}

module.exports.futureLocal = futureLocal;
module.exports.createEvent = createEvent;
module.exports.createPublishedEvent = createPublishedEvent;
module.exports.insertTicket = insertTicket;
