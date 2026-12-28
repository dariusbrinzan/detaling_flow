import "server-only"
import Stripe from "stripe"
import { requireStudio } from "@/lib/workspace"
import type { Entitlements, Plan } from "./plans"

export function stripeSettings() {
  const { STRIPE_SECRET_KEY, STRIPE_MODE = "test", STRIPE_PRICE_STARTER, STRIPE_PRICE_PROFESSIONAL, STRIPE_PRICE_BUSINESS } = process.env
  if (!STRIPE_SECRET_KEY || !STRIPE_PRICE_STARTER || !STRIPE_PRICE_PROFESSIONAL || !STRIPE_PRICE_BUSINESS
    || !["test", "live"].includes(STRIPE_MODE) || !STRIPE_SECRET_KEY.startsWith(`sk_${STRIPE_MODE}_`)
    || (process.env.NODE_ENV !== "production" && STRIPE_MODE !== "test")) return null

  return {
    api: new Stripe(STRIPE_SECRET_KEY, { maxNetworkRetries: 2 }),
    live: STRIPE_MODE === "live",
    prices: { starter: STRIPE_PRICE_STARTER, professional: STRIPE_PRICE_PROFESSIONAL, business: STRIPE_PRICE_BUSINESS } satisfies Record<Plan, string>,
  }
}

export async function getEntitlements(slug: string): Promise<Entitlements> {
  const { studio, db } = await requireStudio(slug)
  const { data, error } = await db.rpc("studio_entitlements", { target_studio: studio.id })
  if (error || !data) throw new Error("Unable to verify studio plan access", { cause: error })
  return data
}
