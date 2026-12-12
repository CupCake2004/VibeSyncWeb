"use strict";

/* Panoul de cumpărare: glisează din dreapta peste pagina Bilete, în 4 pași.
     1. Biletul      categoria, ziua, câte bilete, plata integral sau în 8 rate, totalul;
     2. Datele tale  numele, emailul, telefonul, numele de pe bilet, acordul cu termenii;
     3. Plata        serverul (createCheckout, backend/functions/src/plata.js) recalculează prețul și face sesiunea
                     Stripe Checkout; omul pleacă pe pagina Stripe, unde completează cardul și confirmă cu banca (3-D Secure);
     4. Gata         Stripe îl întoarce aici cu ?plata=ok&session_id=…; serverul verifică plata la Stripe și face comanda;
                     biletele apar în Contul meu, la Biletele mele, iar comanda la Comenzi și rate.
   Cu 8 rate, prima rată se plătește acum, iar Stripe le încasează pe celelalte lunar, de pe același card.
   Tot aici se întorc de pe Stripe și upgrade-ul biletului (cumparare.js) și încărcarea brățării (cont.js).
   Stripe e în sandbox: se plătește cu carduri de test Stripe și nu se mișcă bani reali. Cardul nu trece prin VibeSync. */

const BUY_STEPS = ["Biletul", "Datele tale", "Plata", "Gata"];
const buyState = { step:0, tier:"", mode:"pass", day:"", qty:1, rate:false, busy:"", error:"", buyer:{}, order:null, pending:false };

const buyEsc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[ch]));

function buyOffer() {
  const offers = ticketOffers;
  const tier = offers.tiers.find(item => item.id===buyState.tier) || offers.tiers[0];
  const fest = shopFestival();
  const mode = tier.passOnly ? "pass" : buyState.mode;
  const price = offers.price(tier, mode, buyState.day);
  const total = price*buyState.qty;
  return { tier, fest, mode, price, total, when: tier.passOnly ? offers.pass.when.replace(/ · .*/, "")+" · "+tier.unit : offers.when(mode, buyState.day),
    kind: tier.passOnly ? tier.unit : mode==="day" ? offers.day.label : offers.pass.label, photo: shopPhoto(fest, tier.id) };
}

function openCheckout(tierId) {
  /* Cumpărarea cere cont: biletele intră în contul tău. Fără cont, poarta de login apare și apoi panoul se deschide singur. */
  if (window.vsAuth && !vsAuth.user && window.vsNeedAccount)
    return vsNeedAccount("Ca să cumperi bilete, intră în cont sau fă-ți unul nou. Biletele ajung în contul tău, iar plata se face pe pagina Stripe.", () => openCheckout(tierId));
  Object.assign(buyState, {
    step:0, tier:tierId, mode:shopState.mode, day:shopState.day, qty:1, rate:shopState.installments && shopState.mode!=="day",
    busy:"", error:"", order:null, pending:false,
    buyer:{ name:accountState.name || "", email:accountState.email || "", phone:accountState.phone || "", holder:accountState.name || "" },
  });
  renderCheckout();
}

function buyField(id, label, value, attrs = "") {
  return `<label class="buy-field"><span>${label}</span><input id="${id}" name="${id}" value="${buyEsc(value)}" ${attrs}></label>`;
}

