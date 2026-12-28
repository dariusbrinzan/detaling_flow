import assert from "node:assert/strict"
import test from "node:test"
import Stripe from "stripe"
import { signedStripeEvent } from "../lib/billing/webhook"

test("Stripe webhooks require a valid signature and the matching billing mode", () => {
  const { webhooks } = new Stripe("sk_test_fixture")
  const secret = "whsec_local_fixture"
  const payload = JSON.stringify({ id: "evt_fixture", type: "customer.subscription.updated", livemode: false })
  const signature = webhooks.generateTestHeaderString({ payload, secret })

  assert.equal(signedStripeEvent(webhooks, payload, signature, secret, false)?.id, "evt_fixture")
  assert.equal(signedStripeEvent(webhooks, payload, signature, secret, true), null)
  assert.equal(signedStripeEvent(webhooks, payload, signature, "whsec_wrong", false), null)
  assert.equal(signedStripeEvent(webhooks, payload.replace("evt_fixture", "evt_modified"), signature, secret, false), null)
})
