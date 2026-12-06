const crypto = require('node:crypto');

const ID_ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomString(alphabet, length) {
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[crypto.randomInt(alphabet.length)];
  return out;
}

const newEventId = () => `evt_${randomString(ID_ALPHABET, 10)}`;
const newTicketId = () => `tkt_${randomString(ID_ALPHABET, 10)}`;
const newTicketCode = () => randomString(CODE_ALPHABET, 8);

module.exports = { newEventId, newTicketId, newTicketCode };
