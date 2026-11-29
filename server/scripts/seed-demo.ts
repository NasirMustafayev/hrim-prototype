import { PrismaClient } from '@prisma/client';
import { seedDemoData } from '../src/middleware/demo.middleware.js';

async function main() {
  const prisma = new PrismaClient();
  try {
    const { company, demoUser } = await seedDemoData(prisma);
    console.log('✅ Demo data seeded');
    console.log(`Company: ${company.name} (${company.id})`);
    console.log(`Demo admin: ${demoUser.email}`);
  } catch (err) {
    console.error('❌ Failed to seed demo data', err);
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}

main();
