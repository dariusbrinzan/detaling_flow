import type Stripe from "stripe"
import { type Plan } from "@/lib/billing/plans"
import { stripeSettings } from "@/lib/billing/server"
import { identifier } from "@/lib/forms"
import { adminClient } from "@/lib/supabase/admin"

export async function POST(request: Request) {
  const stripe = stripeSettings()
  const secret = process.env.STRIPE_WEBHOOK_SECRET
  const signature = request.headers.get("stripe-signature")
  if (!stripe || !secret) return new Response(null, { status: 503 })
  if (!signature) return new Response(null, { status: 400 })

  let event: Stripe.Event
  try {
    event = stripe.api.webhooks.constructEvent(await request.text(), signature, secret)
  } catch {
    return new Response(null, { status: 400 })
  }
  if (event.livemode !== stripe.live) return new Response(null, { status: 400 })
  if (event.type === "checkout.session.expired") {
    const session = event.data.object
    const { studio_id, checkout_nonce } = session.metadata ?? {}
    if (identifier.safeParse(studio_id).success && identifier.safeParse(checkout_nonce).success) {
      const { error } = await adminClient().rpc("clear_checkout", { target_studio: studio_id, checkout: checkout_nonce })
      if (error) return new Response(null, { status: 503 })
    }
    return new Response(null, { status: 200 })
  }

  if (!["customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted",
    "customer.subscription.paused", "customer.subscription.resumed"].includes(event.type)) {
    return new Response(null, { status: 200 })
  }

  const incoming = event.data.object as Stripe.Subscription
  if (!identifier.safeParse(incoming.metadata?.studio_id).success) return new Response(null, { status: 200 })
  try {
    const current = event.type === "customer.subscription.deleted" ? incoming : await stripe.api.subscriptions.retrieve(incoming.id)
    const item = current.items.data[0]
    const plan = Object.entries(stripe.prices).find(([, id]) => id === item?.price.id)?.[0] as Plan | undefined
    if (!plan || current.items.data.length !== 1 || current.livemode !== stripe.live) return new Response(null, { status: 422 })

    const customer = typeof current.customer === "string" ? current.customer : current.customer.id
    const accessEnds = current.status === "trialing" ? current.trial_end : item.current_period_end
    const { data, error } = await adminClient().rpc("apply_stripe_subscription", {
      stripe_event: event.id, event_time: event.created, target_studio: incoming.metadata.studio_id,
      customer_ref: customer, subscription_ref: current.id, new_plan: plan, new_status: current.status,
      access_until: accessEnds ? new Date(accessEnds * 1000).toISOString() : null,
    })
    return new Response(null, { status: error || !data ? 503 : 200 })
  } catch {
    return new Response(null, { status: 503 })
  }
}
