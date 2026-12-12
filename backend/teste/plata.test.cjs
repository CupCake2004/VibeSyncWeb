"use strict";

/* Plățile cu Stripe (backend/functions/src/plata.js): bilete, 8 rate, upgrade, brățara, contul, cu un Stripe fals
   care ține minte ce i s-a cerut. */
require("../functions/scripts/copy-shared.cjs");
const assert = require("node:assert/strict");
const test = require("node:test");
const { makeContext } = require("./firestore-fals.cjs");
const plata = require("../functions/src/plata");

const SITE = ["https://hackstage2026.web.app", "https://hackstage2026.firebaseapp.com"];
const ana = { uid: "u1", token: { email: "ana@test.ro" } };
const ion = { uid: "u2", token: { email: "ion@test.ro" } };
const buyer = { name: "Ana Pop", email: "Ana@Test.ro", phone: "0722 123 456", holder: "Ana Pop" };
const BACK = "https://hackstage2026.web.app/frontend/index.html?x=1#bilete";
const order = extra => ({ festival: "beach_please", tier: "vip", mode: "day", day: "d2", qty: 2, rate: false, buyer, back: BACK, ...extra });
const rejects = (promise, code) => assert.rejects(promise, error => error.code === code);

/* Stripe fals: sesiunile create stau în memorie; pay() le marchează plătite, ca după pagina Stripe. */
function fakeStripe(key = "sk_test_123") {
  const calls = [], sessions = {}, subscriptions = {}, refunds = [], refundedOn = {};
  const settings = { approval: false };
  let next = 0;
  const reply = (status, body) => ({ ok: status < 400, status, json: async () => body });
  const request = async (url, init) => {
    calls.push({ url, ...init });
    const route = new URL(url).pathname.replace("/v1/", "");
    const params = Object.fromEntries(new URLSearchParams(init.body || new URL(url).search));
    if (init.method === "POST" && route === "checkout/sessions") {
      const id = "cs_test_fake" + String(++next).padStart(6, "0");
      sessions[id] = { id, mode: params.mode, status: "open", payment_status: "unpaid", livemode: false, currency: "ron",
        customer_email: params.customer_email, client_reference_id: params.client_reference_id || null,
        amount_total: Number(params["line_items[0][price_data][unit_amount]"]) * Number(params["line_items[0][quantity]"]),
        metadata: Object.fromEntries(Object.entries(params).filter(([name]) => name.startsWith("metadata[")).map(([name, value]) => [name.slice(9, -1), value])),
        params };
      return reply(200, { id, url: "https://checkout.stripe.com/c/pay/" + id });
    }
    if (route.startsWith("checkout/sessions/")) {
      const session = sessions[decodeURIComponent(route.split("/").pop())];
      return session ? reply(200, session) : reply(404, { error: { type: "invalid_request_error", message: "No such checkout.session" } });
    }
    if (route.startsWith("subscriptions/")) {
      const sub = subscriptions[route.split("/").pop()];
      if (init.method === "POST") Object.assign(sub, { cancel_at: Number(params.cancel_at), proration: params.proration_behavior });
      return reply(200, sub);
    }
    if (route === "invoices") return reply(200, { data: Array.from({ length: subscriptions[params.subscription].paidInvoices }, () => ({ status: "paid" })) });
    if (route === "refunds") {
      if (settings.approval === "waiting") return reply(400, { error: { type: "invalid_request_error", message: "There is already an approval request waiting to be reviewed by an administrator for this action." } });
      if (settings.approval) return reply(403, { error: { type: "invalid_request_error", code: "approval_required", message: "This action requires human approval" } });
      refunds.push(params);
      refundedOn[params.payment_intent] = (refundedOn[params.payment_intent] || 0) + Number(params.amount);
      return reply(200, { id: "re_" + refunds.length, status: "succeeded" });
    }
    if (route.startsWith("payment_intents/")) {
      const id = route.split("/").pop();
      return reply(200, { id, latest_charge: { amount_refunded: refundedOn[id] || 0 } });
    }
    return reply(404, { error: { type: "invalid_request_error", message: "unknown " + route } });
  };
  const card = { brand: "visa", last4: "4242" };
  const pay = id => {
    const session = sessions[id];
    Object.assign(session, { status: "complete", payment_status: "paid", customer_details: { email: "ana@test.ro" } });
    if (session.mode === "subscription") {
      const sub = { id: "sub_" + id, status: "active", billing_cycle_anchor: Date.parse("2026-12-12T10:00:00Z") / 1000,
        current_period_end: Date.parse("2027-01-12T10:00:00Z") / 1000, default_payment_method: { card }, paidInvoices: 1 };
      subscriptions[sub.id] = sub;
      session.subscription = sub;
    } else session.payment_intent = { id: "pi_" + id, payment_method: { card } };
    return session;
  };
  return { stripe: plata.makeStripe(key, request), calls, sessions, subscriptions, refunds, refundedOn, settings, pay };
}