function renderCheckout() {
  const o = buyOffer();
  const s = buyState;
  const rate = money(Math.ceil(o.total/8));
  const steps = `<ol class="buy-steps" aria-label="Pașii cumpărării">${BUY_STEPS.map((label, index) => `<li class="${index<s.step ? "is-done" : index===s.step ? "is-now" : ""}"${index===s.step ? ' aria-current="step"' : ""}>
      <i>${index<s.step ? icon("check",11) : index+1}</i><span>${label}</span></li>`).join("")}</ol>`;
  const summary = `<div class="buy-sum" style="--c:${o.tier.color}"><img src="${o.photo}" alt="">
      <div><b>${buyEsc(o.tier.name)}</b><small>${buyEsc(o.when)}</small></div>
      <strong>${money(o.total)}<small>${s.qty>1 ? s.qty+" bilete" : "1 bilet"}${s.rate ? " · 8 rate" : ""}</small></strong></div>`;
  const error = s.error ? `<p class="buy-error" role="alert">${icon("alert",14)}${buyEsc(s.error)}</p>` : "";
  let body = "";

  if (s.busy) {
    body = `<div class="buy-busy" role="status"><span class="buy-spinner" aria-hidden="true"></span><b>${buyEsc(s.busy)}</b><small>Nu închide fereastra.</small></div>`;
  } else if (s.step===0) {
    body = `${summary}
      <dl class="buy-lines">
        <div><dt>Tip</dt><dd>${buyEsc(o.kind)}</dd></div>
        <div><dt>Preț pe bilet</dt><dd>${money(o.price)}</dd></div>
        <div><dt>Câte bilete</dt><dd><span class="buy-qty"><button type="button" data-buy="qty" data-id="-1" aria-label="Mai puține"${s.qty<=1 ? " disabled" : ""}>${icon("minus",14)}</button>
          <b aria-live="polite">${s.qty}</b><button type="button" data-buy="qty" data-id="1" aria-label="Mai multe"${s.qty>=6 ? " disabled" : ""}>${icon("plus",14)}</button></span></dd></div>
      </dl>
      ${o.mode==="pass" && !o.tier.passOnly ? `<label class="shop-toggle buy-rate"><input type="checkbox" data-buy="rate"${s.rate ? " checked" : ""}><span aria-hidden="true"></span>Plătesc în 8 rate fără dobândă</label>` : ""}
      <p class="buy-total"><span>Total</span><b>${money(o.total)}</b><small>${s.rate ? `8 rate × ${rate}: prima azi, apoi lunar de pe același card` : "plătești acum"}</small></p>
      <div class="buy-actions"><button type="button" class="primary-button" data-buy="next">Continuă${icon("chevron",15)}</button></div>`;
  } else if (s.step===1) {
    body = `${summary}
      <form class="buy-form" data-buy-form="details" novalidate>
        ${error}
        ${buyField("buy-name", "Nume și prenume", s.buyer.name, 'autocomplete="name" required minlength="3"')}
        ${buyField("buy-email", "Email (aici primești chitanța Stripe)", s.buyer.email, 'type="email" autocomplete="email" required')}
        ${buyField("buy-phone", "Telefon", s.buyer.phone, 'type="tel" autocomplete="tel" inputmode="tel" required placeholder="07xx xxx xxx"')}
        ${buyField("buy-holder", s.qty>1 ? "Numele de pe primul bilet" : "Numele de pe bilet", s.buyer.holder, 'required minlength="3"')}
        ${s.qty>1 ? `<p class="buy-hint">${icon("user",13)}${s.qty===2 ? "Numele de pe celălalt bilet îl adaugi" : `Numele de pe celelalte ${s.qty-1} bilete le adaugi`} din Contul meu, gratuit în 7 zile.</p>` : ""}
        <label class="buy-check"><input type="checkbox" id="buy-terms" required${s.buyer.terms ? " checked" : ""}><span>Sunt de acord cu termenii și regulamentul festivalului.</span></label>
        <p class="buy-hint">${icon("shield",13)}Plătești pe pagina securizată Stripe (sandbox: carduri de test, fără bani reali), apoi revii aici.</p>
        <div class="buy-actions"><button type="button" class="secondary-button" data-buy="back">${icon("back",15)}Înapoi</button>
          <button type="submit" class="primary-button">${icon("wallet",15)}Plătește ${s.rate ? rate : money(o.total)} cu Stripe</button></div>
      </form>`;
  } else if (s.step===2) {
    /* The payment went through at Stripe but the server could not confirm it yet: try again, never pay twice. */
    body = `${summary}${error}
      <p class="buy-hint">${icon("shield",13)}Nu plăti din nou: verificăm aceeași plată la Stripe.</p>
      <div class="buy-actions"><button type="button" class="secondary-button" data-buy="close">Închide</button>
        <button type="button" class="primary-button" data-buy="recheck">${icon("check",15)}Verifică din nou</button></div>`;
  } else {
    const r = s.order;
    const card = buyEsc(r.card.brand)+(r.card.last4 ? " •••• "+buyEsc(r.card.last4) : "");
    body = `<div class="buy-done">
        <span class="buy-done-mark" aria-hidden="true">${icon("check",34)}</span>
        <h3>Plată acceptată</h3>
        <p>Comanda <b>${buyEsc(r.number)}</b> · ${r.rate>1 ? `${money(r.paid)} acum, prima din ${r.rate} rate (total ${money(r.total)})` : money(r.paid)+" plătit integral"} · ${card}</p>
        ${summary}
        <ul class="buy-tickets">${r.tickets.map((id, index) => `<li>${icon("ticket",14)}<b>${buyEsc(id)}</b><small>${index===0 && r.holder ? "pe numele "+buyEsc(r.holder) : "fără nume încă"}</small></li>`).join("")}</ul>
        ${r.livemode ? "" : `<p class="buy-hint">${icon("shield",13)}Plată în sandbox-ul Stripe, cu card de test: nu s-au mișcat bani reali.</p>`}
        <p class="buy-hint">${icon("mail",13)}Biletele sunt în Contul meu; chitanța vine de la Stripe pe ${buyEsc(r.email || s.buyer.email)}.</p>
        <div class="buy-actions"><button type="button" class="secondary-button" data-buy="close">Închide</button>
          <button type="button" class="primary-button" data-buy="account">${icon("ticket",15)}Vezi biletele mele</button></div>
      </div>`;
  }
  const titles = ["Cumpără bilet", "Datele tale", "Plata cu Stripe", "Biletele sunt ale tale"];
  /* The step slides in only when it changes, not when the same step is drawn again (more tickets, an error). */
  const view = s.step+(s.busy ? "-busy" : "");
  const still = nodes.dialog.open && nodes.dialog.classList.contains("is-buy") && renderCheckout.view===view;
  renderCheckout.view = view;
  openDialog(buyEsc(o.fest.name)+" · "+buyEsc(o.kind), titles[s.step], `${steps}<div class="buy-step${still ? " is-still" : ""}" data-step="${view}">${body}</div>`, false, true);
  nodes.dialog.classList.add("is-buy");
  nodes.dialog.style.setProperty("--c", o.tier.color);
  const first = nodes.dialog.querySelector(".buy-step input:not([type=checkbox]):not([value]), .buy-step input[value='']");
  if (first && !s.busy && !s.error) setTimeout(() => first.focus({ preventScroll:true }), 60);
}

