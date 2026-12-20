"use strict";
const { roomRates, calculateBooking, visitOptions } = FunPricing;
const $ = (id) => document.getElementById(id);
const money = (cents) =>
  new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(
    cents / 100,
  );
const formatter = (options) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Edmonton",
    ...options,
  });
const dayLabel = formatter({ weekday: "long", month: "short", day: "numeric" });
const timeLabel = formatter({ hour: "numeric", minute: "2-digit" });
const counts = Object.fromEntries(
  roomRates.map(([key, , , included]) => [key, included]),
);
const fields = ["street", "postal", "customer", "email", "phone"];
const query = new URLSearchParams(location.search);
let step = 0,
  preview = false,
  sandbox = false,
  slots = [],
  slot,
  busy = false,
  previous,
  attempt;
function stage(n) {
  step = n;
  ["home", "visit", "pay"].forEach((id, i) => ($(id).hidden = i !== n));
  ["forward", "review", "checkout"].forEach(
    (id, i) => ($(id).hidden = i !== n),
  );
  document.querySelectorAll("nav li").forEach((li, i) => {
    if (i === n) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
  $("back").hidden = n === 0;
  $("error").textContent = "";
  const heading = document.querySelector("fieldset:not([hidden]) legend");
  heading.tabIndex = -1;
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function price() {
  const q = calculateBooking(counts, slot?.urgent || false);
  $("lines").replaceChildren();
  for (const item of q.rows) {
    const row = document.createElement("div"),
      term = document.createElement("dt"),
      value = document.createElement("dd");
    term.textContent = item.label;
    value.textContent = money(item.amount);
    row.append(term, value);
    $("lines").append(row);
  }
  $("taxNote").textContent = "Includes " + money(q.tax) + " GST.";
  $("total").textContent = money(q.total);
  $("checkout").textContent =
    (preview ? "Preview" : sandbox ? "Test Stripe" : "Authorize") +
    " · " +
    money(q.total);
  return q;
}
function controls() {
  const sync = [];
  for (const [key, label, rate, included, max] of roomRates) {
    const row = document.createElement("div");
    row.className = "row";
    const name = document.createElement("div"),
      hint = document.createElement("small");
    name.textContent = label;
    hint.textContent = included
      ? "1 included · " + money(rate) + " per extra"
      : money(rate) + " each";
    name.append(hint);
    const group = document.createElement("div");
    group.className = "step";
    const value = document.createElement("output");
    value.setAttribute("aria-label", label);
    const buttons = [-1, 1].map((delta) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = delta < 0 ? "−" : "+";
      b.setAttribute(
        "aria-label",
        (delta < 0 ? "Remove " : "Add ") + label.toLowerCase(),
      );
      b.onclick = () => {
        counts[key] += delta;
        sync.forEach((fn) => fn());
        price();
      };
      return b;
    });
    sync.push(() => {
      value.value = counts[key];
      const onlyRoom =
        roomRates.slice(0, 6).reduce((n, [k]) => n + counts[k], 0) === 1 &&
        roomRates.slice(0, 6).some(([k]) => k === key);
      buttons[0].disabled = counts[key] === 0 || onlyRoom;
      buttons[1].disabled = counts[key] === max;
    });
    group.append(buttons[0], value, buttons[1]);
    row.append(name, group);
    $(key === "oven" || key === "fridge" ? "extras" : "rooms").append(row);
  }
  sync.forEach((fn) => fn());
}
async function api(path, options) {
  const res = await fetch("/api/" + path, {
    signal: AbortSignal.timeout(20000),
    ...options,
  });
  const data = await res.json();
  if (!res.ok)
    throw Object.assign(Error(data.error || "Try again."), {
      status: res.status,
    });
  return data;
}
function renderTimes() {
  $("times").replaceChildren();
  const available = slots.filter(
    (s) => dayLabel.format(s.starts) === $("day").value,
  );
  slot = available.find((s) => s.id === slot?.id);
  for (const s of available) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = timeLabel.format(s.starts);
    b.setAttribute("aria-pressed", String(slot === s));
    const hint = document.createElement("small");
    hint.textContent = s.urgent ? "+$35 rush" : "Standard";
    b.append(hint);
    b.onclick = () => {
      slot = s;
      renderTimes();
      $("error").textContent = "";
      $("times")
        .querySelector("[aria-pressed=true]")
        .focus({ preventScroll: true });
    };
    $("times").append(b);
  }
  $("rush").textContent = slot?.urgent
    ? "Your total includes $35 for arrival in less than 24 hours."
    : "Arrivals in less than 24 hours cost an extra $35 per visit.";
  price();
}
function setDays() {
  slot = slots.find((s) => s.id === slot?.id);
  const days = [...new Set(slots.map((s) => dayLabel.format(s.starts)))];
  $("day").replaceChildren(...days.map((day) => new Option(day, day)));
  if (slot) $("day").value = dayLabel.format(slot.starts);
  renderTimes();
}
function result(title, text) {
  $("book").hidden = true;
  $("result").hidden = false;
  $("resultTitle").textContent = title;
  $("resultText").textContent = text;
  document.querySelector("nav").hidden = true;
  document.querySelector("aside").hidden = true;
  window.scrollTo(0, 0);
}
function booking() {
  return {
    counts,
    city: $("city").value,
    slot: slot.id,
    street: $("street").value.trim(),
    postal: $("postal").value.trim().toUpperCase(),
    name: $("customer").value.trim(),
    email: $("email").value.trim(),
    phone: $("phone").value.trim(),
    expected: price().total,
  };
}
function review() {
  if (!slot) {
    $("error").textContent = "Choose your preferred arrival time.";
    $("times").querySelector("button")?.focus();
    return;
  }
  for (const el of $("visit").querySelectorAll("select,input"))
    if (!el.reportValidity()) return;
  if (
    !/^[+\d(). -]+$/.test($("phone").value) ||
    !/^1?\d{10}$/.test($("phone").value.replace(/\D/g, ""))
  ) {
    $("error").textContent = "Enter a phone number with area code.";
    $("phone").focus();
    return;
  }
  const v = booking();
  if (!v.name || !v.street) {
    $("error").textContent = "Enter your name and street address.";
    return;
  }
  $("details").textContent = [
    dayLabel.format(slot.starts) +
      " · " +
      timeLabel.format(slot.starts) +
      " Edmonton time",
    v.street + ", " + v.city + " " + v.postal,
    v.name,
    v.email,
    v.phone,
    "",
    ...roomRates
      .filter(([k]) => counts[k])
      .map(([k, l]) => l + " × " + counts[k]),
  ].join("\n");
  $("payCopy").textContent = preview
    ? "You’re previewing this visit. No booking or payment will be made."
    : "Stripe reserves the total shown. We charge only after assigning a cleaner. If the visit cannot be staffed, we release the hold.";
  stage(2);
}
let poll;
async function status(id) {
  clearTimeout(poll);
  $("check").disabled = true;
  try {
    const s = await api("status?booking=" + encodeURIComponent(id));
    $("mode").textContent = s.test
      ? "Sandbox · test payment only"
      : "Booking status";
    result(s.title, s.description);
    $("check").hidden = ["paid", "cancelled"].includes(s.state);
    if (!$("check").hidden && document.visibilityState === "visible")
      poll = setTimeout(
        () => status(id),
        s.state === "checkout" ? 10000 : 60000,
      );
  } catch {
    result(
      "Check your request",
      "Status is temporarily unavailable. Check here before starting another request.",
    );
    $("check").hidden = false;
  } finally {
    $("check").disabled = false;
  }
}
async function start() {
  const id = query.get("booking");
  if (id) {
    $("check").onclick = () => status(id);
    return status(id);
  }
  preview =
    location.protocol === "file:" ||
    query.has("preview") ||
    location.pathname.includes("booking-preview");
  const config = preview
    ? { cities: ["Edmonton", "St. Albert"] }
    : await api("config");
  preview = preview || !config.enabled;
  sandbox = !preview && config.mode === "test";
  $("mode").textContent = preview
    ? "Preview only · no appointment or payment"
    : sandbox
      ? "Stripe sandbox · use test cards only"
      : "Standard house cleaning · GST included";
  if (sandbox) {
    const sample = [
      "Example Street",
      "T5J 0N3",
      "Test Customer",
      "customer@example.com",
      "7805550100",
    ];
    fields.forEach((id, i) => {
      $(id).value = sample[i];
      $(id).readOnly = true;
    });
  }
  if (query.has("resume")) {
    try {
      const saved = JSON.parse(sessionStorage.getItem("fc-visit"));
      if (saved) {
        calculateBooking(saved.counts);
        Object.assign(counts, saved.counts);
        slot = { id: saved.slot };
        attempt = saved.attempt;
        previous = saved.previous;
      }
    } catch {}
  }
  controls();
  price();
  config.cities.forEach((c) => $("city").add(new Option(c, c)));
  $("forward").onclick = async () => {
    $("forward").disabled = true;
    try {
      slots = preview ? visitOptions() : (await api("times")).slots;
      stage(1);
      setDays();
    } catch {
      $("error").textContent = "Could not load times. Please try again.";
    } finally {
      $("forward").disabled = false;
    }
  };
  $("day").onchange = renderTimes;
  $("review").onclick = review;
  $("back").onclick = () => stage(step - 1);
  $("book").onsubmit = async (e) => {
    e.preventDefault();
    if (step !== 2 || busy) return;
    if (preview) {
      result(
        "Preview complete",
        dayLabel.format(slot.starts) +
          " · " +
          timeLabel.format(slot.starts) +
          " in " +
          $("city").value +
          " · " +
          money(price().total) +
          " CAD. No appointment or charge was created.",
      );
      return;
    }
    busy = true;
    $("checkout").disabled = $("back").disabled = true;
    try {
      const data = booking();
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(data)),
      );
      const key = Array.from(new Uint8Array(digest)).join("-");
      if (previous !== key) {
        attempt = crypto.randomUUID();
        previous = key;
      }
      data.attempt = attempt;
      try {
        sessionStorage.setItem(
          "fc-visit",
          JSON.stringify({ counts, slot: slot.id, attempt, previous }),
        );
      } catch {}
      const r = await api("checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      location.assign(r.url);
    } catch (error) {
      if (error.status === 409) {
        slot = undefined;
        attempt = previous = undefined;
        stage(0);
        price();
      }
      $("error").textContent = error.status
        ? error.message
        : "Could not open checkout. Retry with the same details.";
      busy = false;
      $("checkout").disabled = $("back").disabled = false;
    }
  };
  window.addEventListener("pageshow", () => {
    busy = false;
    $("checkout").disabled = $("back").disabled = false;
  });
  stage(0);
}
start().catch(() => {
  result(
    "Booking is temporarily unavailable",
    "Return to Fun Cleaning for a quote.",
  );
  $("mode").textContent = "Booking availability";
});
