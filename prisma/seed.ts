import * as dotenv from 'dotenv'
import path from 'node:path'
dotenv.config({ path: path.resolve(process.cwd(), '.env.local') })

import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const directUrl = process.env.DIRECT_URL!
// Hosted Postgres needs TLS; a local test database (Supabase CLI) has none.
const pool = new Pool({
  connectionString: directUrl,
  ssl: /@(127\.0\.0\.1|localhost)[:/]/.test(directUrl) ? false : { rejectUnauthorized: false },
})
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('Running safe database seed (non-destructive)...')

  console.log('Seeding deliverable menu items...')
  const snacksItems = [
    // `image` is a bundled photo (public/photos/menu, credits at /credits). It is
    // only used when the item is first CREATED — an owner-uploaded photo is never
    // overwritten by a re-seed.
    { name: 'Vada Pav', price: 20, category: 'Snacks', image: '/photos/menu/vada-pav.jpg' },
    { name: 'Poha', price: 25, category: 'Snacks', image: '/photos/menu/kande-pohe.jpg' },
    { name: 'Upma', price: 25, category: 'Snacks', image: '/photos/menu/upma.jpg' },
    { name: 'Shira', price: 30, category: 'Snacks', image: '/photos/menu/sheera.jpg' },
    { name: 'Khichadi', price: 35, category: 'Snacks', image: '/photos/menu/sabudana-khichdi.jpg' },
    { name: 'Udid Vada', price: 35, category: 'Snacks', image: '/photos/menu/medu-vada.jpg' },
  ]

  for (const item of snacksItems) {
    const id = `snacks_${item.name.toLowerCase().replace(/\s+/g, '_')}`
    await prisma.menuItem.upsert({
      where: { id },
      update: {
        name: item.name,
        price: item.price,
        category: item.category,
      },
      create: {
        id,
        section: 'snacks',
        name: item.name,
        price: item.price,
        category: item.category,
        available: true,
        imageUrl: item.image,
      },
    })
  }
  console.log(`Seeded/Updated ${snacksItems.length} snacks menu items.`)

  console.log('Seeding initial staff users...')
  await prisma.user.upsert({
    where: { id: 'user_owner' },
    update: {
      role: 'owner',
      name: 'Owner',
      phone: '9999999999',
    },
    create: {
      id: 'user_owner',
      role: 'owner',
      name: 'Owner',
      phone: '9999999999',
    },
  })

  await prisma.user.upsert({
    where: { id: 'user_manager' },
    update: {
      role: 'section_manager',
      name: 'Manager',
      phone: '9999999998',
    },
    create: {
      id: 'user_manager',
      role: 'section_manager',
      name: 'Manager',
      phone: '9999999998',
    },
  })
  console.log('Seeded Owner and Manager profiles.')

  console.log('Seeding default shop settings...')
  await prisma.shopSettings.upsert({
    where: { id: 'default' },
    update: {
      shopName: 'Nyahari Snacks Centre',
      upiId: 'paytmqr722wbp@ptys',
      upiMerchantName: 'Paytm',
    },
    create: {
      id: 'default',
      shopName: 'Nyahari Snacks Centre',
      upiId: 'paytmqr722wbp@ptys',
      upiMerchantName: 'Paytm',
    },
  })
  console.log('Seeded default shop settings.')
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end()
  })
