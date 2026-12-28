import type Stripe from "stripe"

export function signedStripeEvent(
  webhooks: Stripe.Webhooks,
  payload: string,
  signature: string,
  secret: string,
  liveMode: boolean,
): Stripe.Event | null {
  try {
    const event = webhooks.constructEvent(payload, signature, secret)
    return event.livemode === liveMode ? event : null
  } catch {
    return null
  }
}
