const express = require('express');
const { requireOrganizer } = require('../auth');
const { query } = require('../db');
const events = require('../events');
const sections = require('../manage');
const { page, esc, money, dateTime, toLocalInput, errors, message } = require('../views');

const STATUS_LABEL = { draft: 'Rascunho', published: 'Publicado', cancelled: 'Cancelado' };
const router = express.Router();
router.use(requireOrganizer);

function eventForm(action, values, submit) {
  return `<form method="post" action="${action}">
<label>Nome <input name="name" value="${esc(values.name)}" required></label>
<label>Local <input name="venue" value="${esc(values.venue)}" required></label>
<label>Data e hora de início <input name="startsAt" type="datetime-local" value="${esc(values.startsAt)}" required></label>
<label>Lotação <input name="capacity" type="number" min="1" step="1" value="${esc(values.capacity)}" required></label>
<label>Preço (R$) <input name="price" value="${esc(values.price)}" placeholder="100,00" required></label>
<button>${esc(submit)}</button></form>`;
}

const formValues = (e) => ({
  name: e.name, venue: e.venue, startsAt: toLocalInput(e.starts_at),
  capacity: e.capacity, price: (e.price_cents / 100).toFixed(2).replace('.', ','),
});

router.get('/events', async (req, res, next) => {
  try {
    const list = await events.findByOrganizer(req.user.id);
    const rows = list.map((e) => `<tr><td><a href="/org/events/${esc(e.id)}">${esc(e.name)}</a></td>
<td>${dateTime(e.starts_at)}</td><td>${STATUS_LABEL[e.status]}</td></tr>`).join('');
    res.send(page(req, 'Meus eventos', `<p><a href="/org/events/new">Novo evento</a></p>
${list.length ? `<table><tr><th>Evento</th><th>Início</th><th>Status</th></tr>${rows}</table>` : '<p>Nenhum evento ainda.</p>'}`));
  } catch (error) {
    next(error);
  }
});

router.get('/events/new', (req, res) => res.send(page(req, 'Novo evento', eventForm('/org/events', {}, 'Criar rascunho'))));

router.post('/events', async (req, res, next) => {
  try {
    const result = events.validateEventInput(req.body);
    if (result.errors) {
      return res.status(422).send(page(req, 'Novo evento', errors(result.errors) + eventForm('/org/events', req.body, 'Criar rascunho')));
    }
    const id = await events.createEvent(req.user.id, result.value);
    return res.redirect(`/org/events/${id}`);
  } catch (error) {
    return next(error);
  }
});

async function renderManage(req, res, { status = 200, flash = null, formErrors = [], formInput = null } = {}) {
  const { rows } = await query('SELECT * FROM events WHERE id = $1', [req.event.id]);
  const e = rows[0];
  const ctx = { flash };
  const extra = [];
  for (const section of sections) extra.push(await section(e, req, ctx));
  const editable = e.status !== 'cancelled';
  const body = `${flash ? message(flash.text, flash.kind) : ''}
${editable ? '' : message('Evento cancelado: não pode ser editado, republicado nem vender ingressos.', 'erro')}
<section class="card"><p><strong>Status:</strong> <span data-status="${e.status}">${STATUS_LABEL[e.status]}</span></p>
<p><strong>Local:</strong> ${esc(e.venue)} · <strong>Início:</strong> ${dateTime(e.starts_at)} ·
<strong>Lotação:</strong> ${e.capacity} · <strong>Preço:</strong> ${money(e.price_cents)}</p>
${e.status === 'draft' ? `<form method="post" action="/org/events/${esc(e.id)}/publish"><button>Publicar</button></form>` : ''}</section>
${editable ? `<section class="card"><h2>Editar evento</h2>${errors(formErrors)}${eventForm(`/org/events/${esc(e.id)}`, formInput || formValues(e), 'Salvar alterações')}</section>` : ''}
${extra.join('\n')}`;
  res.status(status).send(page(req, e.name, body));
}

router.get('/events/:id', events.loadOwnedEvent, async (req, res, next) => {
  try {
    await renderManage(req, res);
  } catch (error) {
    next(error);
  }
});

router.post('/events/:id', events.loadOwnedEvent, async (req, res, next) => {
  try {
    if (req.event.status === 'cancelled') {
      return renderManage(req, res, { status: 409, flash: { text: 'Evento cancelado não pode ser alterado', kind: 'erro' } });
    }
    const result = events.validateEventInput(req.body);
    if (result.errors) return renderManage(req, res, { status: 422, formErrors: result.errors, formInput: req.body });
    await events.updateEvent(req.event.id, result.value);
    return renderManage(req, res, { flash: { text: 'Evento atualizado' } });
  } catch (error) {
    if (error instanceof events.EventRuleError) {
      const status = req.event.status === 'cancelled' ? 409 : 422;
      return renderManage(req, res, { status, formErrors: [error.message], formInput: req.body });
    }
    return next(error);
  }
});

router.post('/events/:id/publish', events.loadOwnedEvent, async (req, res, next) => {
  try {
    await events.publishEvent(req.event.id);
    return res.redirect(`/org/events/${req.event.id}`);
  } catch (error) {
    if (error instanceof events.EventRuleError) {
      return renderManage(req, res, { status: 409, flash: { text: error.message, kind: 'erro' } });
    }
    return next(error);
  }
});

module.exports = { router, renderManage };
