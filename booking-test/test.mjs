import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import Stripe from "stripe";
import worker from "./worker.mjs";
const db = new DatabaseSync(":memory:");
db.exec(readFileSync("schema.sql", "utf8"));
const c = {
  bed: 2,
  bath: 2,
  half: 1,
  kitchen: 1,
  living: 1,
  other: 0,
  oven: 1,
  fridge: 0,
};
assert.equal(FunPricing.calculateBooking(c).total, 22900);
assert.equal(FunPricing.calculateBooking(c, true).total, 26400);
assert.equal(FunPricing.calculateBooking(c, true).tax, 1257);
assert.throws(() => FunPricing.calculateBooking({ ...c, bath: -1 }));
const slots = FunPricing.visitOptions();
assert(slots.some((s) => s.urgent) && slots.some((s) => !s.urgent));
const hour = FunPricing.visitOptions()[0].starts;
assert(
  !FunPricing.visitOptions(hour).find((s) => s.starts === hour + 86400000)
    .urgent,
);
const env = {
  BOOKING_MODE: "test",
  STRIPE_WEBHOOK_SECRET: crypto.randomUUID(),
  PUBLIC_ORIGIN: "https://example.test",
  STRIPE_SECRET_KEY: "rk_" + "test_" + crypto.randomUUID(),
  DB: {
    prepare(sql) {
      return {
        bind(...args) {
          const s = db.prepare(sql);
          return { first: () => s.get(...args), run: () => s.run(...args) };
        },
        all: () => ({ results: db.prepare(sql).all() }),
      };
    },
  },
};
const v = {
  attempt: crypto.randomUUID(),
  name: "Example",
  city: "Edmonton",
  phone: "7805550100",
  email: "qa@example.test",
  postal: "T5J 0N3",
  street: "Example street",
  slot: slots.find((s) => !s.urgent).id,
  expected: 22900,
  counts: c,
};
const req = (v) =>
  new Request(env.PUBLIC_ORIGIN + "/api/checkout", {
    method: "POST",
    headers: { Origin: env.PUBLIC_ORIGIN },
    body: JSON.stringify(v),
  });
let state = "requires_capture",
  calls = 0;
const sessions = new Map();
globalThis.fetch = async (url, opts) => {
  if (opts.method === "POST") {
    const params = new URLSearchParams(opts.body);
    assert.equal(params.get("payment_intent_data[capture_method]"), "manual");
    assert.equal(params.get("line_items[0][price_data][unit_amount]"), "22900");
    assert.equal(params.get("customer_email"), "customer@example.com");
    assert(!params.has("payment_method_types[0]"));
    const id = "cs_test_" + ++calls;
    sessions.set(id, params.get("client_reference_id"));
    return Response.json({
      id,
      livemode: false,
      url: "https://checkout.stripe.com/example",
    });
  }
  const id = new URL(url).pathname.split("/").pop();
  return Response.json({
    id,
    livemode: false,
    client_reference_id: sessions.get(id),
    currency: "cad",
    amount_total: 22900,
    payment_intent: {
      status: state,
      amount_capturable: 22900,
      amount_received: state === "succeeded" ? 22900 : 0,
    },
    status: "complete",
  });
};
assert.equal((await worker.fetch(req({ ...v, expected: 1 }), env)).status, 409);
assert.equal(
  (await worker.fetch(req({ ...v, city: "Ottawa" }), env)).status,
  400,
);
assert.equal(
  (await worker.fetch(req(v), { ...env, BOOKING_MODE: "live" })).status,
  503,
);
assert.equal(
  (await worker.fetch(req(v), { ...env, STRIPE_SECRET_KEY: "mock" })).status,
  503,
);
const submit = await worker.fetch(req(v), env);
assert.equal(submit.status, 201, await submit.text());
assert.equal((await worker.fetch(req(v), env)).status, 200);
assert.equal(calls, 1);
assert.equal(db.prepare("SELECT count(*) AS n FROM requests").get().n, 1);
assert.equal(
  (await worker.fetch(req({ ...v, city: "St. Albert" }), env)).status,
  409,
);
const payload = JSON.stringify({
  livemode: false,
  type: "checkout.session.completed",
  data: {
    object: { object: "checkout.session", client_reference_id: v.attempt },
  },
});
const stripe = new Stripe("mock");
const sign = await stripe.webhooks.generateTestHeaderStringAsync({
  payload,
  secret: env.STRIPE_WEBHOOK_SECRET,
});
const sendEvent = (signature) =>
  worker.fetch(
    new Request(env.PUBLIC_ORIGIN + "/api/stripe-events", {
      method: "POST",
      headers: { "stripe-signature": signature },
      body: payload,
    }),
    env,
  );
assert.equal((await sendEvent("wrong")).status, 400);
assert.equal((await sendEvent(sign)).status, 200);
assert.equal(
  db.prepare("SELECT state FROM dispatch").get().state,
  "authorized",
);
state = "succeeded";
await worker.scheduled(null, env);
assert.equal(db.prepare("SELECT state FROM dispatch").get().state, "paid");
assert.equal((await sendEvent(sign)).status, 200);
const other = { ...v, attempt: crypto.randomUUID() };
assert.equal((await worker.fetch(req(other), env)).status, 201);
state = "canceled";
await worker.scheduled(null, env);
assert.equal(
  db.prepare("SELECT state FROM requests WHERE id=?").get(other.attempt).state,
  "cancelled",
);
assert.equal(db.prepare("SELECT count(*) AS n FROM dispatch").get().n, 1);
console.log(
  "PASS totals, tax, cutoff, amount tampering, mode isolation, repeated checkout, signed webhooks, capture, cancellation and dispatch",
);
