// VoltShare seed — lean beta: 120 active users, ~55 chargers, bookings totalling $8,400+.
// Run: npm run seed  (requires DATABASE_URL, prisma migrate first)
const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

// Deterministic PRNG so seed is stable
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(42);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

const FIRST = ['Ava', 'Liam', 'Maya', 'Noah', 'Zoe', 'Ethan', 'Priya', 'Carlos', 'Nina', 'Omar', 'Lena', 'Raj', 'Sofia', 'Ben', 'Aisha', 'Kai', 'Emma', 'Lucas', 'Ivy', 'Owen'];
const LAST = ['Carter', 'Nguyen', 'Patel', 'Garcia', 'Kim', 'Johnson', 'Haddad', 'Smith', 'Lopez', 'Weber', 'Ali', 'Brown', 'Davis', 'Miller', 'Wilson'];
const CONNECTORS = ['J1772', 'CCS', 'NACS', 'Tesla', 'Type2'];
const TYPES = ['level2', 'wallbox', 'fast_dc'];

// Austin + a few spillover cities (keeps Google Maps demo clustered)
const AREAS = [
  { city: 'Austin', lat: 30.2672, lng: -97.7431, spread: 0.12, n: 34 },
  { city: 'Round Rock', lat: 30.5083, lng: -97.6789, spread: 0.06, n: 8 },
  { city: 'South Congress', lat: 30.25, lng: -97.749, spread: 0.04, n: 8 },
  { city: 'Mueller', lat: 30.298, lng: -97.702, spread: 0.04, n: 5 },
];

const STREETS = ['E 6th St', 'S Congress Ave', 'Guadalupe St', 'Burnet Rd', 'S Lamar Blvd', 'Airport Blvd', 'Manor Rd', 'W Anderson Ln', 'E Riverside Dr', 'N Loop Blvd'];

