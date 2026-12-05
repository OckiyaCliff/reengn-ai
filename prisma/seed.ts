import { PrismaClient } from "@prisma/client";
import { DEFAULT_PACKS } from "../src/lib/payments/types";

const prisma = new PrismaClient();

async function main() {
  for (const pack of DEFAULT_PACKS) {
    await prisma.pack.upsert({
      where: { id: pack.id },
      create: {
        id: pack.id,
        minutes: pack.minutes,
        priceCents: pack.priceCents,
        currency: pack.currency,
        active: true,
      },
      update: {
        minutes: pack.minutes,
        priceCents: pack.priceCents,
        currency: pack.currency,
        active: true,
      },
    });
  }
  console.log(`Seeded ${DEFAULT_PACKS.length} packs (+50% pricing)`);
}

main()
  .then(() => prisma.$disconnect())
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
