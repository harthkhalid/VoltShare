const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

async function checkDb(retries = 20) {
  for (let i = 0; i < retries; i++) {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return true;
    } catch (e) {
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  throw new Error('Database unreachable after retries');
}

module.exports = { prisma, checkDb };
