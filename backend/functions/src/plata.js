"use strict";

/* Plățile VibeSync cu Stripe, în sandbox (modul test al Stripe). Nimic nu e simulat: fiecare plată se face pe pagina
   Stripe, iar serverul dă biletele, upgrade-ul sau banii pe brățară abia după ce Stripe confirmă plata.
     createCheckout   face sesiunea Stripe Checkout pentru una din plăți și întoarce adresa paginii Stripe:
                        tickets  bilete din pagina Bilete (prețul recalculat din ofertele site-ului, shared/oferte.js);
                                 cu „8 rate” e un abonament Stripe lunar care se oprește singur după 8 plăți;
                        upgrade  un bilet al tău trece în zona următoare; plătești diferența dintre zone (festival.js);
                        topup    încărcarea brățării cashless.
     confirmCheckout  după plată, Stripe trimite omul înapoi cu ?plata=ok&session_id=…; serverul întreabă Stripe dacă e
                      plătit și abia atunci face comanda, o singură dată (orders/<sesiune>), oricâte ori s-ar chema.
     myAccount        biletele (tickets/<cod>), comenzile cu ratele plătite (citite de la Stripe) și brățara (wallets/<uid>).
     refundWallet     soldul brățării se întoarce pe card, ca rambursări Stripe ale încărcărilor.
     setTicketHolder  numele de pe un bilet al tău.
   Toate cer cont. Cheia Stripe (STRIPE_SECRET_KEY) e un secret Firebase; în sandbox serverul primește doar chei de test
   (sk_test_… / rk_test_…). Cardul nu trece prin VibeSync, doar prin pagina Stripe. Stripe se cheamă direct prin API-ul
   lui HTTP (fetch), fără bibliotecă; testele dau un fetch fals. Colecțiile orders, tickets și wallets le scrie doar
   serverul (firestore.rules nu le deschide aplicației). */
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const crypto = require("node:crypto");
const { Fail, clean, caller, toMs } = require("./comun");

const FESTIVALS = { beach_please: "Beach, Please!", nibiru: "NIBIRU" };
const SHARED = path.join(__dirname, "..", "shared");
const BRANDS = { visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", jcb: "JCB",
  diners: "Diners Club", unionpay: "UnionPay" };
const LOCAL = /^http:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const RATES = 8;
/* Zonele hărții (general → Golden Circle → VIP) și categoriile din magazin care intră în fiecare. Campingul nu e o zonă. */
const ZONE_RANK = { general: 0, gold: 1, vip: 2 };
const ZONE_OF = { general: "general", gaplus: "general", fast: "general", gold: "gold", front: "gold", vip: "vip", ultra: "vip" };
const TIER_OF_ZONE = { beach_please: { general: "general", gold: "gold", vip: "vip" }, nibiru: { general: "general", gold: "front", vip: "vip" } };
const TICKET_ID = /^VS-[A-Z]{2}-2027-\d{6}$/;

/* Festivalul exact cum îl vede site-ul: festival.js, saptamana.js și oferte.js, rulate într-un context separat
   în care localStorage spune ce festival e ales. */
const festivalCache = {};
function festivalFor(festival) {
  if (!FESTIVALS[festival]) throw new Fail("invalid-argument", "Festivalul nu există.");
  if (festivalCache[festival]) return festivalCache[festival];
  const context = vm.createContext({ localStorage: { getItem: key => key === "vibesync-festival" ? festival : null } });
  for (const name of ["festival.js", "saptamana.js", "oferte.js"])
    vm.runInContext(fs.readFileSync(path.join(SHARED, name), "utf8"), context, { filename: name });
  return (festivalCache[festival] = { offers: vm.runInContext("ticketOffers", context), model: vm.runInContext("festivalModel", context) });
}

