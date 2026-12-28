import { randomBytes } from "node:crypto"
import { createClient } from "@supabase/supabase-js"

const { DETAILFLOW_DEMO_MODE, NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, DEMO_EMAIL, DEMO_PASSWORD } = process.env
if (DETAILFLOW_DEMO_MODE !== "true" || !NEXT_PUBLIC_SUPABASE_URL || !SUPABASE_SECRET_KEY || !DEMO_EMAIL || !DEMO_PASSWORD) {
  throw new Error("Set DETAILFLOW_DEMO_MODE, the isolated Supabase project URL and secret, and the demo credentials.")
}
const db = createClient(NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
})

async function ensureUser(email, password) {
  const { data, error } = await db.auth.admin.createUser({ email, password, email_confirm: true })
  if (!error) return data.user.id
  if (error.code !== "email_exists" && error.code !== "user_already_exists") throw error

  for (let page = 1; ; page++) {
    const { data: result, error: listError } = await db.auth.admin.listUsers({ page, perPage: 100 })
    if (listError) throw listError
    const user = result.users.find((entry) => entry.email?.toLowerCase() === email.toLowerCase())
    if (user) return user.id
    if (result.users.length < 100) throw new Error("Existing demo user could not be located.")
  }
}

const owner = await ensureUser(DEMO_EMAIL, DEMO_PASSWORD)
const technician = await ensureUser("apex-technician@example.com", randomBytes(32).toString("base64url"))
const frontDesk = await ensureUser("apex-front-desk@example.com", randomBytes(32).toString("base64url"))
const { error } = await db.rpc("seed_apex", { owner_id: owner, technician_id: technician, front_desk_id: frontDesk })
if (error) throw error
console.log("Apex Auto Detailing demo is ready.")
