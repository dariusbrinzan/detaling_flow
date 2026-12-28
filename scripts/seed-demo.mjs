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
const { data: studio, error } = await db.rpc("seed_apex", { owner_id: owner, technician_id: technician, front_desk_id: frontDesk })
if (error) throw error
const { error: demoError } = await db.from("studios").update({ demo_workspace: true }).eq("id", studio)
if (demoError) throw demoError
const packages = {
  "Gloss and protect package": ["Exterior detailing", "One-stage polishing"],
  "New car protection package": ["Front-end PPF", "Ceramic coating", "Leather protection"],
}
const entries = [...new Set(Object.entries(packages).flatMap(([name, services]) => [name, ...services]))]
const { data: catalog, error: catalogError } = await db.from("services").select("id, name")
  .eq("studio_id", studio).is("archived_at", null).in("name", entries)
if (catalogError) throw catalogError
const ids = new Map(catalog.map(({ name, id }) => [name, id]))

for (const [name, services] of Object.entries(packages)) {
  const parent = ids.get(name)
  const parts = services.map((service) => ids.get(service))
  if (!parent || parts.some((service) => !service)) continue
  const { error: packageError } = await db.from("service_package_items").upsert(
    parts.map((service) => ({ studio_id: studio, package_id: parent, service_id: service })),
    { onConflict: "studio_id,package_id,service_id", ignoreDuplicates: true },
  )
  if (packageError) throw packageError
  const { error: updateError } = await db.from("services").update({ is_package: true }).eq("studio_id", studio).eq("id", parent)
  if (updateError) throw updateError
}

console.log("Apex Auto Detailing demo is ready.")
