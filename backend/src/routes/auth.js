const express = require('express');
const bcrypt = require('bcryptjs');
const { body, validationResult } = require('express-validator');
const { prisma } = require('../db');
const { signToken, sanitizeUser, hashPassword } = require('../utils/auth');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

function fail(res, errors) {
  return res.status(400).json({ error: 'Validation failed', details: errors.array() });
}

router.post('/register',
  body('email').isEmail().normalizeEmail(),
  body('password').isLength({ min: 8 }),
  body('fullName').optional().isString(),
  body('isHost').optional().isBoolean().toBoolean(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return fail(res, errors);
    const { email, password, fullName = '', isHost = false } = req.body;
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });
    const user = await prisma.user.create({
      data: {
        email,
        passwordHash: await hashPassword(password),
        fullName,
        isHost: Boolean(isHost),
        isDriver: true,
      },
    });
    return res.status(201).json({ token: signToken(user), user: sanitizeUser(user) });
  }
);

router.post('/login',
  body('email').isEmail().normalizeEmail(),
  body('password').isString(),
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return fail(res, errors);
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    return res.json({ token: signToken(user), user: sanitizeUser(user) });
  }
);

router.get('/me', requireAuth, async (req, res) => {
  res.json({ user: sanitizeUser(req.user) });
});

router.patch('/me', requireAuth,
  body('fullName').optional().isString(),
  body('isHost').optional().isBoolean().toBoolean(),
  async (req, res) => {
    const data = {};
    if (req.body.fullName !== undefined) data.fullName = req.body.fullName;
    if (req.body.isHost !== undefined) data.isHost = Boolean(req.body.isHost);
    const user = await prisma.user.update({ where: { id: req.user.id }, data });
    res.json({ user: sanitizeUser(user) });
  }
);

module.exports = router;
