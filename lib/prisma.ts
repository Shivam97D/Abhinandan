import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import { IS_DEMO_SHOP, DEMO_SCHEMA } from './demoShop'

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient }

function createClient() {
  const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL!
  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: 5,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  })
  // The demo deployment reads/writes its own `demo` schema; the live shop keeps `public`.
  const adapter = new PrismaPg(pool, IS_DEMO_SHOP ? { schema: DEMO_SCHEMA } : undefined)
  return new PrismaClient({ adapter, log: ['error'] })
}

export const prisma = globalForPrisma.prisma ?? createClient()
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma
