const express = require('express');
const events = require('../events');
const { requirePartnerKey } = require('../partnerAuth');
const { isoWithOffset } = require('../views');

const router = express.Router();
router.use(requirePartnerKey);

router.get('/events', async (req, res, next) => {
  try {
    const list = await events.findOnSale();
    const body = [];
    for (const event of list) {
      body.push({
        id: event.id, name: event.name, startsAt: isoWithOffset(event.starts_at),
        priceCents: event.price_cents, availableSeats: await events.availableSeats(event),
      });
    }
    res.json(body);
  } catch (error) {
    next(error);
  }
});

module.exports = router;
