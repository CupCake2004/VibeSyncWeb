"use strict";

/* Amintiri · Pozele festivalului (site-ul web): pe calculator pozele DOAR SE VĂD. Se fac pe telefon, la Momentul
   VibeSync (o dată pe oră) sau din galerie; aici le vezi pe zile și pe ore, pentru festivalul ales în header.
     - Zilele: la Beach, Please! exact cele 5 căsuțe, 7–11 iulie (backend/amintiri/perioade.js); la NIBIRU (tot restul
       anului), azi și ultimele zile cu poze. O poză e a festivalului din perioada în care a fost făcută.
     - Pozele momentului de acum stau blurate până postezi și tu de pe telefon (momente-site.js: moGated).
     - Un clic pe o poză o deschide mare, cu reacțiile și comentariile (moOpen), fără butoane de scris.
     - Organizatorul vede tot, șterge orice postare și poate publica o poză „Oficial” (bara de sus).
   Datele: Firebase prin api.js (/api/memories), aceleași ca pe telefon. Stilul: frontend/amintiri/momente.css. */
const feedState = { posts: [], loaded: false, offline: false, stage: "all", date: "", picked: false, sending: false, error: "",
  draft: { image: "", caption: "", stage: "main" } };

const feedEsc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));
const feedUser = () => window.vsAuth?.user || null;
const stageLabel = id => stages[id]?.name || "Alt loc";
const feedFestival = () => vsPeriods.get(pageFestival().id);
const feedToday = () => vsMoments.slot(Date.now() + (typeof moState !== "undefined" ? moState.offset : 0)).date;
const feedDate = post => vsMoments.hourOf(post).date;
/* Pozele unui festival: cele postate cât era el ales (cele vechi, după ziua lor). */
const feedPostsOf = id => feedState.posts.filter(post => vsPeriods.shows(post, feedDate(post), id));

async function loadFeed() {
  try {
    const response = await vsApi("/api/memories", { cache:"no-store" });
    if (!response.ok) throw new Error(String(response.status));
    const posts = await response.json();
    const changed = JSON.stringify(posts)!==JSON.stringify(feedState.posts) || feedState.offline || !feedState.loaded;
    Object.assign(feedState, { posts, loaded:true, offline:false });
    return changed;
  } catch {
    const changed = !feedState.offline;
    Object.assign(feedState, { loaded:true, offline:true });
    return changed;
  }
}

/* Pozele demonstrative în stilul BeReal (poza din spate + selfie), pe pagina principală și, blurate, pe feed-ul închis.
   NU sunt postări: feed-ul adevărat rămâne doar cu pozele participanților. Libere de pe Pexels (spate / selfie):
   1: 14670407 / 36729906 · 2: 34766135 / 3777920 · 3: 15509661 / 7972663 · 4: 1190297 / 7219366 · 5: 1540406 / 7803659. */
const FEED_EXAMPLES = [
  { n:1, stage:"main", time:"17:22" }, { n:2, stage:"deck", time:"18:08" }, { n:3, stage:"orbit", time:"20:41" },
  { n:4, stage:"main", time:"22:15" }, { n:5, stage:"arena", time:"23:37" },
].map(item => ({ ...item, photo:`assets/bereal/${item.n}-spate.jpg`, selfie:`assets/bereal/${item.n}-selfie.jpg` }));
function feedExamples() {
  return `<div class="bf-examples" role="group" aria-label="Poze demonstrative: așa arată feed-ul">${FEED_EXAMPLES.map(item => `<figure class="bf-example">
    ${vsDual.html(item, { alt:`Poză demonstrativă, ${stageLabel(item.stage)}` })}
    <figcaption><b>${feedEsc(stageLabel(item.stage))}</b><small>${item.time} · demo</small></figcaption></figure>`).join("")}</div>`;
}

/* ---------- zilele ---------- */
/* Căsuțele: azi și ultimele zile cu poze. La Beach, Please!, cât nu s-a postat nimic în afara ediției, cele 5 zile ale ei. */
function feedDays(fest, posts) {
  const today = feedToday();
  const fixed = vsPeriods.days(fest.id, today) || [];
  const dates = new Set([...posts.map(feedDate), today]);
  if (fixed.includes(today)) return fixed;
  return [...new Set([...fixed, ...dates])].sort().slice(-7);
}
/* Ziua aleasă: cea de dinainte, dacă e încă în listă; altfel ultima zi cu poze (ca feed-ul să nu se deschidă gol cât azi
   n-a postat nimeni); altfel azi; altfel prima. */
