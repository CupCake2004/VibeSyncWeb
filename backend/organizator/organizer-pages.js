"use strict";

/* The organizer's back office, beside the live map and the stage program:
   - Bilete: sales by pass type, sales channels, the gates live, named tickets, cashless and a live sales feed;
   - Mesaje: one inbox for everything that reaches the festival (participants, partners, press, artists, volunteers,
     vendors, teams), with categories, priority and quick replies.
   The pass types and the inbox channels follow what the official Beach, Please! and NIBIRU sites offer
   (General Access, GA Plus with Fast Lane, Golden Circle, VIP, Ultra VIP, camping; support, business, press,
   careers). All numbers are demo data. comun/interfata.js calls renderOrgTickets / renderOrgInbox / orgSummary. */

const orgState = { inboxFilter: "all", message: "m1", feed: [], resolved: new Set(), replies: {} };
const orgEsc = value => String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const orgNumber = value => new Intl.NumberFormat("ro-RO").format(Math.round(value));

const ORG_TIERS = [
  { id:"ga", name:"General Access", price:899, sold:31840, cap:36000, color:"#9143ea", note:"Toate scenele, 5 zile" },
  { id:"gaplus", name:"General Access Plus", price:949, sold:9120, cap:10000, color:"#5dffb0", note:"Cu Fast Lane la intrare" },
  { id:"gold", name:"Golden Circle", price:1499, sold:5960, cap:6000, color:"#ffd181", note:"Zona din fața scenei" },
  { id:"vip", name:"VIP", price:1499, sold:1430, cap:2000, color:"#c98bff", note:"Platforme, baruri private" },
  { id:"ultra", name:"Ultra VIP", price:1999, sold:312, cap:500, color:"#7fd3ff", note:"Mese rezervabile" },
  { id:"camp", name:"Camping", price:249, sold:4210, cap:6000, color:"#67e5dc", note:"La 200 m de porți" },
];
const ORG_CHANNELS = [
  { name:"Site oficial", share:58, color:"#b788ec" },
  { name:"Plata în 8 rate", share:16, color:"#5dffb0" },
  { name:"eMAG (campanie)", share:14, color:"#ffb46b" },
  { name:"Parteneri și agenții", share:8, color:"#c98bff" },
  { name:"La poartă", share:4, color:"#67e5dc" },
];
const ORG_GATES = [
  { name:"Intrarea A", scans:142, queue:9, open:12, lanes:14 },
  { name:"Fast Lane", scans:61, queue:3, open:6, lanes:6 },
  { name:"Poarta VIP", scans:18, queue:1, open:2, lanes:2 },
  { name:"Camping", scans:27, queue:4, open:3, lanes:4 },
];
const ORG_CATEGORIES = {
  participant: { label:"Participanți", color:"#b788ec", icon:"user" },
  partner: { label:"Parteneri", color:"#ffb46b", icon:"sparkle" },
  press: { label:"Presă", color:"#8adcff", icon:"camera" },
  artist: { label:"Artiști", color:"#c98bff", icon:"music" },
  volunteer: { label:"Voluntari", color:"#5dffb0", icon:"users" },
  vendor: { label:"Vendori", color:"#f5aa8e", icon:"food" },
  team: { label:"Echipe", color:"#ff8f6b", icon:"alert" },
};
const ORG_MESSAGES = [
  { id:"m1", cat:"team", from:"Echipa medicală · Intrarea A", time:"19:41", priority:"urgent", subject:"Coadă lungă la Intrarea A, oameni amețiți de căldură",
    body:"Avem 3 persoane cu stare de rău în coadă. Cerem apă la poartă și încă o linie de scanare deschisă cât mai repede.", quick:["Trimitem apă și deschidem linia 13", "Mutăm o echipă de la Fast Lane"] },
  { id:"m2", cat:"participant", from:"Ioana M.", time:"19:36", priority:"normal", subject:"Am greșit numele pe bilet",
    body:"Am cumpărat 2 bilete General Access și pe al doilea am scris greșit numele prietenei mele. Se mai poate schimba gratuit?", quick:["Da, din contul tău, în 7 zile de la cumpărare", "Îți schimbăm noi numele, trimite-ne numărul biletului"] },
  { id:"m3", cat:"artist", from:"Management · Sickotoy", time:"19:30", priority:"high", subject:"Soundcheck mutat la 18:30 mâine",
    body:"Avem nevoie de 20 de minute în plus la soundcheck pe Beach, Please! Stage și de 4 acreditări de backstage pentru echipa video.", quick:["Confirmăm 18:30 și 4 acreditări", "Vă propunem 18:10, scena e liberă atunci"] },
  { id:"m4", cat:"partner", from:"Lidl · marketing", time:"19:12", priority:"normal", subject:"Activarea de la tiroliană, cifre pe ziua 1",
    body:"Ne puteți trimite numărul de participanți care au trecut pe la standul de lângă tiroliană azi? Vrem să ajustăm programul de mâine.", quick:["Trimitem raportul până la 22:00", "Vă dăm acces la panoul de partener"] },
  { id:"m5", cat:"press", from:"Redacția Kiss FM", time:"18:58", priority:"normal", subject:"Cerere de acreditare pentru 2 jurnaliști",
    body:"Am dori acreditare de presă pentru sâmbătă și duminică, cu acces la zona de interviuri din spatele scenei principale.", quick:["Acreditările sunt aprobate", "Avem nevoie de numele și buletinele lor"] },
  { id:"m6", cat:"volunteer", from:"Coordonator voluntari", time:"18:44", priority:"high", subject:"Lipsesc 6 voluntari pe tura de noapte",
    body:"Tura 22:00–04:00 la camping are 6 locuri neocupate. Putem muta oameni de pe tura de zi sau chemăm rezervele?", quick:["Chemăm rezervele", "Mutăm 6 oameni de pe tura de zi"] },
  { id:"m7", cat:"vendor", from:"Food Corner · stand 18", time:"18:31", priority:"normal", subject:"Terminalul cashless nu se conectează",
    body:"De 15 minute nu putem încasa cu brățara. Avem coadă. Ne trimiteți un tehnician?", quick:["Tehnicianul ajunge în 5 minute", "Folosiți terminalul de rezervă de la stand 17"] },
  { id:"m8", cat:"participant", from:"Andrei P.", time:"18:20", priority:"normal", subject:"Rambursare sold brățară",
    body:"Mi-au rămas 85 de lei pe brățară după festival. Cum îi primesc înapoi?", quick:["Din cont, la Cashless, în 14 zile după festival", "Îți trimitem formularul de rambursare"] },
];
const ORG_NAMES = ["Maria C.","Alex D.","Bianca T.","Radu V.","Elena S.","Vlad M.","Sara P.","Cosmin R.","Ana B.","Tudor G.","Irina L.","Mihai N."];

