import Link from "next/link"
import { getTranslation } from "@/lib/translate-server"
import { supabaseConfig } from "@/lib/supabase/env"
import { invitationPath } from "@/lib/auth-navigation"
import { DemoForm, SignInForm } from "../forms"

export default async function SignIn({ searchParams }: { searchParams: Promise<{ next?: string; confirmation?: string }> }) {
  const t = await getTranslation()
  const { next, confirmation } = await searchParams
  return <section className="panel p-6 sm:p-8">
    <h1 className="text-2xl font-semibold tracking-tight">{t("Sign in to your studio")}</h1>
    <p className="mb-6 mt-2 text-sm text-muted-foreground">{t("Manage your detailing business in one workspace.")}</p>
    {confirmation === "failed" && <p className="error mb-4" role="alert">{t("This confirmation link is invalid or has expired.")}</p>}
    {supabaseConfig() ? <SignInForm next={invitationPath(next) ?? undefined} demo={process.env.DETAILFLOW_DEMO_MODE === "true"} /> : <p className="error">{t("Add your Supabase configuration to start using DetailFlow.")}</p>}
    {process.env.DETAILFLOW_DEMO_MODE === "true" && <DemoForm />}
    <Link href="/simulator" className="mt-4 block text-center text-sm text-primary hover:underline">{t("Try the wrap simulator")}</Link>
  </section>
}