/* Cumpără și plătește: întoarce comanda confirmată. */
async function buy(t, s, who, data) {
  const { id } = await plata.createCheckout(t.ctx, s.stripe, who, data, SITE);
  s.pay(id);
  return plata.confirmCheckout(t.ctx, s.stripe, who, { sessionId: id });
}

test("the server prices tickets from the site's offers and ignores the price the browser sends", async () => {
  const t = makeContext(), s = fakeStripe();
  const result = await plata.createCheckout(t.ctx, s.stripe, ana, order({ price: 1, total: 1 }), SITE);
  assert.equal(result.total, 1498);                                       /* VIP, Day 2: 749 lei × 2 */
  assert.match(result.url, /^https:\/\/checkout\.stripe\.com\//);
  const params = s.sessions[result.id].params;
  assert.equal(params.mode, "payment");
  assert.equal(params["line_items[0][price_data][currency]"], "ron");
  assert.equal(params["line_items[0][price_data][unit_amount]"], "74900");
  assert.equal(params["line_items[0][quantity]"], "2");
  assert.equal(params.customer_email, "ana@test.ro");
  assert.equal(params.client_reference_id, "u1");
  assert.equal(params.success_url, "https://hackstage2026.web.app/frontend/index.html?plata=ok&session_id={CHECKOUT_SESSION_ID}");
  assert.equal(params.cancel_url, "https://hackstage2026.web.app/frontend/index.html?plata=anulat");
  assert.equal(params["metadata[holder]"], "Ana Pop");
  assert.equal(params["metadata[kind]"], "tickets");
  assert.equal(s.calls[0].headers.Authorization, "Bearer sk_test_123");
});

test("every payment needs an account, and bad orders or foreign return addresses are refused", async () => {
  const t = makeContext(), s = fakeStripe();
  await rejects(plata.createCheckout(t.ctx, s.stripe, null, order(), SITE), "unauthenticated");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order({ tier: "gold" }), SITE), "invalid-argument");   /* sold out */
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order({ day: "d9" }), SITE), "invalid-argument");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order({ qty: 7 }), SITE), "invalid-argument");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order({ buyer: { ...buyer, email: "ana" } }), SITE), "invalid-argument");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order({ back: "https://evil.example/frontend/index.html" }), SITE), "invalid-argument");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, { kind: "topup", amount: 5, back: BACK }, SITE), "invalid-argument");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, { kind: "gift", back: BACK }, SITE), "invalid-argument");
  assert.equal(s.calls.length, 0);
  const local = await plata.createCheckout(t.ctx, s.stripe, ana, order({ back: "http://localhost:5180/frontend/mobile.html" }), SITE);
  assert.match(s.sessions[local.id].params.success_url, /^http:\/\/localhost:5180\/frontend\/mobile\.html\?plata=ok/);
});

test("without a key, or with a live or publishable key, the server says Stripe is not set up and calls nobody", async () => {
  const t = makeContext();
  for (const key of ["", "sk_live_abc", "pk_test_abc"]) {
    const s = fakeStripe(key);
    await rejects(plata.createCheckout(t.ctx, s.stripe, ana, order(), SITE), "failed-precondition");
    assert.equal(s.calls.length, 0);
  }
  assert.equal(fakeStripe("rk_test_abc").stripe.ready(), undefined);
});

