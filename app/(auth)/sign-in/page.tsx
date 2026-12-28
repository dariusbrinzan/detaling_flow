import { supabaseConfig } from "@/lib/supabase/env"
import { SignInForm } from "../forms"

export default function SignIn() {
  return <section className="panel p-6 sm:p-8">
    <h1 className="text-2xl font-semibold tracking-tight">Sign in to your studio</h1>
    <p className="mb-6 mt-2 text-sm text-muted-foreground">Manage your detailing business in one workspace.</p>
    {supabaseConfig() ? <SignInForm /> : <p className="error">Add your Supabase configuration to start using DetailFlow.</p>}
  </section>
}