/* ============================== Bilete ============================== */
function renderOrgTickets() {
  const sold = ORG_TIERS.reduce((sum, tier) => sum+tier.sold, 0);
  const cap = ORG_TIERS.reduce((sum, tier) => sum+tier.cap, 0);
  const revenue = ORG_TIERS.reduce((sum, tier) => sum+tier.sold*tier.price, 0);
  const inside = 38417;
  const unnamed = 2930;
  /* Sales of the last 30 days, with the line-up announcement and the eMAG campaign as peaks. */
  const days = Array.from({ length:30 }, (_, index) => 900+Math.sin(index*.6)*220+(index===8 ? 2600 : 0)+(index===19 ? 3400 : 0)+index*28);
  const max = Math.max(...days);
  const line = days.map((value, index) => `${(index/(days.length-1)*100).toFixed(2)},${(100-value/max*88).toFixed(2)}`).join(" ");
  let offset = 0;
  const donut = ORG_CHANNELS.map(channel => {
    const piece = `<circle r="15.9" cx="20" cy="20" fill="none" stroke="${channel.color}" stroke-width="6" stroke-dasharray="${channel.share} ${100-channel.share}" stroke-dashoffset="${-offset}" pathLength="100"/>`;
    offset += channel.share;
    return piece;
  }).join("");
  const fest = typeof pageFestival==="function" ? pageFestival() : { id:"beach_please", name:"Beach, Please!", base:"assets/macheta-bp/" };
  const thumb = id => typeof shopPhoto==="function" ? shopPhoto(fest, id==="ga" ? "general" : id) : fest.base+"img/master.webp";
  nodes["standalone-content"].innerHTML = `<div class="org">
    <section class="org-hero" style="--img:${cssUrl(`${fest.base}img/master.webp`)}">
      <div class="org-hero-text"><p class="org-hero-kicker"><span class="org-live"><i></i> LIVE</span> ${orgEsc(fest.name)} · ziua 3 din 5 · ${clock}</p>
        <h2>${orgNumber(inside)} de oameni <em>sunt înăuntru.</em></h2>
        <p>Porțile scanează ${ORG_GATES.reduce((sum, gate) => sum+gate.scans, 0)} de bilete pe minut. Cea mai lungă coadă: ${ORG_GATES.reduce((most, gate) => gate.queue>most.queue ? gate : most).name}.</p></div>
      <div class="org-hero-stats">${[["Capacitate folosită", Math.round(inside*100/cap)+"%"], ["Bilete azi", orgNumber(days[days.length-1])], ["Încasări azi", "1,84 mil. lei"]].map(([label, value]) => `<span><small>${label}</small><b>${value}</b></span>`).join("")}</div>
    </section>
    <section class="org-kpis">
      ${orgKpi("ticket","Bilete vândute",orgNumber(sold),`${Math.round(sold*100/cap)}% din ${orgNumber(cap)}`,sold*100/cap,"#b788ec")}
      ${orgKpi("wallet","Încasări",orgNumber(revenue/1e6).replace(/\s/g,"")+" mil. lei",`Media ${orgNumber(revenue/sold)} lei / bilet`,72,"#ffd181")}
      ${orgKpi("door","Intrați acum",orgNumber(inside),`${Math.round(inside*100/sold)}% din bilete scanate`,inside*100/sold,"#5dffb0")}
      ${orgKpi("alert","Bilete fără nume",orgNumber(unnamed),"Nominalizarea e gratuită 7 zile",unnamed*100/sold*8,"#ffb46b")}
    </section>

    <div class="org-grid">
      <section class="org-panel org-tiers" aria-labelledby="org-tiers-title">
        <header class="org-panel-head"><h2 id="org-tiers-title">${icon("ticket",18)} Vânzări pe tip de bilet</h2><span>${ORG_TIERS.length} tipuri</span></header>
        ${ORG_TIERS.map(tier => {
          const share = tier.sold*100/tier.cap;
          return `<div class="org-tier" style="--c:${tier.color};--fill:${share.toFixed(1)}%;--img:${cssUrl(`${thumb(tier.id)}`)}">
            <div class="org-tier-top"><b><i class="org-tier-photo" aria-hidden="true"></i>${tier.name}</b><span>${orgNumber(tier.price)} lei</span></div>
            <div class="org-bar"><i></i></div>
            <div class="org-tier-bottom"><small>${tier.note}</small><span><strong>${orgNumber(tier.sold)}</strong> / ${orgNumber(tier.cap)}${share>=97 ? ' <em class="org-sold">Sold out</em>' : ""}</span></div>
          </div>`;
        }).join("")}
      </section>

      <section class="org-panel org-channels" aria-labelledby="org-channels-title">
        <header class="org-panel-head"><h2 id="org-channels-title">${icon("trend",18)} De unde vin biletele</h2></header>
        <div class="org-donut"><svg viewBox="0 0 40 40" aria-hidden="true"><circle r="15.9" cx="20" cy="20" fill="none" stroke="#ffffff10" stroke-width="6"/>${donut}</svg>
          <div><strong>${ORG_CHANNELS[0].share}%</strong><small>site oficial</small></div></div>
        <ul class="org-legend">${ORG_CHANNELS.map(channel => `<li style="--c:${channel.color}"><i></i><span>${channel.name}</span><b>${channel.share}%</b></li>`).join("")}</ul>
      </section>

      <section class="org-panel org-trend" aria-labelledby="org-trend-title">
        <header class="org-panel-head"><h2 id="org-trend-title">${icon("trend",18)} Vânzări în ultimele 30 de zile</h2><span>bilete / zi</span></header>
        <div class="org-chart">
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><linearGradient id="org-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#b788ec" stop-opacity=".45"/><stop offset="1" stop-color="#b788ec" stop-opacity="0"/></linearGradient></defs>
            <polygon points="0,100 ${line} 100,100" fill="url(#org-area)"/>
            <polyline points="${line}" fill="none" stroke="#b788ec" stroke-width="1.2" vector-effect="non-scaling-stroke"/>
          </svg>
          <span class="org-peak" style="left:${(8/29*100).toFixed(1)}%">Anunț line-up</span>
          <span class="org-peak" style="left:${(19/29*100).toFixed(1)}%">eMAG −50%</span>
        </div>
      </section>

      <section class="org-panel org-gates" aria-labelledby="org-gates-title">
        <header class="org-panel-head"><h2 id="org-gates-title">${icon("door",18)} Porțile, live</h2><span class="org-live"><i></i> LIVE</span></header>
        ${ORG_GATES.map(gate => `<div class="org-gate${gate.queue>=8 ? " is-busy" : ""}">
          <b>${gate.name}</b>
          <span><strong>${gate.scans}</strong> scanări / min</span>
          <span class="org-queue">${gate.queue} min coadă</span>
          <span class="org-lanes" aria-label="${gate.open} din ${gate.lanes} linii deschise">${Array.from({ length:gate.lanes }, (_, index) => `<i class="${index<gate.open ? "is-open" : ""}"></i>`).join("")}</span>
        </div>`).join("")}
      </section>

      <section class="org-panel org-cashless" aria-labelledby="org-cash-title">
        <header class="org-panel-head"><h2 id="org-cash-title">${icon("wallet",18)} Cashless pe brățară</h2></header>
        <div class="org-mini"><div><strong>1,84 mil.</strong><small>lei încărcați azi</small></div><div><strong>47 lei</strong><small>sold mediu</small></div><div><strong>312</strong><small>cereri de rambursare</small></div></div>
        <p class="org-note">${icon("check",14)} Soldul rămas se poate rambursa din cont după festival.</p>
      </section>

      <section class="org-panel org-feed" aria-labelledby="org-feed-title">
        <header class="org-panel-head"><h2 id="org-feed-title">${icon("sparkle",18)} Vânzări în timp real</h2><span class="org-live"><i></i> LIVE</span></header>
        <ol class="org-feed-list" id="org-feed-list">${orgFeedItems()}</ol>
      </section>
    </div>
  </div>`;
}

