"use server"

import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { plans, type Plan } from "@/lib/billing/plans"
import { stripeSettings } from "@/lib/billing/server"
import type { FormState } from "@/lib/forms"
import { adminClient } from "@/lib/supabase/admin"
import { requireStudio } from "@/lib/workspace"

export async function beginCheckout(slug: string, tier: Plan, _: FormState): Promise<FormState> {
  const { db, role, studio } = await requireStudio(slug)
  const stripe = stripeSettings()
  const origin = process.env.APP_URL
  if (role !== "owner" || !Object.hasOwn(plans, tier)) return { error: "Only a studio owner can start checkout." }
  if (!stripe || !origin || process.env.DETAILFLOW_DEMO_MODE === "true") return { error: "Checkout is unavailable in this environment." }

  const { data: current, error } = await db.from("studio_subscriptions").select("stripe_customer_id, status").eq("studio_id", studio.id).single()
  if (error || !current) return { error: "Unable to load subscription details." }
  let url: string | null = null
  try {
    const price = await stripe.api.prices.retrieve(stripe.prices[tier])
    if (!price.active || price.currency !== "eur" || price.recurring?.interval !== "month" || price.recurring.interval_count !== 1
      || price.unit_amount !== plans[tier].price * 100 || price.livemode !== stripe.live) {
      return { error: "The Stripe price for this plan is unavailable." }
    }
    const customer = current.stripe_customer_id ?? (await stripe.api.customers.create({
      metadata: { studio_id: studio.id },
    }, { idempotencyKey: `detailflow-customer/${studio.id}` })).id
    const { data: reservation, error: reserveError } = await adminClient().rpc("reserve_checkout", {
      target_studio: studio.id, target_plan: tier, customer_ref: customer,
    })
    if (reserveError || !reservation) return { error: "A checkout or subscription already exists. Manage it before changing plans." }

    const start = Date.parse(reservation.started_at) / 1000
    const trialEnds = Math.floor(Date.parse(reservation.trial_ends_at) / 1000)
    const returnUrl = new URL(`/${slug}/billing`, origin)
    const session = await stripe.api.checkout.sessions.create({
      mode: "subscription", customer, client_reference_id: studio.id,
      line_items: [{ price: price.id, quantity: 1 }],
      metadata: { studio_id: studio.id, checkout_nonce: reservation.nonce },
      subscription_data: { metadata: { studio_id: studio.id }, ...(trialEnds - start > 173000 ? { trial_end: trialEnds } : {}) },
      expires_at: start + 86300, success_url: `${returnUrl}?checkout=success`, cancel_url: returnUrl.toString(),
    }, { idempotencyKey: `detailflow-checkout/${reservation.nonce}` })
    url = session.url
  } catch {
    return { error: "Stripe couldn’t start checkout. Try again shortly." }
  }
  if (!url) return { error: "Checkout is unavailable." }
  redirect(url)
}

export async function manageBilling(slug: string, _: FormState): Promise<FormState> {
  const { role, studio, db } = await requireStudio(slug)
  const stripe = stripeSettings()
  if (role !== "owner" || !stripe || !process.env.APP_URL || process.env.DETAILFLOW_DEMO_MODE === "true") {
    return { error: "The billing portal is unavailable." }
  }
  const { data } = await db.from("studio_subscriptions").select("stripe_customer_id").eq("studio_id", studio.id).single()
  if (!data?.stripe_customer_id) return { error: "Start a subscription to open the billing portal." }
  let url
  try {
    const session = await stripe.api.billingPortal.sessions.create({
      customer: data.stripe_customer_id, return_url: new URL(`/${slug}/billing`, process.env.APP_URL).toString(),
    })
    url = session.url
  } catch {
    return { error: "Stripe couldn’t open the billing portal." }
  }
  redirect(url)
}

export async function expireCheckout(slug: string, _: FormState): Promise<FormState> {
  const { role, studio, db } = await requireStudio(slug)
  const stripe = stripeSettings()
  if (role !== "owner" || !stripe || process.env.DETAILFLOW_DEMO_MODE === "true") return { error: "Checkout is unavailable." }
  const { data } = await db.from("studio_subscriptions").select("stripe_customer_id, checkout_nonce").eq("studio_id", studio.id).single()
  if (!data?.stripe_customer_id || !data.checkout_nonce) return { error: "There is no pending checkout." }

  try {
    const sessions = await stripe.api.checkout.sessions.list({ customer: data.stripe_customer_id, limit: 20 })
    const session = sessions.data.find((entry) => entry.metadata?.checkout_nonce === data.checkout_nonce)
    if (session?.status === "complete") return { error: "Checkout is complete. Wait for Stripe to update the subscription." }
    if (session?.status === "open") await stripe.api.checkout.sessions.expire(session.id)
    const { error } = await adminClient().rpc("clear_checkout", { target_studio: studio.id, checkout: data.checkout_nonce })
    if (error) return { error: "Unable to update the pending checkout." }
  } catch {
    return { error: "Unable to cancel the pending checkout." }
  }
  revalidatePath(`/${slug}/billing`)
  return { notice: "Pending checkout canceled." }
}