test("paid tickets become an order and ticket documents once, however often the page confirms", async () => {
  const t = makeContext(), s = fakeStripe();
  const { id } = await plata.createCheckout(t.ctx, s.stripe, ana, order(), SITE);
  await rejects(plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: id }), "failed-precondition");   /* încă neplătit */
  assert.equal(t.data(`orders/${id}`), undefined);
  s.pay(id);
  await rejects(plata.confirmCheckout(t.ctx, s.stripe, ion, { sessionId: id }), "permission-denied");     /* nu e plata lui */
  const first = await plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: id });
  assert.equal(first.kind, "tickets");
  assert.equal(first.tickets.length, 2);
  first.tickets.forEach(ticket => assert.match(ticket, /^VS-BP-2027-\d{6}$/));
  assert.deepEqual([first.total, first.paid, first.rate], [1498, 1498, 1]);
  assert.deepEqual(first.card, { brand: "Visa", last4: "4242" });
  assert.equal(first.uid, undefined);
  const ticket = t.data(`tickets/${first.tickets[0]}`);
  assert.deepEqual([ticket.uid, ticket.zone, ticket.tier, ticket.holder], ["u1", "vip", "vip", "Ana Pop"]);
  assert.equal(t.data(`tickets/${first.tickets[1]}`).holder, "");
  const calls = s.calls.length;
  const again = await plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: id });
  assert.deepEqual(again.tickets, first.tickets);
  assert.equal(s.calls.length, calls);
  await rejects(plata.confirmCheckout(t.ctx, s.stripe, ion, { sessionId: id }), "permission-denied");
});

test("8 installments are a monthly Stripe subscription that stops itself after the eighth payment", async () => {
  const t = makeContext(), s = fakeStripe();
  const { id } = await plata.createCheckout(t.ctx, s.stripe, ana, order({ tier: "general", mode: "pass", qty: 1, rate: true }), SITE);
  const params = s.sessions[id].params;
  assert.equal(params.mode, "subscription");
  assert.equal(params["line_items[0][price_data][unit_amount]"], "11300");                 /* 899 / 8, în sus */
  assert.equal(params["line_items[0][price_data][recurring][interval]"], "month");
  assert.equal(params["subscription_data[metadata][rate]"], "8");
  s.pay(id);
  const result = await plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: id });
  assert.deepEqual([result.rate, result.total, result.paid], [8, 899, 113]);
  const sub = s.subscriptions["sub_" + id];
  assert.equal(new Date(sub.cancel_at * 1000).toISOString(), "2027-07-13T10:00:00.000Z");  /* a 8-a plată e pe 12 iulie */
  assert.equal(sub.proration, "none");
  assert.equal(t.data(`orders/${id}`).limited, true);
  /* Contul arată ratele plătite, citite de la Stripe. */
  sub.paidInvoices = 3;
  const account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.equal(account.orders[0].ratesPaid, 3);
  assert.equal(account.orders[0].next, Date.parse("2027-01-12T10:00:00Z"));
});

test("an upgrade charges the zone difference, only on your own ticket, and moves the ticket to the new zone", async () => {
  const t = makeContext(), s = fakeStripe();
  const bought = await buy(t, s, ana, order({ tier: "general", mode: "pass", qty: 1 }));
  const ticketId = bought.tickets[0];
  await rejects(plata.createCheckout(t.ctx, s.stripe, ion, { kind: "upgrade", ticket: ticketId, to: "vip", back: BACK }, SITE), "permission-denied");
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, { kind: "upgrade", ticket: ticketId, to: "general", back: BACK }, SITE), "invalid-argument");
  const up = await plata.createCheckout(t.ctx, s.stripe, ana, { kind: "upgrade", ticket: ticketId, to: "vip", back: BACK }, SITE);
  assert.equal(up.due, 420);                                                               /* VIP 649 − general 229 */
  s.pay(up.id);
  const result = await plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: up.id });
  assert.deepEqual([result.kind, result.ticket, result.to, result.paid], ["upgrade", ticketId, "vip", 420]);
  const ticket = t.data(`tickets/${ticketId}`);
  assert.deepEqual([ticket.zone, ticket.tier, ticket.tierName], ["vip", "vip", "VIP"]);
  await rejects(plata.createCheckout(t.ctx, s.stripe, ana, { kind: "upgrade", ticket: ticketId, to: "gold", back: BACK }, SITE), "invalid-argument");
});

