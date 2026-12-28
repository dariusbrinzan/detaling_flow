import { getTranslation } from "@/lib/translate-server"
import { notFound } from "next/navigation"
import { Check } from "lucide-react"
import { Heading, Section } from "@/components/records"
import { RecordForm } from "@/components/record-form"
import { plans, type Plan } from "@/lib/billing/plans"
import { getEntitlements, stripeSettings } from "@/lib/billing/server"
import { dateTime, statusLabel } from "@/lib/format"
import { requireStudio } from "@/lib/workspace"
import { beginCheckout, expireCheckout, manageBilling } from "./actions"

export default async function Billing({ params, searchParams }: {
  params: Promise<{ studio: string }>
  searchParams: Promise<{ checkout?: string }>
}) {
  const t = await getTranslation()
  const { studio: slug } = await params
  const { role, studio, db } = await requireStudio(slug)
  if (role !== "owner" && role !== "manager") notFound()
  const [record, access] = await Promise.all([
    db.from("studio_subscriptions").select("*").eq("studio_id", studio.id).single(),
    getEntitlements(slug),
  ])
  if (record.error || !record.data) throw new Error("Unable to load subscription", { cause: record.error })

  const billing = record.data
  const checkout = (await searchParams).checkout
  const configured = Boolean(stripeSettings()) && process.env.DETAILFLOW_DEMO_MODE !== "true"
  const localTrial = !billing.stripe_subscription_id && Date.parse(billing.trial_ends_at) > Date.now()
  const stripeManages = billing.stripe_subscription_id && !["canceled", "incomplete_expired"].includes(billing.status)

  return <>
    <Heading title={t("Billing")} description={t("Your studio plan and subscription.")} />
    {checkout === "success" && <p role="status" className="mb-4 text-sm text-muted-foreground">{t("Checkout completed. Plan access updates when Stripe confirms the subscription.")}</p>}
    <div className="mb-4">
      <Section title={localTrial ? t("14-day free trial") : access.plan ? `${plans[access.plan].title} plan` : "Studio subscription"}>
        <p className="text-sm text-muted-foreground">
          {localTrial ? t("Trial ends {0}.", dateTime(billing.trial_ends_at, studio.timezone, studio.locale))
            : !billing.stripe_subscription_id ? t("The studio’s free trial has ended.")
              : t("Subscription status: {0}.", t(statusLabel(billing.status)))}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {role === "owner" && configured && billing.stripe_customer_id && <RecordForm compact action={manageBilling.bind(null, slug)} label={t("Manage in Stripe")} />}
          {role === "owner" && configured && billing.checkout_nonce && !stripeManages && <RecordForm compact action={expireCheckout.bind(null, slug)} label={t("Cancel pending checkout")} />}
        </div>
      </Section>
    </div>
    {!configured && <p className="mb-4 text-sm text-muted-foreground">{t("Checkout is unavailable in this environment.")}</p>}
    <div className="grid items-start gap-4 md:grid-cols-3">
      {(Object.entries(plans) as [Plan, typeof plans[Plan]][]).map(([tier, plan]) => <Section key={tier} title={plan.title}>
        <p className="mb-3 text-2xl font-semibold">€{plan.price}<span className="text-sm font-normal text-muted-foreground">{" "}{t("/ month")}</span></p>
        <p className="mb-3 text-sm font-medium">{t(plan.employees)}</p>
        <ul className="mb-4 space-y-2 text-sm text-muted-foreground">
          {tier !== "starter" && <li className="flex items-center gap-2"><Check className="size-4 shrink-0 text-primary" />{tier === "business" ? t("Everything in Professional") : t("Everything in Starter")}</li>}
          {plan.features.map((feature) => <li className="flex items-center gap-2" key={feature}><Check className="size-4 shrink-0 text-primary" />{t(feature)}</li>)}
        </ul>
        {role === "owner" && configured && !stripeManages && <RecordForm action={beginCheckout.bind(null, slug, tier)} label={t("Choose {0}", plan.title)} />}
      </Section>)}
    </div>
  </>
}