function orgKpi(symbol, label, value, sub, percent, color) {
  return `<article class="org-kpi" style="--c:${color};--p:${Math.min(100, percent).toFixed(1)}">
    <span class="org-kpi-icon">${icon(symbol,18)}</span>
    <small>${label}</small><strong>${value}</strong><span class="org-kpi-sub">${sub}</span>
    <span class="org-kpi-bar"><i></i></span>
  </article>`;
}

function orgFeedItems() {
  if (!orgState.feed.length) for (let index = 0; index<6; index++) orgState.feed.push(orgSale(index*23+7));
  return orgState.feed.map((sale, index) => `<li class="${index===0 && sale.fresh ? "is-fresh" : ""}" style="--c:${sale.tier.color}">
    <i></i><span><b>${sale.name}</b> · ${sale.tier.name}${sale.count>1 ? " × "+sale.count : ""}</span><small>${sale.channel} · acum ${sale.ago} s</small><strong>${orgNumber(sale.tier.price*sale.count)} lei</strong></li>`).join("");
}
function orgSale(ago = 0) {
  const pick = list => list[Math.floor(Math.random()*list.length)];
  const tier = Math.random()<.6 ? ORG_TIERS[0] : pick(ORG_TIERS);
  return { name:pick(ORG_NAMES), tier, count:Math.random()<.25 ? 2 : 1, channel:pick(["site oficial","plata în rate","site oficial","partener","la poartă"]), ago, fresh:true };
}
/* A new sale every few seconds while the Bilete page is open. */
setInterval(() => {
  const list = document.getElementById("org-feed-list");
  orgState.feed.forEach(sale => { sale.ago += 4; sale.fresh = false; });
  orgState.feed.unshift(orgSale(0));
  orgState.feed.length = 6;
  if (list) list.innerHTML = orgFeedItems();
}, 4000);

