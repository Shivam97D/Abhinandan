import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import { IS_DEMO_SHOP, DEMO_SCHEMA } from './demoShop'
import { currentShop } from './shopContext'

// One connection pool per server instance, shared by every shop's client. The
// adapter's `schema` option only qualifies table names in the generated SQL (it
// never changes search_path on a connection), so sharing the pool is safe.
const g = globalThis as unknown as { pgPool?: Pool; prismaBySchema?: Map<string, PrismaClient> }

function pool(): Pool {
  if (!g.pgPool) {
    const connectionString = process.env.DATABASE_URL || process.env.DIRECT_URL!
    g.pgPool = new Pool({
      connectionString,
      // Hosted Postgres needs TLS; a local test database (Supabase CLI) has none.
      ssl: /@(127\.0\.0\.1|localhost)[:/]/.test(connectionString) ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    })
  }
  return g.pgPool
}

const SCHEMA_RE = /^(public|demo|shop_[a-z0-9_]{2,40})$/

/** The Prisma client bound to one shop schema (cached per server instance). */
export function prismaForSchema(schema: string): PrismaClient {
  if (!SCHEMA_RE.test(schema)) throw new Error(`Invalid shop schema: ${schema}`)
  g.prismaBySchema ??= new Map()
  let client = g.prismaBySchema.get(schema)
  if (!client) {
    const adapter = new PrismaPg(pool(), schema === 'public' ? undefined : { schema })
    client = new PrismaClient({ adapter, log: ['error'] })
    g.prismaBySchema.set(schema, client)
  }
  return client
}

/** This deployment's home schema: `demo` on the demo deployment, else `public`
 *  (the original shop). Used for the shop registry and by one-off scripts. */
export const basePrisma = prismaForSchema(IS_DEMO_SHOP ? DEMO_SCHEMA : 'public')

function activeClient(): PrismaClient {
  const shop = currentShop()
  if (shop) return prismaForSchema(shop.schemaName)
  // The demo deployment has a single shop, and scripts (no NEXT_RUNTIME) talk
  // to the home schema. Inside the live app every request must name its shop:
  // failing loudly beats silently reading the original shop's data.
  if (IS_DEMO_SHOP || !process.env.NEXT_RUNTIME) return basePrisma
  throw new Error('No shop context: wrap this route with withShop() from lib/shopRoute')
}

/** The current shop's database. Same API as a PrismaClient. */
export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop) {
    const client = activeClient()
    const value = Reflect.get(client, prop, client)
    return typeof value === 'function' ? value.bind(client) : value
  },
})