function feedPickDay(days, posts) {
  if (feedState.picked && days.includes(feedState.date)) return feedState.date;
  const withPosts = days.filter(date => posts.some(post => feedDate(post)===date));
  return withPosts.at(-1) || (days.includes(feedToday()) ? feedToday() : days[0] || "");
}
function feedDayBox(date, picked, posts) {
  const { weekday, day, month } = vsPeriods.label(date);
  const list = posts.filter(post => feedDate(post)===date);
  const cover = list.find(post => !moGated(post));
  const future = date > feedToday();
  const count = future ? "n-a venit încă" : list.length ? moPlural(list.length, "poză", "poze") : "nicio poză";
  return `<button type="button" class="ph-day${date===picked ? " is-on" : ""}${cover ? " has-photo" : ""}" data-feed="day" data-id="${date}"
      aria-pressed="${date===picked}" aria-label="${weekday} ${day} ${month}: ${count}"${future ? " disabled" : ""}>
    ${cover ? `<img src="${feedEsc(cover.photo)}" alt="" loading="lazy">` : ""}
    <small>${weekday}</small><b>${day}</b><span>${month}</span><i>${count}</i></button>`;
}

/* ---------- pozele zilei, oră cu oră ---------- */
function feedByHour(list) {
  const hours = new Map();
  for (const post of list) {
    const { hour } = vsMoments.hourOf(post);
    if (!hours.has(hour)) hours.set(hour, []);
    hours.get(hour).push(post);
  }
  /* În fiecare oră, întâi pozele momentului (cine a fost mai rapid), apoi cele din galerie. */
  for (const group of hours.values()) group.sort((a, b) => (Boolean(b.momentId) - Boolean(a.momentId)) || a.createdAt.localeCompare(b.createdAt));
  return [...hours.entries()].sort((a, b) => b[0] - a[0]);
}
function feedHourTitle(date, hour, list) {
  const moment = list.find(post => post.momentId)?.momentId;
  const auto = vsMoments.autoMoment(date, hour);
  const at = moment?.startsWith("org-") ? Number(moment.slice(4)) : moment ? Date.parse(auto.startedAt) : 0;
  return at ? `Momentul de la <em>${vsMoments.time(at)}</em>` : `Ora <em>${vsMoments.pad(hour)}:00</em>`;
}
function feedCard(post) {
  const gated = moGated(post);
  const stamp = post.momentId && post.late>=vsMoments.LATE_STAMP ? "Târziu" : "";
  const meta = [stageLabel(post.stage), vsMoments.time(post.createdAt), post.momentId ? vsMoments.lateText(post.late) : "din galerie"].join(" · ");
  const reactions = post.reactions?.length || 0, comments = post.comments?.length || 0;
  const label = gated ? "Poză blurată: postează de pe telefon ca s-o vezi" : `Deschide poza lui ${post.author}: ${moPlural(reactions, "reacție", "reacții")}, ${moPlural(comments, "comentariu", "comentarii")}`;
  return `<article class="ph-card${gated ? " is-gated" : ""}">
    <div class="ph-card-photo" data-feed-open="${feedEsc(post.id)}">${vsDual.html(post, {
      gate: gated ? `${icon("eyeoff",22)}<b>Postează de pe telefon ca să vezi</b>` : "", stamp, alt: post.caption || `Poza lui ${post.author}` })}</div>
    <footer class="ph-card-foot">
      ${vsDual.face(post.author, "is-32")}
      <span class="ph-who"><b>${feedEsc(post.author)}${post.role==="organizer" ? ' <em class="fd-official">Oficial</em>' : ""}</b><small>${feedEsc(meta)}</small></span>
      <button type="button" class="ph-open" data-feed="open" data-id="${feedEsc(post.id)}" aria-label="${feedEsc(label)}"${gated ? " disabled" : ""}>
        ${icon("smile",14)}<span>${reactions}</span>${icon("mail",14)}<span>${comments}</span></button>
    </footer>
    ${post.caption && !gated ? `<p class="ph-caption">${feedEsc(post.caption)}</p>` : ""}
  </article>`;
}
function feedDayBody(fest, date, posts) {
  if (!feedState.loaded) return `<p class="ph-state" role="status"><i class="ph-spin" aria-hidden="true"></i>Se încarcă pozele…</p>`;
  if (feedState.offline) return `<div class="ph-state is-error" role="alert">${icon("alert",22)}<b>Nu există legătură cu baza de date.</b>
    <span>Verifică internetul. Pozele apar singure când revine legătura.</span><button type="button" class="secondary-button" data-feed="retry">Încearcă din nou</button></div>`;
  if (!date) return `<div class="ph-state">${icon("camera",24)}<b>${feedEsc(vsPeriods.sentence(`Încă nu sunt poze la ${fest.name}`))}</b><span>Apar aici după primul Moment VibeSync.</span></div>`;
  const ofDay = posts.filter(post => feedDate(post)===date);
  const list = ofDay.filter(post => feedState.stage==="all" || post.stage===feedState.stage);
  if (!list.length) {
    const { day, month } = vsPeriods.label(date);
    const text = ofDay.length ? "Nicio poză de la scena aleasă în ziua asta."
      : date===feedToday() ? "Încă nicio poză azi. Apar aici de la primul Moment VibeSync al zilei."
      : `Nimeni n-a postat pe ${day} ${month}.`;
    return `<div class="ph-state">${icon("camera",24)}<b>${text}</b>${ofDay.length ? '<button type="button" class="secondary-button" data-feed="stage" data-id="all">Toate scenele</button>' : ""}</div>`;
  }
  const gated = list.some(moGated);
  return `${gated ? `<p class="ph-gate-note" role="note">${icon("eyeoff",18)}<span><b>Pozele momentului de acum se văd după ce postezi și tu.</b> Postezi din aplicația de pe telefon, în cele 2 minute sau mai târziu, cu eticheta „Târziu”.</span></p>` : ""}
    ${feedByHour(list).map(([hour, group]) => `<section class="ph-hour" aria-label="Ora ${vsMoments.pad(hour)}:00">
      <h3><time>${vsMoments.pad(hour)}:00</time><span>${feedHourTitle(date, hour, group)}</span><small>${moPlural(group.length, "poză", "poze")}</small></h3>
      <div class="ph-grid">${group.map(feedCard).join("")}</div></section>`).join("")}`;
}