/* ============================== Mesaje ============================== */
function renderOrgInbox() {
  const filter = orgState.inboxFilter;
  const list = ORG_MESSAGES.filter(message => filter==="all" || (filter==="open" ? !orgState.resolved.has(message.id) : message.cat===filter));
  const picked = ORG_MESSAGES.find(message => message.id===orgState.message) || ORG_MESSAGES[0];
  const open = ORG_MESSAGES.filter(message => !orgState.resolved.has(message.id)).length;
  const counts = Object.fromEntries(Object.keys(ORG_CATEGORIES).map(id => [id, ORG_MESSAGES.filter(message => message.cat===id).length]));
  const cat = ORG_CATEGORIES[picked.cat];
  const done = orgState.resolved.has(picked.id);
  const urgent = ORG_MESSAGES.filter(message => message.priority!=="normal" && !orgState.resolved.has(message.id)).length;
  nodes["standalone-content"].innerHTML = `<div class="org">
    <section class="org-inbox-stats">${[["mail","Nerezolvate", open, "din "+ORG_MESSAGES.length+" azi", "#b788ec"], ["alert","Urgente sau prioritare", urgent, urgent ? "răspunde-le primele" : "nimic urgent", "#ffb46b"], ["clock","Timp mediu de răspuns", "12 min", "ținta: sub 15 min", "#5dffb0"], ["check","Rezolvate azi", orgState.resolved.size+41, "de toate echipele", "#8adcff"]].map(([symbol, label, value, sub, color]) => `<article class="org-istat" style="--c:${color}"><span class="org-kpi-icon">${icon(symbol,17)}</span><span><small>${label}</small><b>${value}</b><em>${sub}</em></span></article>`).join("")}</section>
    <div class="org-chips" role="group" aria-label="Filtrează mesajele">
      <button type="button" class="org-chip" data-org="filter" data-id="all" aria-pressed="${filter==="all"}">Toate <b>${ORG_MESSAGES.length}</b></button>
      <button type="button" class="org-chip is-open" data-org="filter" data-id="open" aria-pressed="${filter==="open"}">Nerezolvate <b>${open}</b></button>
      ${Object.entries(ORG_CATEGORIES).map(([id, item]) => `<button type="button" class="org-chip" style="--c:${item.color}" data-org="filter" data-id="${id}" aria-pressed="${filter===id}"><i></i>${item.label} <b>${counts[id]}</b></button>`).join("")}
    </div>
    <div class="org-inbox">
      <ul class="org-messages">${list.map((message, index) => {
        const item = ORG_CATEGORIES[message.cat];
        const resolved = orgState.resolved.has(message.id);
        return `<li style="--c:${item.color};--i:${index}"><button type="button" class="org-message${message.id===picked.id ? " is-picked" : ""}${resolved ? " is-done" : ""} is-${message.priority}" data-org="message" data-id="${message.id}">
          <span class="org-message-icon">${icon(item.icon,16)}</span>
          <span class="org-message-text"><span class="org-message-top"><b>${orgEsc(message.from)}</b><time>${message.time}</time></span>
            <strong>${orgEsc(message.subject)}</strong><small>${orgEsc(message.body)}</small></span>
          ${resolved ? `<span class="org-tag is-done">${icon("check",12)} Rezolvat</span>` : message.priority!=="normal" ? `<span class="org-tag">${message.priority==="urgent" ? "Urgent" : "Prioritar"}</span>` : ""}
        </button></li>`;
      }).join("") || '<li class="org-empty">Niciun mesaj aici.</li>'}</ul>
      <article class="org-reader" style="--c:${cat.color}" aria-live="polite">
        <header><span class="org-reader-cat"><i></i>${cat.label}</span><time>${picked.time}</time></header>
        <h2>${orgEsc(picked.subject)}</h2>
        <p class="org-reader-from">${icon("user",14)} ${orgEsc(picked.from)}</p>
        <p class="org-reader-body">${orgEsc(picked.body)}</p>
        ${orgState.replies[picked.id] ? `<div class="org-reply-sent">${icon("send",14)}<span><small>Răspunsul tău</small>${orgEsc(orgState.replies[picked.id])}</span></div>` : ""}
        ${done ? "" : `<p class="org-quick-label">Răspuns rapid</p>
        <div class="org-quick">${picked.quick.map((text, index) => `<button type="button" class="org-quick-btn" data-org="quick" data-id="${index}">${orgEsc(text)}</button>`).join("")}</div>
        <label class="org-compose"><span class="sr-only">Scrie un răspuns</span><textarea id="org-reply" rows="3" placeholder="Scrie un răspuns…"></textarea></label>
        <div class="org-reader-actions">
          <button type="button" class="primary-button" data-org="send">${icon("send",15)}Trimite</button>
          <button type="button" class="secondary-button" data-org="resolve">${icon("check",15)}Marchează rezolvat</button>
        </div>`}
      </article>
    </div>
  </div>`;
}