/* Biletele din pagina Bilete: ce se cumpără și cât costă, numai din oferte. La 8 rate, o rată e a opta parte, rotunjită în sus. */
function quote(data = {}) {
  const festival = String(data.festival || "");
  const { offers } = festivalFor(festival);
  const tier = offers.tiers.find(item => item.id === data.tier);
  if (!tier) throw new Fail("invalid-argument", "Categoria de bilet nu există.");
  if (tier.soldOut) throw new Fail("invalid-argument", tier.name + " e sold out.");
  const mode = tier.passOnly || data.mode !== "day" ? "pass" : "day";
  const day = mode === "day" ? offers.days.find(item => item.id === data.day) : null;
  if (mode === "day" && !day) throw new Fail("invalid-argument", "Alege ziua biletului.");
  const qty = Number(data.qty);
  if (!Number.isInteger(qty) || qty < 1 || qty > 6) throw new Fail("invalid-argument", "Poți lua între 1 și 6 bilete o dată.");
  const rate = data.rate === true && mode === "pass";
  const price = offers.price(tier, mode, day?.id);
  const total = price * qty;
  return {
    festival, festivalName: FESTIVALS[festival], code: offers.code, tier: tier.id, tierName: tier.name, mode, day: day?.id || "",
    qty, rate, price, total, due: rate ? Math.ceil(total / RATES) : total,
    kind: tier.passOnly ? tier.unit : mode === "day" ? offers.day.label : offers.pass.label,
    when: tier.passOnly ? offers.pass.when.replace(/ · .*/, "") + " · " + tier.unit : offers.when(mode, day?.id),
  };
}

/* Upgrade-ul unui bilet al tău în zona `to`: diferența dintre prețurile zonelor, ca pe hartă. */
async function quoteUpgrade(ctx, who, data = {}) {
  const id = String(data.ticket || "");
  if (!TICKET_ID.test(id)) throw new Fail("invalid-argument", "Alege biletul pentru upgrade.");
  const snap = await ctx.db.doc(`tickets/${id}`).get();
  if (!snap.exists || snap.data().uid !== who.uid) throw new Fail("permission-denied", "Biletul nu e al tău.");
  const ticket = snap.data();
  const to = String(data.to || "");
  if (!ticket.zone) throw new Fail("invalid-argument", "Biletul acesta nu are zonă de acces.");
  if (!(to in ZONE_RANK) || ZONE_RANK[to] <= ZONE_RANK[ticket.zone]) throw new Fail("invalid-argument", "Biletul are deja acces în zona asta.");
  const { model } = festivalFor(ticket.festival);
  const from = model.tickets[ticket.zone], next = model.tickets[to];
  return { ticket: id, festival: ticket.festival, from: ticket.zone, to, due: next.price - from.price,
    name: `Upgrade ${from.name} → ${next.name}`, description: `${FESTIVALS[ticket.festival]} · biletul ${id}` };
}

function quoteTopup(data = {}) {
  const amount = Number(data.amount);
  if (!Number.isInteger(amount) || amount < 20 || amount > 1000) throw new Fail("invalid-argument", "Poți încărca între 20 și 1000 de lei.");
  return { amount, due: amount };
}