const buyOpen = () => nodes.dialog.open && nodes.dialog.classList.contains("is-buy");

/* After the details: the server makes the Stripe session and the buyer leaves for the Stripe page. */
async function startStripe() {
  const s = buyState;
  const o = buyOffer();
  Object.assign(s, { step:2, busy:"Te ducem la plata securizată Stripe…", error:"" });
  renderCheckout();
  try {
    await vsPay.start({ kind:"tickets", festival:o.fest.id, tier:o.tier.id, mode:o.mode, day:s.day, qty:s.qty, rate:!!s.rate,
      buyer:{ name:s.buyer.name, email:s.buyer.email, phone:s.buyer.phone, holder:s.buyer.holder } },
      { tier:s.tier, mode:s.mode, day:s.day, qty:s.qty, rate:s.rate, buyer:s.buyer });
  } catch (error) {
    Object.assign(s, { step:1, busy:"", error:error.message || "Nu am putut porni plata. Încearcă din nou." });
    if (buyOpen()) renderCheckout();
  }
}

/* A small dialog for the upgrade and the bracelet top-up, before Stripe and after it. */
function payNote(kicker, title, html) {
  openDialog(kicker, title, `<div class="buy-step">${html}</div>`);
}
const payBusy = text => `<div class="buy-busy" role="status"><span class="buy-spinner" aria-hidden="true"></span><b>${buyEsc(text)}</b><small>Nu închide fereastra.</small></div>`;