/* Organizatorul publică o poză „Oficial” (apare la ora la care o pune). Participanții postează doar de pe telefon. */
function feedComposer() {
  const draft = feedState.draft;
  const places = [...Object.entries(stages).map(([id, stage]) => [id, stage.name]), ["other","Alt loc din festival"]];
  return `<form class="ph-official" id="fd-composer">
    <label class="ph-official-pick${draft.image ? " has-image" : ""}">
      ${draft.image ? `<img src="${draft.image}" alt="Poza aleasă">` : `${icon("image",20)}<span>Alege o poză</span>`}
      <input type="file" accept="image/*" id="fd-file" class="ph-file" aria-label="Alege poza oficială"></label>
    <div class="ph-official-side">
      <p class="pg-kicker">Postare oficială <em class="fd-official">Oficial</em></p>
      <input id="fd-caption" maxlength="300" placeholder="Ce anunțați? ex. Mulțumim, Costinești!" value="${feedEsc(draft.caption)}" aria-label="Descrierea pozei oficiale" autocomplete="off">
      <div class="ph-official-row">
        <select id="fd-stage" aria-label="Scena">${places.map(([id, label]) => `<option value="${id}"${draft.stage===id ? " selected" : ""}>${feedEsc(label)}</option>`).join("")}</select>
        <button type="submit" class="primary-button" ${!draft.image || feedState.sending ? "disabled" : ""}>${feedState.sending ? "Se publică…" : "Publică"}</button>
      </div>
      ${feedState.error ? `<p class="fd-error" role="alert">${feedEsc(feedState.error)}</p>` : ""}
    </div>
  </form>`;
}

/* Feed-ul în stilul BeReal: o singură coloană, poză cu poză (poza din spate mare, selfie-ul în colț), cu cine, unde și
   cât de repede a postat. Doar cu bilet (backend/bilete/permis.js): fără, pagina arată de ce e închis și cum intri. */
