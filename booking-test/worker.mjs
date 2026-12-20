import Stripe from "stripe";
import "./public/pricing.js";
const { calculateBooking, visitOptions, roomRates } = globalThis.FunPricing;
const cities = ["Edmonton", "St. Albert"];
const json = (data, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status });
}
const local = (t) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton",
    dateStyle: "full",
    timeStyle: "short",
  }).format(new Date(t));
const getRequest = (env, id) =>
  env.DB.prepare("SELECT * FROM requests WHERE id=?").bind(id).first();
function stripeClient(env) {
  return new Stripe(env.STRIPE_SECRET_KEY, {
    httpClient: Stripe.createFetchHttpClient(),
    maxNetworkRetries: 1,
    timeout: 10000,
  });
}
function enabled(env) {
  if (!env.DB || !env.PUBLIC_ORIGIN) return false;
  if (env.BOOKING_MODE === "test")
    return /^rk_test_/.test(env.STRIPE_SECRET_KEY);
  return (
    env.BOOKING_MODE === "live" &&
    env.LIVE_APPROVED === "true" &&
    !!env.STRIPE_WEBHOOK_SECRET &&
    /^rk_live_/.test(env.STRIPE_SECRET_KEY)
  );
}
async function refresh(env, row, client) {
  if (!row.session || ["paid", "cancelled"].includes(row.state))
    return row.state;
  const session = await client.checkout.sessions.retrieve(row.session, {
    expand: ["payment_intent"],
  });
  if (
    session.id !== row.session ||
    session.livemode !== (env.BOOKING_MODE === "live") ||
    session.client_reference_id !== row.id ||
    session.amount_total !== row.amount ||
    session.currency !== "cad"
  )
    fail("Payment needs review.", 503);
  const payment = session.payment_intent;
  let state = "checkout";
  if (payment?.status === "succeeded" && payment.amount_received === row.amount)
    state = "paid";
  else if (
    session.status === "expired" ||
    payment?.status === "canceled" ||
    (session.status === "complete" &&
      payment?.status === "requires_payment_method")
  )
    state = "cancelled";
  else if (
    payment?.status === "requires_capture" &&
    payment.amount_capturable === row.amount
  )
    state = "authorized";
  // Recheck Stripe on each event. Late and repeated notifications cannot undo a terminal state.
  await env.DB.prepare(
    "UPDATE requests SET state=?,checked=unixepoch() WHERE id=? AND state NOT IN ('paid','cancelled') AND (state!='authorized' OR ?!='checkout')",
  )
    .bind(state, row.id, state)
    .run();
  return (await getRequest(env, row.id)).state;
}
async function webhook(req, env, client) {
  if (!env.STRIPE_WEBHOOK_SECRET) fail("Webhook unavailable.", 503);
  let event;
  try {
    event = await client.webhooks.constructEventAsync(
      await req.text(),
      req.headers.get("stripe-signature") || "",
      env.STRIPE_WEBHOOK_SECRET,
      300,
      Stripe.createSubtleCryptoProvider(),
    );
  } catch {
    fail("Invalid webhook signature.");
  }
  if (event.livemode !== (env.BOOKING_MODE === "live"))
    fail("Incorrect Stripe environment.");
  const obj = event.data.object;
  const id =
    obj.object === "checkout.session"
      ? obj.client_reference_id
      : obj.object === "payment_intent"
        ? obj.metadata?.request_id
        : null;
  if (id) {
    const row = await getRequest(env, id);
    if (row) {
      if (!row.session) fail("Try again shortly.", 503);
      await refresh(env, row, client);
    }
  }
  return json({ received: true });
}
function validate(v) {
  for (const k of [
    "name",
    "street",
    "email",
    "phone",
    "postal",
    "city",
    "slot",
    "attempt",
  ])
    if (typeof v?.[k] !== "string" || !v[k].trim() || v[k].length > 200)
      fail("Check all visit details.");
  if (
    !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
      v.attempt,
    ) ||
    !cities.includes(v.city) ||
    !/^\S+@\S+\.\S+$/.test(v.email) ||
    !/^1?\d{10}$/.test(v.phone.replace(/\D/g, "")) ||
    !/^T\d[A-Z] ?\d[A-Z]\d$/i.test(v.postal)
  )
    fail("Check your service area, postal code and contact details.");
}
async function checkout(env, v, client) {
  validate(v);
  const now = Date.now(),
    slot = visitOptions(now).find((s) => s.id === v.slot);
  if (!slot) fail("Choose another arrival time.", 409);
  let q;
  try {
    q = calculateBooking(v.counts, slot.urgent);
  } catch {
    fail("Check your room selection.");
  }
  if (q.total !== v.expected)
    fail("The price changed. Review your preferred time and total.", 409);
  // Sandbox sessions always use fictional contact data even if a client submits real fields.
  const contact =
    env.BOOKING_MODE === "test"
      ? {
          name: "Test Customer",
          street: "Example Street",
          postal: "T5J 0N3",
          phone: "7805550100",
          email: "customer@example.com",
        }
      : {
          name: v.name,
          street: v.street,
          postal: v.postal,
          phone: v.phone,
          email: v.email,
        };
  const details = JSON.stringify({ ...contact, counts: v.counts, price: q });
  const created = Math.floor(now / 1000);
  await env.DB.prepare(
    "INSERT OR IGNORE INTO requests(id,created,starts,city,amount,details) VALUES(?,?,?,?,?,?)",
  )
    .bind(v.attempt, created, v.slot, v.city, q.total, details)
    .run();
  const row = await getRequest(env, v.attempt);
  if (
    row.details !== details ||
    row.starts !== v.slot ||
    row.city !== v.city ||
    created - row.created > 1800
  )
    fail("Refresh the page and review your request.", 409);
  const returnUrl = env.PUBLIC_ORIGIN + "/book?booking=" + row.id;
  if (row.session) {
    const existing = await client.checkout.sessions.retrieve(row.session);
    if (existing.status === "expired")
      fail("Your checkout expired. Review your request again.", 409);
    return json({ url: existing.status === "open" ? existing.url : returnUrl });
  }
  const description =
    "House cleaning · " + local(v.slot) + " Edmonton time · " + v.city;
  const session = await client.checkout.sessions.create(
    {
      mode: "payment",
      integration_identifier: "fun_cleaning_zopqkarv",
      payment_intent_data: {
        capture_method: "manual",
        description,
        metadata: { request_id: row.id },
        ...(env.BOOKING_MODE === "live"
          ? { receipt_email: contact.email }
          : {}),
      },
      customer_email: contact.email,
      client_reference_id: row.id,
      success_url: returnUrl,
      cancel_url: env.PUBLIC_ORIGIN + "/book?resume=1",
      expires_at: row.created + 3600,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "cad",
            unit_amount: q.total,
            product_data: {
              name: description,
              description:
                "Authorization only. Charged after cleaner assignment. Includes CAD $" +
                (q.tax / 100).toFixed(2) +
                " GST.",
            },
          },
        },
      ],
    },
    { idempotencyKey: row.id },
  );
  if (session.livemode !== (env.BOOKING_MODE === "live") || !session.url)
    fail("Checkout unavailable.", 503);
  await env.DB.prepare("UPDATE requests SET session=? WHERE id=?")
    .bind(session.id, row.id)
    .run();
  return json({ url: session.url }, 201);
}
async function handle(req, env) {
  const u = new URL(req.url);
  if (u.pathname === "/" && env.BOOKING_MODE === "test")
    return Response.redirect(u.origin + "/book", 302);
  if (!u.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
  const ready = enabled(env);
  if (u.pathname === "/api/config") {
    const db = await env.DB.prepare(
      "SELECT 1 AS ok FROM dispatch LIMIT 1",
    ).first();
    return json({ enabled: ready, cities, mode: env.BOOKING_MODE });
  }
  if (u.pathname === "/api/times") return json({ slots: visitOptions() });
  if (!ready) fail("Checkout is unavailable.", 503);
  const client = stripeClient(env);
  if (u.pathname === "/api/stripe-events" && req.method === "POST")
    return webhook(req, env, client);
  if (u.pathname === "/api/checkout" && req.method === "POST") {
    if (req.headers.get("origin") !== env.PUBLIC_ORIGIN)
      fail("Open the booking page to continue.", 403);
    const raw = await req.text();
    if (raw.length > 4096) fail("Request too large.", 413);
    let v;
    try {
      v = JSON.parse(raw);
    } catch {
      fail("Invalid booking.");
    }
    return checkout(env, v, client);
  }
  if (u.pathname === "/api/status" && req.method === "GET") {
    const row = await getRequest(env, u.searchParams.get("booking") || "");
    if (!row) fail("Unknown request.", 404);
    const state = await refresh(env, row, client);
    const titles = {
      authorized: "Card authorized · awaiting a cleaner",
      paid: "Your visit is confirmed",
      cancelled: "Request closed",
      checkout: "Checking your card authorization",
    };
    const messages = {
      authorized:
        "We’ll confirm this visit once a cleaner is assigned. Keep this page for updates.",
      paid: "Your cleaner has been assigned.",
      cancelled: "This visit was not booked.",
      checkout: "This page will check again automatically.",
    };
    return json({
      state,
      title: titles[state],
      description:
        row.city +
        " · " +
        local(row.starts) +
        " Edmonton time. " +
        messages[state],
      test: env.BOOKING_MODE === "test",
    });
  }
  fail("Unknown operation.", 404);
}
export default {
  async fetch(req, env) {
    try {
      return await handle(req, env);
    } catch (e) {
      return json(
        {
          error: e.status
            ? e.message
            : "Booking service is temporarily unavailable.",
        },
        e.status || 503,
      );
    }
  },
  async scheduled(_, env) {
    if (!enabled(env)) return;
    const client = stripeClient(env);
    const { results } = await env.DB.prepare(
      "SELECT * FROM requests WHERE state IN ('checkout','authorized') AND session IS NOT NULL ORDER BY checked LIMIT 25",
    ).all();
    for (const row of results) {
      try {
        await refresh(env, row, client);
      } catch {
        await env.DB.prepare(
          "UPDATE requests SET checked=unixepoch() WHERE id=?",
        )
          .bind(row.id)
          .run();
      }
    }
  },
};
