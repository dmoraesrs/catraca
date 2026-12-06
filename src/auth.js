const crypto = require('node:crypto');
const express = require('express');
const { query } = require('./db');
const { page, esc, errors } = require('./views');

const SESSION_COOKIE = 'sid';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD = 6;

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, hash] = String(stored).split(':');
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return expected.length === candidate.length && crypto.timingSafeEqual(candidate, expected);
}

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (k === name) return decodeURIComponent(rest.join('='));
  }
  return null;
}

async function loadSession(req, res, next) {
  try {
    const token = readCookie(req, SESSION_COOKIE);
    req.user = null;
    if (token) {
      const { rows } = await query(
        `SELECT u.id, u.name, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = $1`,
        [token],
      );
      req.user = rows[0] || null;
    }
    next();
  } catch (error) {
    next(error);
  }
}

async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await query('INSERT INTO sessions (token, user_id) VALUES ($1, $2)', [token, userId]);
  res.cookie(SESSION_COOKIE, token, { httpOnly: true, sameSite: 'lax', path: '/' });
}

function forbidden(req, res, text) {
  res.status(403).send(page(req, 'Acesso negado', `<p class="msg erro">${esc(text)}</p>`));
}

function requireOrganizer(req, res, next) {
  if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  if (req.user.role !== 'organizer') return forbidden(req, res, 'Acesso restrito a organizadores');
  return next();
}

function requireParticipant(req, res, next) {
  if (!req.user) return res.redirect(`/login?next=${encodeURIComponent(req.originalUrl)}`);
  if (req.user.role !== 'participant') return forbidden(req, res, 'Acesso restrito a participantes');
  return next();
}

const safeNext = (value) => (typeof value === 'string' && value.startsWith('/') && !value.startsWith('//') ? value : null);

function signupForm(req, values = {}, list = []) {
  return page(req, 'Criar conta', `${errors(list)}
<form method="post" action="/signup">
<label>Nome <input name="name" value="${esc(values.name)}" required></label>
<label>E-mail <input name="email" type="email" value="${esc(values.email)}" required></label>
<label>Senha <input name="password" type="password" minlength="${MIN_PASSWORD}" required></label>
<button>Criar conta</button></form>`);
}

function loginForm(req, next, list = []) {
  return page(req, 'Entrar', `${errors(list)}
<form method="post" action="/login"><input type="hidden" name="next" value="${esc(next || '')}">
<label>E-mail <input name="email" type="email" required></label>
<label>Senha <input name="password" type="password" required></label>
<button>Entrar</button></form><p>Não tem conta? <a href="/signup">Criar conta</a></p>`);
}

const router = express.Router();

router.get('/signup', (req, res) => res.send(signupForm(req)));

router.post('/signup', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const list = [];
    if (!name) list.push('Nome é obrigatório');
    if (!EMAIL_RE.test(email)) list.push('E-mail inválido');
    if (password.length < MIN_PASSWORD) list.push(`Senha deve ter pelo menos ${MIN_PASSWORD} caracteres`);
    if (list.length) return res.status(422).send(signupForm(req, { name, email }, list));
    const { rows } = await query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1, $2, $3, 'participant')
       ON CONFLICT (email) DO NOTHING RETURNING id`,
      [name, email, hashPassword(password)],
    );
    if (!rows[0]) return res.status(422).send(signupForm(req, { name, email }, ['E-mail já cadastrado']));
    await startSession(res, rows[0].id);
    return res.redirect('/');
  } catch (error) {
    return next(error);
  }
});

router.get('/login', (req, res) => res.send(loginForm(req, safeNext(req.query.next))));

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const { rows } = await query('SELECT id, role, password_hash FROM users WHERE email = $1', [email]);
    const user = rows[0];
    if (!user || !verifyPassword(String(req.body.password || ''), user.password_hash)) {
      return res.status(401).send(loginForm(req, safeNext(req.body.next), ['E-mail ou senha inválidos']));
    }
    await startSession(res, user.id);
    const fallback = user.role === 'organizer' ? '/org/events' : '/';
    return res.redirect(safeNext(req.body.next) || fallback);
  } catch (error) {
    return next(error);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = readCookie(req, SESSION_COOKIE);
    if (token) await query('DELETE FROM sessions WHERE token = $1', [token]);
    res.clearCookie(SESSION_COOKIE, { path: '/' });
    res.redirect('/');
  } catch (error) {
    next(error);
  }
});

module.exports = { router, hashPassword, verifyPassword, loadSession, requireOrganizer, requireParticipant, EMAIL_RE };