function feedLocked() {
  const user = feedUser();
  const pass = window.vsPass?.has();
  if (pass===null || pass===undefined) { window.vsPass?.check().then(() => { if (moOnPage()) renderStandalone(); }); return "loading"; }
  return pass ? "" : user ? "ticket" : "login";
}
function feedLockView(tabs, why) {
  const fest = feedFestival();
  return `<div class="mm bf">${tabs}
    <section class="bf-lock" aria-labelledby="bf-lock-title">
      <div class="bf-lock-blur" aria-hidden="true" inert>${FEED_EXAMPLES.map(item => vsDual.html(item, { eager:true })).join("")}</div>
      <div class="bf-lock-box">
        <span class="bf-lock-icon" aria-hidden="true">${icon("eyeoff",26)}</span>
        <p class="pg-kicker">Feed · ${feedEsc(fest.name)}</p>
        <h2 id="bf-lock-title">Feed-ul e doar pentru cei <em>care sunt acolo.</em></h2>
        <p>Pozele de la Momentul VibeSync le văd doar participanții cu bilet. ${why==="login" ? "Intră în cont ca să verificăm biletul." : "Contul tău nu are încă un bilet la festival."}</p>
        <div class="bf-lock-actions">${why==="login" ? `<button type="button" class="primary-button" data-action="open-login">${icon("user",15)}Intră în cont</button>` : ""}
          <button type="button" class="${why==="login" ? "secondary-button" : "primary-button"}" data-nav="shop">${icon("ticket",15)}Ia-ți bilet</button></div>
        <ul class="bf-rules"><li>${icon("check",14)} Doar poze făcute pe loc, la festival</li><li>${icon("check",14)} Filtru automat: fără nuditate, fără jigniri</li><li>${icon("check",14)} Oricine poate raporta o postare</li></ul>
      </div>
    </section>
  </div>`;
}
function feedPost(post) {
  const gated = moGated(post);
  const late = post.momentId ? vsMoments.lateText(post.late) : "din galerie";
  const stamp = post.momentId && post.late>=vsMoments.LATE_STAMP ? "Târziu" : "";
  const reactions = post.reactions?.length || 0, comments = post.comments?.length || 0;
  const me = feedUser();
  return `<article class="bf-post${gated ? " is-gated" : ""}">
    <header class="bf-post-head">${vsDual.face(post.author, "is-40")}
      <span class="bf-who"><b>${feedEsc(post.author)}${post.role==="organizer" ? ' <em class="fd-official">Oficial</em>' : ""}</b>
        <small>${feedEsc(stageLabel(post.stage))} · ${vsMoments.time(post.createdAt)} · ${feedEsc(late)}</small></span>
      ${me && post.authorId!==me.uid && !gated ? `<button type="button" class="bf-report" data-feed="report" data-id="${feedEsc(post.id)}" aria-label="Raportează postarea">${icon("alert",15)}</button>` : ""}
    </header>
    <div class="bf-photo" data-feed-open="${feedEsc(post.id)}">${vsDual.html(post, {
      gate: gated ? `${icon("eyeoff",22)}<b>Postează de pe telefon ca să vezi</b>` : "", stamp, alt: post.caption || `Poza lui ${post.author}` })}</div>
    <footer class="bf-post-foot">
      <button type="button" class="bf-chip" data-feed="open" data-id="${feedEsc(post.id)}"${gated ? " disabled" : ""}>${icon("smile",15)}${reactions} ${reactions===1 ? "reacție" : "reacții"}</button>
      <button type="button" class="bf-chip" data-feed="open" data-id="${feedEsc(post.id)}"${gated ? " disabled" : ""}>${icon("mail",15)}${comments} ${comments===1 ? "comentariu" : "comentarii"}</button>
    </footer>
  </article>`;
}
function renderFeed(tabs) {
  const lock = feedLocked();
  if (lock==="loading") { nodes["standalone-content"].innerHTML = `<div class="mm bf">${tabs}<p class="ph-state" role="status"><i class="ph-spin" aria-hidden="true"></i>Verificăm biletul…</p></div>`; return; }
  if (lock) { nodes["standalone-content"].innerHTML = feedLockView(tabs, lock); return; }
  if (!feedState.loaded) loadFeed().then(() => { if (moOnPage()) renderStandalone(); });
  const fest = feedFestival();
  const posts = feedPostsOf(fest.id);
  const days = feedDays(fest, posts);
  const picked = feedPickDay(days, posts);
  feedState.date = picked;
  const people = new Set(posts.map(post => post.authorId)).size;
  const ofDay = picked ? posts.filter(post => feedDate(post)===picked) : [];
  const list = ofDay.filter(post => feedState.stage==="all" || post.stage===feedState.stage);
  const stageOptions = [["all","Toate"], ...Object.entries(stages).map(([id, stage]) => [id, stage.name]), ["other","Alt loc"]];
  const count = id => id==="all" ? ofDay.length : ofDay.filter(post => post.stage===id).length;
  const tone = id => id==="all" ? "#ffffff" : typeof festivalPlaces!=="undefined" && festivalPlaces[id] ? festivalPlaces[id].color : "#a99cba";
  let body;
  if (!feedState.loaded) body = `<p class="ph-state" role="status"><i class="ph-spin" aria-hidden="true"></i>Se încarcă pozele…</p>`;
  else if (feedState.offline) body = `<div class="ph-state is-error" role="alert">${icon("alert",22)}<b>Nu există legătură cu baza de date.</b><span>Pozele apar singure când revine legătura.</span><button type="button" class="secondary-button" data-feed="retry">Încearcă din nou</button></div>`;
  else if (!list.length) body = `<div class="ph-state">${icon("camera",24)}<b>${ofDay.length ? "Nicio poză de la scena aleasă." : picked===feedToday() ? "Încă nicio poză azi." : "Nicio poză în ziua asta."}</b><span>Apar aici la fiecare Moment VibeSync, o dată pe oră.</span></div>`;
  else body = (list.some(moGated) ? `<p class="ph-gate-note" role="note">${icon("eyeoff",18)}<span><b>Pozele momentului de acum se văd după ce postezi și tu</b>, de pe telefon.</span></p>` : "")
    + feedByHour(list).map(([hour, group]) => `<section class="bf-hour" aria-label="Ora ${vsMoments.pad(hour)}:00"><h3>${feedHourTitle(picked, hour, group)}<small>${moPlural(group.length, "poză", "poze")}</small></h3>${group.map(feedPost).join("")}</section>`).join("");
  nodes["standalone-content"].innerHTML = `<div class="mm bf">${tabs}
    <div class="bf-layout">
      <div class="bf-col">
        <header class="bf-top"><p class="pg-kicker">Feed · ${feedEsc(fest.name)}${feedState.loaded && !feedState.offline ? ` · ${posts.length} ${posts.length===1 ? "poză" : "poze"} · ${people} ${people===1 ? "om" : "oameni"}` : ""}</p>
          <h2>Ce se întâmplă <em>acum.</em></h2>${moStrip()}</header>
        <nav class="bf-days" aria-label="Ziua">${days.map(date => { const { weekday, day, month } = vsPeriods.label(date); const future = date>feedToday();
          return `<button type="button" class="bf-day" data-feed="day" data-id="${date}" aria-pressed="${date===picked}"${future ? " disabled" : ""}><small>${weekday}</small><b>${day}</b><small>${month}</small></button>`; }).join("")}</nav>
        <nav class="bf-stages" aria-label="Scena">${stageOptions.map(([id, label]) => `<button type="button" class="bf-stage" data-feed="stage" data-id="${id}" aria-pressed="${feedState.stage===id}" style="--c:${tone(id)}"><i aria-hidden="true"></i>${feedEsc(label)}<small>${count(id)}</small></button>`).join("")}</nav>
        <div class="bf-feed" aria-live="polite">${body}</div>
      </div>
      <aside class="bf-side">
        ${moOrganizer() ? feedComposer() : moPhoneCard()}
        <div class="bf-note"><b>${icon("check",15)} Feed prietenos</b><span>Doar participanții cu bilet văd pozele, iar orice postare se poate raporta. ${feedEsc(vsModeration.credit())}</span></div>
        ${typeof vsWrappedFilm!=="undefined" ? vsWrappedFilm.card({ festival: fest.id, attr: 'data-pg="wrapped"' }) : ""}
      </aside>
    </div>
  </div>`;
}

