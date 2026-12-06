const crypto = require('node:crypto');
const { query } = require('./db');
const metrics = require('./metrics');

// Gateway simulado (modo padrão): a decisão sai do final do cartão; a resposta chega depois do atraso.
// O teto rápido é 4,5 s (dentro dos 2 a 5 s do brief) para caber "confirmado em até 5 s" com o laço de 250 ms.
const RULES = {
  '0001': { outcome: 'approve', min: 2, max: 4.5 },
  '0002': { outcome: 'decline', min: 2, max: 4.5 },
  '0003': { outcome: 'approve', min: 30, max: 40 },
  '0004': { outcome: 'decline', min: 30, max: 40 },
};
const DEFAULT_RULE = { outcome: 'decline', min: 2, max: 4.5 };
const LOOP_INTERVAL_MS = 250;

function delayScale() {
  const scale = Number(process.env.GATEWAY_DELAY_SCALE ?? 1);
  return Number.isFinite(scale) && scale >= 0 ? scale : 1;
}

function decide(cardNumber) {
  const rule = RULES[String(cardNumber).slice(-4)] || DEFAULT_RULE;
  const seconds = rule.min + (crypto.randomInt(0, 1001) / 1000) * (rule.max - rule.min);
  return { outcome: rule.outcome, delaySeconds: seconds * delayScale() };
}

// Aplica as respostas vencidas. Só toca ingresso ainda pendente: o que o cancelamento mudou não volta (R11).
async function applyDueResponses() {
  const { rows } = await query(
    `UPDATE tickets SET status = CASE gateway_outcome WHEN 'approve' THEN 'confirmed' ELSE 'declined' END
     WHERE status = 'pending' AND gateway_due_at <= now() RETURNING status`,
  );
  for (const row of rows) metrics.inc('gateway_responses_total', { status: row.status });
  return rows.length;
}

function startGatewayLoop() {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await applyDueResponses();
    } catch (error) {
      console.error(JSON.stringify({ ts: new Date().toISOString(), level: 'error', service: 'catraca', msg: 'gateway_loop_failed', error: error.message }));
    } finally {
      running = false;
    }
  }, LOOP_INTERVAL_MS);
  return () => clearInterval(timer);
}

module.exports = { decide, applyDueResponses, startGatewayLoop, RULES };
