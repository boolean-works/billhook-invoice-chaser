import assert from "node:assert/strict"
import { test } from "node:test"
import { verifyStripeSignature } from "./stripe"

// Reference header made by Stripe's official Node package (stripe 23.4.0, webhooks.generateTestHeaderString) for this
// exact payload, secret and timestamp. Test values only: not a real signing secret.
const payload = JSON.stringify({ id: "evt_test", type: "checkout.session.completed", data: { object: { payment_status: "paid", amount_total: 684000, metadata: { invoice_number: "INV-2163" } } } })
const secret = "whsec_test_secret_for_unit_tests"
const t = 1798190400
const header = `t=${t},v1=b9190188f003b2bf556d4e1baea8b3c80d5817edcd5a6f27201f7de564a5da01` // gitleaks:allow (public test vector)

test("Stripe webhook signature: matches Stripe's own library, and refuses tampering, wrong secrets and replays", () => {
  assert.equal(verifyStripeSignature(payload, header, secret, t), true)
  assert.equal(verifyStripeSignature(payload, header, secret, t + 299), true)
  assert.equal(verifyStripeSignature(payload, header, secret, t + 301), false, "older than five minutes")
  assert.equal(verifyStripeSignature(payload.replace("684000", "1"), header, secret, t), false, "body changed")
  assert.equal(verifyStripeSignature(payload, header, "whsec_wrong", t), false)
  assert.equal(verifyStripeSignature(payload, `t=${t},v1=deadbeef,${header.split(",")[1]}`, secret, t), true, "any matching v1 passes")
  assert.equal(verifyStripeSignature(payload, null, secret, t), false)
  assert.equal(verifyStripeSignature(payload, "v1=abc", secret, t), false)
})