/* Poza aleasă se micșorează în browser (maxim 1600 px, JPEG), ca să urce repede. */
async function shrinkPhoto(file) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("Poza nu se poate deschide. Încearcă o poză JPG sau PNG.");
  const scale = Math.min(1, 1600/Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width*scale);
  canvas.height = Math.round(bitmap.height*scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", .82);
}

async function feedSend(path, body) {
  const user = feedUser();
  if (!user) { openLogin("in"); return null; }
  const response = await vsApi(path, { method:"POST", headers:{ "Content-Type":"application/json" },
    body: JSON.stringify({ ...body, userId:user.uid, author:user.name, role:user.role }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Nu a mers. Încearcă din nou.");
  return data;
}

function rerenderFeed(focus) {
  if (state.page!=="memories") return;
  renderStandalone();
  if (focus) document.querySelector(focus)?.focus({ preventScroll:true });
}

/* ---------- evenimentele ---------- */
document.addEventListener("input", event => {
  if (event.target.id==="fd-caption") feedState.draft.caption = event.target.value;
});
document.addEventListener("change", async event => {
  const field = event.target;
  if (field.id==="fd-stage") feedState.draft.stage = field.value;
  if (field.id==="fd-file" && field.files[0]) {
    feedState.error = "";
    try { feedState.draft.image = await shrinkPhoto(field.files[0]); }
    catch (problem) { feedState.error = problem.message; }
    rerenderFeed("#fd-caption");
  }
});
document.addEventListener("submit", async event => {
  if (event.target.id!=="fd-composer") return;
  event.preventDefault();
  const draft = feedState.draft;
  if (!draft.image || feedState.sending || !moOrganizer()) return;
  feedState.sending = true;
  feedState.error = "";
  rerenderFeed();
  try {
    const post = await feedSend("/api/memories", { festival:feedFestival().id, image:draft.image, caption:draft.caption, stage:draft.stage, day:festivalModel.today });
    if (post) {
      feedState.posts.unshift(post);
      feedState.draft = { image:"", caption:"", stage:draft.stage };
      feedState.date = feedDate(post);
      feedState.picked = true;
      showToast("Poza oficială e publicată.");
    }
  } catch (problem) { feedState.error = problem.message; }
  feedState.sending = false;
  rerenderFeed();
});

document.addEventListener("click", async event => {
  const photo = event.target.closest("[data-feed-open]");
  if (photo && !event.target.closest("button")) return moOpen(photo.dataset.feedOpen);
  const button = event.target.closest("[data-feed]");
  if (!button) return;
  const { feed, id } = button.dataset;
  if (feed==="day") { feedState.date = id; feedState.picked = true; return rerenderFeed(`.ph-day[data-id="${id}"]`); }
  if (feed==="stage") { feedState.stage = id; return rerenderFeed(`.ph-stages [data-id="${id}"]`); }
  if (feed==="festival") {
    try { localStorage.setItem("vibesync-festival", id); } catch {}
    return location.reload();
  }
  if (feed==="open") return moOpen(id);
  if (feed==="report") {
    if (!confirm("Raportezi postarea asta organizatorilor? (nuditate, jignire, ceva nepotrivit)")) return;
    try { await feedSend(`/api/memories/${id}/report`, { reason:"nepotrivit" }); showToast("Mulțumim. Organizatorii o verifică."); }
    catch (problem) { showToast(problem.message); }
    return;
  }
  if (feed==="photo") return moOpen(id);
  if (feed==="retry") {
    button.disabled = true;
    await loadFeed();
    return rerenderFeed();
  }
});

/* Pozele noi apar singure (la 8 secunde și imediat ce se schimbă ceva în Firestore), dar nu cât scrie organizatorul. */
async function feedRefresh() {
  if (state.page!=="memories" || document.hidden) return;
  const typing = document.activeElement?.matches?.("input, textarea, select");
  if (await loadFeed() && !typing) {
    renderStandalone();
    if (typeof moRefreshOpen==="function") moRefreshOpen();
  }
}
setInterval(feedRefresh, 8000);
let feedLiveTimer = 0;
window.addEventListener("vs-moderation", () => { if (state.page==="memories") renderStandalone(); });
window.addEventListener("vs-pass", () => { if (state.page==="memories") { feedState.loaded = false; renderStandalone(); } });
window.addEventListener("vs-live", event => {
  if (event.detail?.name!=="memories") return;
  clearTimeout(feedLiveTimer);
  feedLiveTimer = setTimeout(feedRefresh, 350);
});
