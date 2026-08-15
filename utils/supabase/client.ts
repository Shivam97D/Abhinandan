import { createBrowserClient } from '@supabase/ssr'
import { isDemo, DEMO_USER } from '@/lib/demo/config'

// ── Demo stub ────────────────────────────────────────────────────────────────
// In demo mode we must NOT open a real Supabase connection: the realtime
// channels carry live order broadcasts (token numbers / totals) from the real
// shop, which would leak into the demo. So createClient() returns a no-op stub
// whose channels do nothing and whose auth reports the demo owner.
function realClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
}

function makeDemoStub(): ReturnType<typeof realClient> {
  const channel = {
    on() { return channel },
    subscribe() { return channel },
    send() { return channel },
    track() { return Promise.resolve('ok') },
    untrack() { return Promise.resolve('ok') },
    unsubscribe() { return Promise.resolve('ok') },
    presenceState() { return {} },
  }
  const demoUser = {
    id: DEMO_USER.supabaseId,
    email: 'owner@demo.nyahari.app',
    user_metadata: { role: DEMO_USER.role, name: DEMO_USER.name },
  }
  return {
    channel: () => channel,
    removeChannel: () => {},
    removeAllChannels: () => {},
    auth: {
      getUser: async () => ({ data: { user: demoUser }, error: null }),
      getSession: async () => ({ data: { session: { user: demoUser } }, error: null }),
      signInWithPassword: async () => ({ data: { user: demoUser, session: null }, error: null }),
      signOut: async () => ({ error: null }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
    },
  } as unknown as ReturnType<typeof realClient>
}

export function createClient() {
  if (isDemo()) return makeDemoStub()
  return realClient()
}