/* Back from the Stripe page: ?plata=ok&session_id=… (paid) or ?plata=anulat (the buyer went back). */
async function resumeStripe() {
  const back = vsPay.returned();
  if (!back) return;
  const saved = back.saved || {};
  const kind = saved.kind || "tickets";
  const pageFor = { tickets:"shop", upgrade:"ticket", topup:"account" }[kind] || "shop";
  if (kind==="topup") accountState.tab = "wallet";
  if (typeof switchPage==="function" && state.page!==pageFor) switchPage(pageFor);

  if (kind==="tickets") Object.assign(buyState, { step:1, busy:"", error:"", order:null, pending:false,
    tier:saved.tier || ticketOffers.tiers[0].id, mode:saved.mode || "pass", day:saved.day || "", qty:saved.qty || 1, rate:!!saved.rate,
    buyer:saved.buyer || { name:accountState.name || "", email:accountState.email || "", phone:accountState.phone || "", holder:accountState.name || "" } });

  if (!back.ok) {
    if (kind==="tickets" && back.saved) { buyState.error = "Plata a fost anulată pe pagina Stripe. Poți încerca din nou."; renderCheckout(); }
    else if (back.saved) showToast("Plata a fost anulată pe pagina Stripe.");
    return;
  }
  if (kind==="tickets") { Object.assign(buyState, { step:2, busy:"Verificăm plata la Stripe…" }); renderCheckout(); }
  else payNote("Stripe", "Verificăm plata", payBusy("Verificăm plata la Stripe…"));
  try {
    const order = await back.confirm();
    if (order.kind==="tickets") {
      Object.assign(buyState, { tier:order.tier, mode:order.mode, day:order.day || buyState.day, qty:order.qty, rate:order.rate>1,
        busy:"", error:"", order, pending:false, step:3 });
      buyState.buyer = { ...buyState.buyer, holder:order.holder, email:order.email || buyState.buyer.email };
      return renderCheckout();
    }
    const test = order.livemode ? "" : `<p class="buy-hint">${icon("shield",13)}Plată în sandbox-ul Stripe, cu card de test: nu s-au mișcat bani reali.</p>`;
    const card = buyEsc(order.card.brand)+(order.card.last4 ? " •••• "+buyEsc(order.card.last4) : "");
    payNote("Stripe · comanda "+buyEsc(order.number), order.kind==="upgrade" ? "Upgrade plătit" : "Brățara e încărcată", `<div class="buy-done">
        <span class="buy-done-mark" aria-hidden="true">${icon("check",34)}</span>
        <h3>${order.kind==="upgrade" ? "Biletul "+buyEsc(order.ticket)+" are acum "+buyEsc(zones[order.to]?.name || order.to) : "+"+money(order.paid)+" pe brățară"}</h3>
        <p>${money(order.paid)} plătit · ${card}</p>${test}
        <div class="buy-actions"><button type="button" class="primary-button" data-action="close-dialog">${icon("check",15)}Gata</button></div></div>`);
  } catch (error) {
    if (kind==="tickets") {
      Object.assign(buyState, { busy:"", pending:true, error:error.message || "Nu am putut verifica plata la Stripe." });
      return renderCheckout();
    }
    payNote("Stripe", "Plata nu e confirmată încă", `<p class="buy-error" role="alert">${icon("alert",14)}${buyEsc(error.message || "Nu am putut verifica plata la Stripe.")}</p>
      <p class="buy-hint">${icon("shield",13)}Nu plăti din nou: verificăm aceeași plată la Stripe.</p>
      <div class="buy-actions"><button type="button" class="primary-button" data-buy-recheck>${icon("check",15)}Verifică din nou</button></div>`);
  }
}
document.addEventListener("DOMContentLoaded", resumeStripe);

document.addEventListener("click", event => {
  if (event.target.closest("[data-buy-recheck]")) return location.reload();
  const target = event.target.closest("[data-buy]");
  if (!target || !nodes.dialog.classList.contains("is-buy") || target.disabled) return;
  const action = target.dataset.buy;
  const s = buyState;
  if (action==="qty") { s.qty = Math.min(6, Math.max(1, s.qty+Number(target.dataset.id))); return renderCheckout(); }
  if (action==="next") { s.step = 1; s.error = ""; return renderCheckout(); }
  if (action==="back") { s.step = Math.max(0, s.step-1); s.error = ""; return renderCheckout(); }
  if (action==="close") return nodes.dialog.close();
  if (action==="recheck") return location.reload();
  if (action==="account") {
    accountState.tab = "tickets";
    nodes.dialog.close();
    if (typeof switchPage==="function") return switchPage("account");
  }
});
document.addEventListener("change", event => {
  if (event.target.matches?.('[data-buy="rate"]') && nodes.dialog.classList.contains("is-buy")) { buyState.rate = event.target.checked; renderCheckout(); }
});
document.addEventListener("submit", event => {
  const form = event.target.closest("[data-buy-form]");
  if (!form) return;
  event.preventDefault();
  const s = buyState;
  const value = id => form.querySelector("#"+id)?.value.trim() || "";
  const fail = (message, id) => { s.error = message; renderCheckout(); nodes.dialog.querySelector("#"+id)?.setAttribute("aria-invalid", "true"); nodes.dialog.querySelector("#"+id)?.focus(); };
  if (form.dataset.buyForm!=="details") return;
  s.buyer = { name:value("buy-name"), email:value("buy-email"), phone:value("buy-phone"), holder:value("buy-holder"), terms:form.querySelector("#buy-terms").checked };
  if (s.buyer.name.length<3) return fail("Scrie numele și prenumele.", "buy-name");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.buyer.email)) return fail("Emailul nu pare corect.", "buy-email");
  if (s.buyer.phone.replace(/\D/g, "").length<9) return fail("Telefonul trebuie să aibă cel puțin 9 cifre.", "buy-phone");
  if (s.buyer.holder.length<3) return fail("Scrie numele de pe bilet.", "buy-holder");
  if (!s.buyer.terms) return fail("Ca să mergi mai departe, bifează acordul cu termenii.", "buy-terms");
  if (!accountState.phone) { accountState.phone = s.buyer.phone; saveAccount(); }
  return startStripe();
});
