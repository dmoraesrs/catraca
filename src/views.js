// Fuso fixo do produto: America/Sao_Paulo, sem horário de verão desde 2019 (UTC-03:00).
const OFFSET_HOURS = -3;
const OFFSET_LABEL = '-03:00';

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function money(cents) {
  const negative = cents < 0;
  const abs = Math.abs(Number(cents) || 0);
  const reais = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const centavos = String(abs % 100).padStart(2, '0');
  return `${negative ? '-' : ''}R$ ${reais},${centavos}`;
}

function localParts(date) {
  return new Date(new Date(date).getTime() + OFFSET_HOURS * 3600 * 1000).toISOString();
}

// "2027-01-15T21:00" (datetime-local) no fuso do produto.
const toLocalInput = (date) => localParts(date).slice(0, 16);
const isoWithOffset = (date) => `${localParts(date).slice(0, 19)}${OFFSET_LABEL}`;

function dateTime(date) {
  const s = localParts(date);
  return `${s.slice(8, 10)}/${s.slice(5, 7)}/${s.slice(0, 4)} ${s.slice(11, 16)}`;
}

function parseLocalInput(value) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(String(value || ''))) return null;
  const date = new Date(`${value}:00${OFFSET_LABEL}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

const STYLE = `body{font-family:system-ui,sans-serif;max-width:960px;margin:0 auto;padding:1rem;color:#1f2937}
header{display:flex;gap:1rem;align-items:center;border-bottom:1px solid #e5e7eb;padding-bottom:.5rem;margin-bottom:1rem}
header nav{display:flex;gap:1rem;flex:1}form.inline{display:inline}
.msg{padding:.75rem;border-radius:.375rem;background:#eef2ff;margin:1rem 0}.erro{background:#fef2f2;color:#991b1b}
table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e5e7eb;padding:.4rem;text-align:left}
.card{border:1px solid #e5e7eb;border-radius:.5rem;padding:1rem;margin:.75rem 0}
.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:.5rem}.metrics div{border:1px solid #e5e7eb;padding:.5rem;border-radius:.375rem}
label{display:block;margin:.5rem 0}input{padding:.3rem}`;

function nav(user) {
  const links = ['<a href="/">Vitrine</a>'];
  if (user?.role === 'participant') links.push('<a href="/me/tickets">Meus ingressos</a>');
  if (user?.role === 'organizer') links.push('<a href="/org/events">Meus eventos</a>');
  const right = user
    ? `<span>Olá, ${esc(user.name)}</span><form class="inline" method="post" action="/logout"><button>Sair</button></form>`
    : '<a href="/login">Entrar</a> <a href="/signup">Criar conta</a>';
  return `<header><strong>Catraca</strong><nav>${links.join('')}</nav>${right}</header>`;
}

function page(req, title, body) {
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} | Catraca</title>
<style>${STYLE}</style></head><body>${nav(req.user)}<main><h1>${esc(title)}</h1>${body}</main></body></html>`;
}

const message = (text, kind = '') => `<p class="msg ${kind}" role="status">${esc(text)}</p>`;
const errors = (list) => (list.length ? `<ul class="msg erro">${list.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>` : '');

module.exports = { esc, money, dateTime, toLocalInput, isoWithOffset, parseLocalInput, page, message, errors };