function buyerOf(input = {}) {
  const buyer = { name: clean(input.name, 80), email: clean(input.email, 120).toLowerCase(), phone: clean(input.phone, 30),
    holder: clean(input.holder, 80) };
  if (buyer.name.length < 3) throw new Fail("invalid-argument", "Scrie numele și prenumele.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(buyer.email)) throw new Fail("invalid-argument", "Emailul nu pare corect.");
  if (buyer.phone.replace(/\D/g, "").length < 9) throw new Fail("invalid-argument", "Telefonul trebuie să aibă cel puțin 9 cifre.");
  if (buyer.holder.length < 3) throw new Fail("invalid-argument", "Scrie numele de pe bilet.");
  return buyer;
}

/* Stripe întoarce omul doar pe site-ul VibeSync (adresele din SITE_URL) sau pe calculatorul de test (localhost). */
function returnBase(back, origins) {
  let url;
  try { url = new URL(String(back || "")); } catch { throw new Fail("invalid-argument", "Adresa de întoarcere nu e bună."); }
  if (!origins.includes(url.origin) && !LOCAL.test(url.origin))
    throw new Fail("invalid-argument", "Adresa de întoarcere nu e a site-ului VibeSync.");
  return url.origin + url.pathname;
}

/* Legătura cu API-ul Stripe. Fără cheie sau cu o cheie live: failed-precondition, fără niciun apel. */
function makeStripe(key, request = fetch) {
  key = String(key || "").trim();
  function ready() {
    if (!key) throw new Fail("failed-precondition", "Plata cu Stripe nu e configurată încă (lipsește STRIPE_SECRET_KEY).");
    if (!/^(sk|rk)_test_/.test(key)) throw new Fail("failed-precondition", "Suntem în sandbox: serverul primește doar o cheie Stripe de test (sk_test_…).");
  }
  async function send(method, route, params) {
    ready();
    const query = new URLSearchParams(params || {}).toString();
    const response = await request("https://api.stripe.com/v1/" + route + (method === "GET" && query ? "?" + query : ""), {
      method,
      headers: { Authorization: "Bearer " + key, ...(method === "POST" ? { "Content-Type": "application/x-www-form-urlencoded" } : {}) },
      body: method === "POST" ? query : undefined,
    });
    const body = await response.json().catch(() => ({}));
    if (response.ok) return body;
    console.error("Stripe", response.status, body.error?.type || "", body.error?.code || "", body.error?.message || "");
    if (response.status === 404) throw new Fail("invalid-argument", "Plata nu există la Stripe.");
    /* Contul Stripe poate cere ca anumite acțiuni (de exemplu rambursările) să fie aprobate de un om în Stripe Dashboard. */
    if (body.error?.code === "approval_required" || /approval request (has been created|waiting)/i.test(body.error?.message || ""))
      throw Object.assign(new Fail("failed-precondition", "Stripe cere aprobarea ta în Dashboard pentru această acțiune."), { approval: true });
    if (body.error?.type === "card_error" || body.error?.type === "invalid_request_error")
      throw new Fail("failed-precondition", "Stripe a refuzat: " + (body.error.message || "fără motiv"));
    throw new Error("Stripe " + response.status + ": " + (body.error?.message || "fără mesaj"));
  }
  return { ready, post: (route, params) => send("POST", route, params), get: (route, params) => send("GET", route, params) };
}

async function createCheckout(ctx, stripe, auth, data = {}, origins = []) {
  stripe.ready();
  const who = caller(auth);
  const base = returnBase(data.back, origins);
  const kind = data.kind || "tickets";
  const params = {
    mode: "payment",
    locale: "ro",
    client_reference_id: who.uid,
    success_url: base + "?plata=ok&session_id={CHECKOUT_SESSION_ID}",
    cancel_url: base + "?plata=anulat",
    expires_at: String(Math.floor(ctx.now() / 1000) + 30 * 60),          /* pagina de plată ține 30 de minute */
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "ron",
  };
  const meta = { kind, uid: who.uid };
  const item = (name, description, amount, quantity = 1) => Object.assign(params, {
    "line_items[0][quantity]": String(quantity),
    "line_items[0][price_data][unit_amount]": String(amount * 100),
    "line_items[0][price_data][product_data][name]": name,
    "line_items[0][price_data][product_data][description]": description,
  });
  let email = who.email, due, total;

  if (kind === "tickets") {
    const q = quote(data);
    const buyer = buyerOf(data.buyer);
    email = buyer.email;
    Object.assign(meta, { festival: q.festival, tier: q.tier, mode: q.mode, day: q.day, qty: q.qty, rate: q.rate ? RATES : 1, holder: buyer.holder });
    if (q.rate) {
      /* 8 rate: abonament lunar; prima rată acum, restul în fiecare lună, apoi se oprește (vezi limitInstallments). */
      item(`${q.tierName} × ${q.qty} · ${RATES} rate lunare`, `${q.festivalName} · ${q.kind} · ${q.when}`, q.due);
      params.mode = "subscription";
      params["line_items[0][price_data][recurring][interval]"] = "month";
      params["subscription_data[description]"] = `VibeSync · ${q.festivalName} · ${q.tierName} × ${q.qty} · ${RATES} rate`;
    } else {
      item(q.tierName, `${q.festivalName} · ${q.kind} · ${q.when}`, q.price, q.qty);
      params["payment_intent_data[description]"] = `VibeSync · ${q.festivalName} · ${q.tierName} × ${q.qty}`;
    }
    due = q.due; total = q.total;
  } else if (kind === "upgrade") {
    const q = await quoteUpgrade(ctx, who, data);
    Object.assign(meta, { ticket: q.ticket, from: q.from, to: q.to });
    item(q.name, q.description, q.due);
    params["payment_intent_data[description]"] = `VibeSync · ${q.name} · ${q.ticket}`;
    due = total = q.due;
  } else if (kind === "topup") {
    const q = quoteTopup(data);
    meta.amount = q.amount;
    item(`Încărcare brățară cashless · ${q.amount} lei`, "Soldul se folosește la barurile și standurile festivalului", q.amount);
    params["payment_intent_data[description]"] = `VibeSync · încărcare brățară ${q.amount} lei`;
    due = total = q.amount;
  } else {
    throw new Fail("invalid-argument", "Plata nu e cunoscută.");
  }
  if (email) params.customer_email = email;
  for (const [name, value] of Object.entries(meta)) {
    params[`metadata[${name}]`] = String(value);
    if (params.mode === "subscription") params[`subscription_data[metadata][${name}]`] = String(value);
  }
  const session = await stripe.post("checkout/sessions", params);
  return { url: session.url, id: session.id, kind, due, total };
}

/* Abonamentul de rate se oprește singur după a 8-a plată: cancel_at la o zi după a 8-a facturare, fără prorată. */
const addMonths = (seconds, months) => {
  const date = new Date(seconds * 1000);
  date.setUTCMonth(date.getUTCMonth() + months);
  return Math.floor(date.getTime() / 1000);
};
async function limitInstallments(stripe, subscription) {
  const anchor = subscription.billing_cycle_anchor || subscription.start_date || subscription.created;
  return stripe.post("subscriptions/" + subscription.id, {
    cancel_at: String(addMonths(anchor, RATES - 1) + 24 * 3600), proration_behavior: "none" });
}

const cardOf = session => {
  const card = session.payment_intent?.payment_method?.card || session.subscription?.default_payment_method?.card;
  return card ? { brand: BRANDS[card.brand] || clean(card.brand, 30) || "Card", last4: clean(card.last4, 4) } : { brand: "Card", last4: "" };
};
const idOf = value => typeof value === "string" ? value : value?.id || "";
const cardText = card => card.brand + (card.last4 ? " •••• " + card.last4 : "");

/* Ce vede aplicația dintr-o comandă (fără uid și id-urile interne Stripe). */
const publicOrder = order => {
  const { kind, number, session, livemode, what, total, paid, rate, card, festival, festivalName, tier, tierName, mode, day,
    qty, when, holder, email, tickets, ticket, from, to, amount } = order;
  return Object.fromEntries(Object.entries({ kind, number, session, livemode, what, total, paid, rate, card, festival, festivalName,
    tier, tierName, mode, day, qty, when, holder, email, tickets, ticket, from, to, amount }).filter(([, value]) => value !== undefined));
};

/* Comanda unei sesiuni plătite: o singură dată (tranzacție pe orders/<sesiune>), cu ce aduce plata. */
async function fulfill(ctx, stripe, session) {
  if (session.status !== "complete" || session.payment_status !== "paid")
    throw new Fail("failed-precondition", "Stripe nu a confirmat plata. Dacă ai plătit, mai încearcă o dată peste câteva secunde.");
  const meta = session.metadata || {};
  const kind = meta.kind || "tickets";
  const uid = meta.uid || session.client_reference_id || "";
  const paid = session.amount_total / 100;
  const card = cardOf(session);
  const ref = ctx.db.doc(`orders/${session.id}`);
  const base = { kind, number: "#" + crypto.randomInt(100000, 1000000), session: session.id, uid, livemode: !!session.livemode,
    paymentIntent: idOf(session.payment_intent), subscription: idOf(session.subscription), paid, currency: session.currency,
    card, email: session.customer_details?.email || session.customer_email || "", createdAt: ctx.fv.serverTimestamp() };

  const { order, fresh } = await ctx.db.runTransaction(async tx => {
    const saved = await tx.get(ref);
    if (saved.exists) return { order: saved.data(), fresh: false };
    let order;
    if (kind === "tickets") {
      const q = quote({ festival: meta.festival, tier: meta.tier, mode: meta.mode, day: meta.day, qty: Number(meta.qty), rate: meta.rate === String(RATES) });
      if (paid !== q.due || session.currency !== "ron") console.warn("Stripe: suma plătită nu e cea din oferte acum", session.id, paid, q.due);
      const holder = clean(meta.holder, 80);
      const ids = Array.from({ length: q.qty }, () => `VS-${q.code}-2027-${crypto.randomInt(100000, 1000000)}`);
      order = { ...base, festival: q.festival, festivalName: q.festivalName, tier: q.tier, tierName: q.tierName, kind: "tickets",
        mode: q.mode, day: q.day, qty: q.qty, when: q.when, rate: q.rate ? RATES : 1, total: q.total, holder, tickets: ids,
        what: `${q.tierName} · ${q.festivalName} · ${q.kind} × ${q.qty}`, limited: !q.rate };
      tx.set(ctx.db.doc(`passes/${uid}`), { festivals: [q.festival], tickets: ids.length, at: ctx.ts(ctx.now()) }, { merge: true });
      ids.forEach((id, index) => tx.create(ctx.db.doc(`tickets/${id}`), { uid, order: base.number, session: session.id,
        festival: q.festival, festivalName: q.festivalName, tier: q.tier, tierName: q.tierName, zone: ZONE_OF[q.tier] || "",
        kind: q.kind, mode: q.mode, day: q.day, when: q.when, holder: index === 0 ? holder : "", createdAt: ctx.fv.serverTimestamp() }));
    } else if (kind === "upgrade") {
      const ticketRef = ctx.db.doc(`tickets/${meta.ticket}`);
      const ticket = (await tx.get(ticketRef)).data();
      const { model, offers } = festivalFor(ticket?.festival || "beach_please");
      order = { ...base, ticket: meta.ticket, from: meta.from, to: meta.to, total: paid,
        what: `Upgrade ${model.tickets[meta.from]?.name || meta.from} → ${model.tickets[meta.to]?.name || meta.to} · ${meta.ticket}` };
      if (ticket && ticket.uid === uid && ZONE_RANK[meta.to] > ZONE_RANK[ticket.zone]) {
        const tier = TIER_OF_ZONE[ticket.festival][meta.to];
        tx.update(ticketRef, { zone: meta.to, tier, tierName: offers.tiers.find(item => item.id === tier)?.name || tier,
          upgradedAt: ctx.fv.serverTimestamp() });
      } else console.warn("Stripe: upgrade plătit pentru un bilet care nu mai e de upgradat", session.id, meta.ticket);
    } else if (kind === "topup") {
      const walletRef = ctx.db.doc(`wallets/${uid}`);
      const wallet = (await tx.get(walletRef)).data() || { balance: 0, history: [] };
      order = { ...base, amount: paid, total: paid, what: `Încărcare brățară · ${paid} lei` };
      tx.set(walletRef, { balance: (wallet.balance || 0) + paid,
        history: [{ at: ctx.now(), what: "Încărcare online · " + cardText(card), amount: paid }, ...(wallet.history || [])].slice(0, 30) });
    } else {
      throw new Fail("invalid-argument", "Plata nu e cunoscută.");
    }
    tx.create(ref, order);
    return { order, fresh: true };
  });

  if (fresh && order.rate === RATES && session.subscription?.id) {
    try { await limitInstallments(stripe, session.subscription); await ref.update({ limited: true }); order.limited = true; }
    catch (error) { console.error("Stripe: abonamentul de rate nu s-a putut limita la 8 plăți (se reîncearcă la myAccount)", error.message); }
  }
  return publicOrder(order);
}

async function confirmCheckout(ctx, stripe, auth, data = {}) {
  const who = caller(auth);
  const id = String(data.sessionId || "");
  if (!/^cs_(test|live)_[A-Za-z0-9]{8,240}$/.test(id)) throw new Fail("invalid-argument", "Plata nu e bună.");
  const saved = await ctx.db.doc(`orders/${id}`).get();
  if (saved.exists) {
    if (saved.data().uid !== who.uid) throw new Fail("permission-denied", "Plata nu e a ta.");
    return publicOrder(saved.data());
  }
  const session = await stripe.get("checkout/sessions/" + id, { "expand[0]": "payment_intent.payment_method", "expand[1]": "subscription.default_payment_method" });
  if ((session.metadata?.uid || session.client_reference_id) !== who.uid) throw new Fail("permission-denied", "Plata nu e a ta.");
  return fulfill(ctx, stripe, session);
}

/* Ratele unei comenzi, de la Stripe: câte s-au plătit și când vine următoarea. */
async function installments(ctx, stripe, order, ref) {
  const [subscription, invoices] = await Promise.all([
    stripe.get("subscriptions/" + order.subscription),
    stripe.get("invoices", { subscription: order.subscription, status: "paid", limit: "20" }),
  ]);
  if (!order.limited && !subscription.cancel_at && subscription.status !== "canceled") {
    await limitInstallments(stripe, subscription);
    await ref.update({ limited: true });
  }
  const paidCount = Math.min(RATES, invoices.data?.length || 1);
  const end = subscription.current_period_end || subscription.items?.data?.[0]?.current_period_end;
  return { paidCount, next: subscription.status === "active" && paidCount < RATES && end ? end * 1000 : null, status: subscription.status };
}

/* passes/<uid>: există doar cât contul are cel puțin un bilet (îl citesc regulile feed-ului Amintiri). */
async function syncPass(ctx, uid, tickets) {
  const ref = ctx.db.doc(`passes/${uid}`);
  if (!tickets.length) return ref.delete();
  return ref.set({ festivals: [...new Set(tickets.map(ticket => ticket.festival).filter(Boolean))], tickets: tickets.length, at: ctx.ts(ctx.now()) });
}

async function myAccount(ctx, stripe, auth) {
  const who = caller(auth);
  let pending = 0;
  try { pending = await syncRefunds(ctx, stripe, who.uid); }
  catch (error) { console.error("Stripe: rambursările nu s-au putut verifica", error.message); }
  const [orderSnap, ticketSnap, walletSnap] = await Promise.all([
    ctx.db.collection("orders").where("uid", "==", who.uid).get(),
    ctx.db.collection("tickets").where("uid", "==", who.uid).get(),
    ctx.db.doc(`wallets/${who.uid}`).get(),
  ]);
  const orders = await Promise.all(orderSnap.docs.map(async doc => {
    const order = doc.data();
    const out = { ...publicOrder(order), at: toMs(order.createdAt), card: cardText(order.card || { brand: "Card" }), test: !order.livemode,
      ratesPaid: 1, next: null, refunded: order.refunded || 0 };
    if (order.rate === RATES && order.subscription) {
      try { const status = await installments(ctx, stripe, order, doc.ref || ctx.db.doc(`orders/${doc.id}`)); out.ratesPaid = status.paidCount; out.next = status.next; }
      catch (error) { console.error("Stripe: ratele nu s-au putut citi", order.session, error.message); }
    }
    return out;
  }));
  const tickets = ticketSnap.docs.map(doc => {
    const ticket = doc.data();
    return { id: doc.id, festival: ticket.festival, festivalName: ticket.festivalName, tier: ticket.tier, tierName: ticket.tierName,
      zone: ticket.zone, kind: ticket.kind, when: ticket.when, mode: ticket.mode || "pass", day: ticket.day || "", holder: ticket.holder || "", order: ticket.order, bought: toMs(ticket.createdAt) };
  });
  const wallet = walletSnap.exists ? walletSnap.data() : { balance: 0, history: [] };
  /* Permisul pentru feed-ul Amintiri (firestore.rules → passes, memories): cine are bilet îl primește, cine nu mai are îl pierde. */
  await syncPass(ctx, who.uid, tickets).catch(error => console.error("Permisul pentru feed nu s-a putut scrie", error.message));
  return {
    tickets: tickets.sort((a, b) => a.bought - b.bought),
    orders: orders.sort((a, b) => b.at - a.at),
    wallet: { balance: wallet.balance || 0, history: wallet.history || [], pending },
  };
}

/* Rambursările brățării. O rambursare poate trece imediat sau, dacă contul Stripe cere aprobare, poate aștepta ca cineva
   s-o aprobe în Stripe Dashboard; atunci încărcarea primește refundPending și soldul scade abia când Stripe chiar
   întoarce banii (syncRefunds, la fiecare myAccount). Cât așteaptă una, nu se poate cere alta. */
const PENDING_DAYS = 7;
async function applyRefund(ctx, uid, amount, what) {
  const walletRef = ctx.db.doc(`wallets/${uid}`);
  return ctx.db.runTransaction(async tx => {
    const current = (await tx.get(walletRef)).data() || { balance: 0, history: [] };
    const next = { balance: Math.max(0, (current.balance || 0) - amount),
      history: [{ at: ctx.now(), what, amount: -amount }, ...(current.history || [])].slice(0, 30) };
    tx.set(walletRef, next);
    return next;
  });
}

async function topupsOf(ctx, uid) {
  return (await ctx.db.collection("orders").where("uid", "==", uid).get()).docs
    .map(doc => ({ ref: doc.ref || ctx.db.doc(`orders/${doc.id}`), order: doc.data() }))
    .filter(item => item.order.kind === "topup" && item.order.paymentIntent)
    .sort((a, b) => toMs(b.order.createdAt) - toMs(a.order.createdAt));
}

/* Rambursările care așteptau aprobarea: câți bani a întors Stripe de fapt pe fiecare încărcare. */
async function syncRefunds(ctx, stripe, uid) {
  let pending = 0;
  for (const { ref, order } of await topupsOf(ctx, uid)) {
    if (!order.refundPending) continue;
    let back = order.refunded || 0;
    try {
      const intent = await stripe.get("payment_intents/" + order.paymentIntent, { "expand[0]": "latest_charge" });
      back = (intent.latest_charge?.amount_refunded || 0) / 100;
    } catch (error) { console.error("Stripe: rambursarea nu s-a putut verifica", order.session, error.message); }
    const delta = back - (order.refunded || 0);
    if (delta > 0) {
      await ref.update({ refunded: back, refundPending: ctx.fv.delete() });
      await applyRefund(ctx, uid, delta, "Rambursare pe card (aprobată în Stripe)");
    } else if (ctx.now() - order.refundPending.at > PENDING_DAYS * 24 * 3600 * 1000) {
      await ref.update({ refundPending: ctx.fv.delete() });            /* respinsă sau uitată: se poate cere din nou */
    } else pending += order.refundPending.amount;
  }
  return pending;
}

/* Soldul brățării înapoi pe card: rambursări Stripe din încărcări, de la cea mai nouă, până la tot soldul. */
async function refundWallet(ctx, stripe, auth) {
  const who = caller(auth);
  stripe.ready();
  if (await syncRefunds(ctx, stripe, who.uid))
    throw new Fail("failed-precondition", "Ai deja o rambursare care așteaptă aprobarea în Stripe Dashboard.");
  const balance = (await ctx.db.doc(`wallets/${who.uid}`).get()).data()?.balance || 0;
  if (balance <= 0) throw new Fail("failed-precondition", "Nu ai sold de rambursat.");
  let left = balance, refunded = 0, pending = 0;
  for (const { ref, order } of await topupsOf(ctx, who.uid)) {
    const take = Math.min(left, order.amount - (order.refunded || 0));
    if (take <= 0) continue;
    try {
      await stripe.post("refunds", { payment_intent: order.paymentIntent, amount: String(Math.round(take * 100)) });
      await ref.update({ refunded: (order.refunded || 0) + take });
      refunded += take;
    } catch (error) {
      if (!error.approval) throw error;
      await ref.update({ refundPending: { amount: take, at: ctx.now() } });
      pending += take;
    }
    left -= take;
    if (left <= 0) break;
  }
  if (!refunded && !pending) throw new Fail("failed-precondition", "Nu am găsit încărcări de rambursat.");
  const wallet = refunded ? await applyRefund(ctx, who.uid, refunded, "Rambursare pe card")
    : (await ctx.db.doc(`wallets/${who.uid}`).get()).data();
  return { refunded, pending, wallet: { ...wallet, pending } };
}

async function setTicketHolder(ctx, auth, data = {}) {
  const who = caller(auth);
  const id = String(data.ticket || "");
  const holder = clean(data.holder, 80);
  if (!TICKET_ID.test(id)) throw new Fail("invalid-argument", "Biletul nu e bun.");
  if (holder.length < 3) throw new Fail("invalid-argument", "Scrie numele de pe bilet.");
  const ref = ctx.db.doc(`tickets/${id}`);
  const snap = await ref.get();
  if (!snap.exists || snap.data().uid !== who.uid) throw new Fail("permission-denied", "Biletul nu e al tău.");
  await ref.update({ holder });
  return { ticket: id, holder };
}

module.exports = { makeStripe, quote, createCheckout, confirmCheckout, fulfill, myAccount, refundWallet, setTicketHolder,
  RATES, ZONE_OF };
