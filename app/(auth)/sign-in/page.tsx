import { supabaseConfig } from "@/lib/supabase/env"
import { invitationPath } from "@/lib/auth-navigation"
import { DemoForm, SignInForm } from "../forms"

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; confirmation?: string }> }) {
  const { next, confirmation } = await searchParams
  return <section className="panel p-6 sm:p-8">
    <h1 className="text-2xl font-semibold tracking-tight">Sign in to your studio</h1>
    <p className="mb-6 mt-2 text-sm text-muted-foreground">Manage your detailing business in one workspace.</p>
    {confirmation === "failed" && <p className="error mb-4" role="alert">This confirmation link is invalid or has expired.</p>}
    {supabaseConfig() ? <SignInForm next={invitationPath(next) ?? undefined} demo={process.env.DETAILFLOW_DEMO_MODE === "true"} /> : <p className="error">Add your Supabase configuration to start using DetailFlow.</p>}
    {process.env.DETAILFLOW_DEMO_MODE === "true" && <DemoForm />}
  </section>
}
