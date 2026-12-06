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
