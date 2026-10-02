const jwt = require('jsonwebtoken');
const config = require('../config');
const { prisma } = require('../db');

async function requireAuth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing bearer token' });
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) return res.status(401).json({ error: 'User not found' });
    req.user = user;
    next();
  } catch (e) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireHost(req, res, next) {
  if (!req.user.isHost && !req.user.isAdmin) {
    return res.status(403).json({ error: 'Host role required' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.user.isAdmin) return res.status(403).json({ error: 'Admin required' });
  next();
}

module.exports = { requireAuth, requireHost, requireAdmin };
