const crypto = require('node:crypto');

const DEFAULT_PARTNER_API_KEY = 'catraca-parceiro-0001';

const digest = (value) => crypto.createHash('sha256').update(String(value)).digest();

// Chave de parceiro no cabeçalho X-Api-Key. Os dois lados viram hash de tamanho fixo antes do
// timingSafeEqual, para a comparação não vazar nem o conteúdo nem o tamanho da chave.
function requirePartnerKey(req, res, next) {
  const received = req.get('x-api-key');
  const expected = process.env.PARTNER_API_KEY || DEFAULT_PARTNER_API_KEY;
  if (typeof received !== 'string' || !crypto.timingSafeEqual(digest(received), digest(expected))) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  return next();
}

module.exports = { requirePartnerKey, DEFAULT_PARTNER_API_KEY };