test("top-ups fill the bracelet and the refund sends the balance back to the card as Stripe refunds", async () => {
  const t = makeContext(), s = fakeStripe();
  await rejects(plata.refundWallet(t.ctx, s.stripe, ana), "failed-precondition");
  await buy(t, s, ana, { kind: "topup", amount: 50, back: BACK });
  t.setNow(Date.parse("2026-12-04T19:05:00Z"));
  await buy(t, s, ana, { kind: "topup", amount: 100, back: BACK });
  let account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.equal(account.wallet.balance, 150);
  assert.equal(account.wallet.history.length, 2);
  assert.match(account.wallet.history[0].what, /Visa •••• 4242/);
  const back = await plata.refundWallet(t.ctx, s.stripe, ana);
  assert.equal(back.refunded, 150);
  assert.deepEqual(s.refunds.map(item => item.amount).sort(), ["10000", "5000"]);
  account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.equal(account.wallet.balance, 0);
  assert.equal(account.wallet.history[0].amount, -150);
  await rejects(plata.refundWallet(t.ctx, s.stripe, ana), "failed-precondition");
});

test("myAccount shows only your own tickets and orders, and the holder name is set only on your ticket", async () => {
  const t = makeContext(), s = fakeStripe();
  const mine = await buy(t, s, ana, order({ qty: 2 }));
  await buy(t, s, ion, order({ qty: 1, buyer: { ...buyer, email: "ion@test.ro" } }));
  const account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.deepEqual(account.tickets.map(item => item.id).sort(), [...mine.tickets].sort());
  assert.equal(account.orders.length, 1);
  assert.equal(account.orders[0].card, "Visa •••• 4242");
  assert.equal(account.orders[0].test, true);
  await rejects(plata.setTicketHolder(t.ctx, ion, { ticket: mine.tickets[1], holder: "Ion" }), "permission-denied");
  await rejects(plata.setTicketHolder(t.ctx, ana, { ticket: mine.tickets[1], holder: "X" }), "invalid-argument");
  await plata.setTicketHolder(t.ctx, ana, { ticket: mine.tickets[1], holder: "Maria Pop" });
  assert.equal(t.data(`tickets/${mine.tickets[1]}`).holder, "Maria Pop");
});

test("confirmCheckout refuses an id that is not a Checkout session and one Stripe does not know", async () => {
  const t = makeContext(), s = fakeStripe();
  await rejects(plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: "orders/../users" }), "invalid-argument");
  await rejects(plata.confirmCheckout(t.ctx, s.stripe, ana, { sessionId: "cs_test_doesnotexist1" }), "invalid-argument");
});

test("a refund that waits for approval in Stripe is not taken twice and lowers the balance only once Stripe returns the money", async () => {
  const t = makeContext(), s = fakeStripe();
  const topup = await buy(t, s, ana, { kind: "topup", amount: 100, back: BACK });
  s.settings.approval = true;
  const asked = await plata.refundWallet(t.ctx, s.stripe, ana);
  assert.deepEqual([asked.refunded, asked.pending, asked.wallet.balance], [0, 100, 100]);
  await rejects(plata.refundWallet(t.ctx, s.stripe, ana), "failed-precondition");           /* nu a doua oară */
  let account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.deepEqual([account.wallet.balance, account.wallet.pending], [100, 100]);
  /* Cineva aprobă rambursarea în Stripe Dashboard: Stripe întoarce banii, iar contul se pune la zi. */
  s.refundedOn["pi_" + topup.session] = 10000;
  account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.deepEqual([account.wallet.balance, account.wallet.pending], [0, 0]);
  assert.equal(account.wallet.history[0].amount, -100);
  assert.match(account.wallet.history[0].what, /aprobată în Stripe/);
  account = await plata.myAccount(t.ctx, s.stripe, ana);
  assert.equal(account.wallet.history.length, 2);                                         /* aplicată o singură dată */
});

test("an approval request already waiting in Stripe (asked before the site knew) also counts as pending", async () => {
  const t = makeContext(), s = fakeStripe();
  await buy(t, s, ana, { kind: "topup", amount: 50, back: BACK });
  s.settings.approval = "waiting";
  const asked = await plata.refundWallet(t.ctx, s.stripe, ana);
  assert.deepEqual([asked.refunded, asked.pending], [0, 50]);
  assert.equal((await plata.myAccount(t.ctx, s.stripe, ana)).wallet.pending, 50);
});