/* ============================== Rezumat pe harta live ============================== */
function orgSummary() {
  const sold = ORG_TIERS.reduce((sum, tier) => sum+tier.sold, 0);
  const open = ORG_MESSAGES.filter(message => !orgState.resolved.has(message.id));
  const urgent = open.filter(message => message.priority==="urgent").length;
  const busy = ORG_GATES.reduce((most, gate) => gate.queue>most.queue ? gate : most);
  return `<section class="org-summary" aria-label="Pe scurt">
    <button type="button" class="org-sum" data-nav="tickets" style="--c:#b788ec">${icon("ticket",18)}<span><small>Bilete vândute</small><b>${orgNumber(sold)}</b></span>${icon("chevron",14)}</button>
    <button type="button" class="org-sum" data-nav="tickets" style="--c:#5dffb0">${icon("door",18)}<span><small>Cea mai lungă coadă</small><b>${busy.name} · ${busy.queue} min</b></span>${icon("chevron",14)}</button>
    <button type="button" class="org-sum${urgent ? " is-hot" : ""}" data-nav="inbox" style="--c:#ffb46b">${icon("mail",18)}<span><small>Mesaje nerezolvate</small><b>${open.length}${urgent ? " · "+urgent+" urgent" : ""}</b></span>${icon("chevron",14)}</button>
    <a class="org-sum" href="organizator.html" style="--c:#ff8f6b">${icon("alert",18)}<span><small>Incidente SOS</small><b>Panoul live</b></span>${icon("chevron",14)}</a>
  </section>`;
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-org]");
  if (!button) return;
  const { org, id } = button.dataset;
  if (org==="filter") orgState.inboxFilter = id;
  else if (org==="message") orgState.message = id;
  else if (org==="quick") {
    const message = ORG_MESSAGES.find(item => item.id===orgState.message);
    const field = document.getElementById("org-reply");
    if (field) { field.value = message.quick[Number(id)]; field.focus(); }
    return;
  } else if (org==="send" || org==="resolve") {
    const text = document.getElementById("org-reply")?.value.trim();
    if (org==="send" && !text) { document.getElementById("org-reply")?.focus(); return; }
    if (text) orgState.replies[orgState.message] = text;
    orgState.resolved.add(orgState.message);
    if (typeof showToast==="function") showToast(org==="send" ? "Răspuns trimis (demo)." : "Mesaj marcat ca rezolvat.");
  }
  renderOrgInbox();
  if (org==="message") document.querySelector(".org-reader")?.scrollIntoView({ block:"nearest", behavior:"smooth" });
});