async function main() {
  console.log('Seeding VoltShare (node)…');
  await prisma.review.deleteMany();
  await prisma.payout.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.charger.deleteMany();
  await prisma.user.deleteMany();

  const passwordHash = await bcrypt.hash('demo12345', 10);
  const adminHash = await bcrypt.hash('admin123', 10);

  await prisma.user.create({
    data: { email: 'admin@voltshare.local', passwordHash: adminHash, fullName: 'VoltShare Admin', isHost: true, isAdmin: true },
  });

  // 40 hosts + 79 drivers = 119 + admin = 120 active users
  const hosts = [];
  for (let i = 1; i <= 40; i++) {
    const fn = `${pick(FIRST)} ${pick(LAST)}`;
    hosts.push(await prisma.user.create({
      data: {
        email: `host${i}@demo.voltshare`,
        passwordHash,
        fullName: `${fn} (host)`,
        isHost: true,
        isDriver: true,
        stripeAccountId: `acct_mock_seed${i}`,
      },
    }));
  }
  const drivers = [];
  for (let i = 1; i <= 79; i++) {
    const fn = `${pick(FIRST)} ${pick(LAST)}`;
    drivers.push(await prisma.user.create({
      data: {
        email: `driver${i}@demo.voltshare`,
        passwordHash,
        fullName: `${fn}`,
        isHost: false,
        isDriver: true,
      },
    }));
  }
  console.log(`users: ${1 + hosts.length + drivers.length}`);

  // Chargers (~55)
  const chargers = [];
  let hi = 0;
  for (const area of AREAS) {
    for (let i = 0; i < area.n; i++) {
      const host = hosts[hi++ % hosts.length];
      const lat = area.lat + (rand() - 0.5) * 2 * area.spread;
      const lng = area.lng + (rand() - 0.5) * 2 * area.spread;
      const fast = rand() > 0.75;
      chargers.push(await prisma.charger.create({
        data: {
          hostId: host.id,
          name: `${pick(['Maple', 'Cedar', 'Solar', 'Lone Star', 'Bluebonnet', 'Pecan', 'Zilker'])} ${fast ? 'DC Fast' : 'Home'} ${chargers.length + 1}`,
          description: 'Home charger shared on VoltShare. Driveway access, Wi-Fi, flexible hours.',
          chargerType: fast ? 'fast_dc' : pick(TYPES),
          kwSpeed: fast ? pick([50, 60, 120, 150]) : pick([7.2, 9.6, 11.5, 19.2]),
          connectorType: pick(CONNECTORS),
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          address: `${100 + Math.floor(rand() * 4800)} ${pick(STREETS)}`,
          city: area.city,
          country: 'USA',
          priceKwh: Number((0.18 + rand() * 0.35).toFixed(2)),
          priceHour: Number((rand() * 3).toFixed(2)),
          liveStatus: rand() > 0.12 ? 'available' : pick(['busy', 'offline']),
          avgRating: Number((4 + rand() * 1).toFixed(1)),
          ratingCount: Math.floor(rand() * 25),
        },
      }));
    }
  }
  console.log(`chargers: ${chargers.length}`);

  // Bookings + payments targeting $8,400+ volume (e.g. 150 bookings avg ~$60 = $9,000)
  let totalCents = 0;
  let bookingCount = 0;
  const now = Date.now();
  for (let i = 0; i < 150; i++) {
    const charger = pick(chargers);
    const driver = pick(drivers);
    if (charger.hostId === driver.id) continue;
    const daysAgo = Math.floor(rand() * 60);
    const start = new Date(now - daysAgo * 86400000 - Math.floor(rand() * 12) * 3600000);
    const hours = pick([1, 1.5, 2, 2, 3, 4]);
    const end = new Date(start.getTime() + hours * 3600000);
    const kwh = charger.kwSpeed * hours * 0.85;
    const cost = kwh * charger.priceKwh + hours * (charger.priceHour || 0);
    const amountCents = Math.max(500, Math.round(cost * 100));
    totalCents += amountCents;

    const booking = await prisma.booking.create({
      data: {
        chargerId: charger.id,
        driverId: driver.id,
        startTime: start,
        endTime: end,
        status: 'completed',
        totalKwh: Math.round(kwh * 100) / 100,
        totalCostCents: amountCents,
      },
    });
    bookingCount++;
    await prisma.payment.create({
      data: {
        bookingId: booking.id,
        driverId: driver.id,
        amountCents,
        status: 'succeeded',
        stripePaymentIntentId: `pi_mock_seed${booking.id}`,
      },
    });
    const hostCut = Math.round(amountCents * 0.85);
    await prisma.payout.create({
      data: {
        hostId: charger.hostId,
        bookingId: booking.id,
        amountCents: hostCut,
        status: 'paid',
      },
    });
    // a few reviews
    if (rand() > 0.6) {
      await prisma.review.create({
        data: {
          bookingId: booking.id,
          chargerId: charger.id,
          authorId: driver.id,
          rating: 4 + Math.floor(rand() * 2),
          comment: pick(['Great host, fast charge!', 'Easy access, would book again.', 'Reliable overnight charging.', 'Spotless setup, clear instructions.']),
        },
      });
    }
  }
  console.log(`bookings: ${bookingCount}, volume: $${(totalCents / 100).toFixed(2)}`);

  // A handful of upcoming bookings for live map demo
  for (let i = 0; i < 8; i++) {
    const charger = pick(chargers);
    const driver = pick(drivers);
    const start = new Date(now + (i + 1) * 3600000);
    const end = new Date(start.getTime() + 2 * 3600000);
    const b = await prisma.booking.create({
      data: { chargerId: charger.id, driverId: driver.id, startTime: start, endTime: end, status: 'confirmed', totalKwh: 20, totalCostCents: 1200 },
    });
    await prisma.payment.create({
      data: { bookingId: b.id, driverId: driver.id, amountCents: 1200, status: 'requires_payment', stripePaymentIntentId: `pi_mock_upcoming${b.id}` },
    });
  }

  const stats = await prisma.payment.aggregate({ _sum: { amountCents: true }, where: { status: 'succeeded' } });
  console.log('done. volumeCents=', stats._sum.amountCents);
}

main().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
