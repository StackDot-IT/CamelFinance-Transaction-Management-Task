import { Plan, PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

interface SeedUser {
  username: string;
  email: string;
  plan: Plan;
  expiryDate: Date;
  createdAt: Date;
}

const users: SeedUser[] = [
  {
    username: 'john_doe',
    email: 'john@example.com',
    plan: Plan.monthly,
    expiryDate: new Date('2026-05-10T00:00:00Z'),
    createdAt: new Date('2026-03-10T00:00:00Z'),
  },
  {
    username: 'jane_smith',
    email: 'jane@example.com',
    plan: Plan.yearly,
    expiryDate: new Date('2027-04-11T00:00:00Z'),
    createdAt: new Date('2026-04-11T00:00:00Z'),
  },
  {
    username: 'alex_kumar',
    email: 'alex@example.com',
    plan: Plan.monthly,
    expiryDate: new Date('2026-05-01T00:00:00Z'),
    createdAt: new Date('2026-04-01T00:00:00Z'),
  },
];

async function main(): Promise<void> {
  for (const user of users) {
    await prisma.user.upsert({
      where: { username: user.username },
      update: {},
      create: user,
    });
  }
  console.log(`Seeded ${users.length} users.`);
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Seeding failed:', message);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
