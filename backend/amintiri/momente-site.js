"use strict";

/* Momentul VibeSync pe site (calculator): DOAR PRIVIT. Pozele se fac pe telefon; aici se văd în „Pozele festivalului”
   (memories-feed.js). Fișierul ține:
     - starea momentului (live cu secundele, sau când vine următorul), din /api/moment, ca pe telefon;
     - poarta: pozele momentului de acum stau blurate până postezi și tu de pe telefon (organizatorul le vede pe toate);
     - poza mare (moOpen): poza dublă, reacțiile și comentariile, fără butoane de reacție sau comentariu;
     - organizatorul: șterge o postare (moderare) din poza mare;
     - codul QR care deschide camera pe telefon (mobile.html#moment).
   Stilul: frontend/amintiri/momente.css. */
const moState = { moment: null, next: null, offset: 0, loaded: false, lastAuto: "" };
const MT = vsMoments;
let moLightbox = "", moQr = ["", ""];

const moNow = () => Date.now() + moState.offset;
const moUser = () => window.vsAuth?.user || null;
const moEsc = value => vsDual.esc(value);
const moOrganizer = () => moUser()?.role === "organizer";
const moPosted = id => { const me = moUser(); return Boolean(me) && feedState.posts.some(post => post.authorId === me.uid && post.momentId === id); };
const moLeft = () => moState.moment?.active ? Math.max(0, Math.round((Date.parse(moState.moment.deadline) - moNow()) / 1000)) : 0;
/* Poarta: pozele momentului curent, ale altora, până postezi și tu (de pe telefon). */
const moGated = post => {
  const moment = moState.moment;
  return Boolean(moment && post.momentId === moment.id && !moOrganizer() && post.authorId !== moUser()?.uid && !moPosted(moment.id));
};
const moPlural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

/* ---------- datele ---------- */
/* Fără legătură cu Firebase, momentele automate se calculează tot aici: sunt aceleași pe orice dispozitiv. */
function moLocal() {
  const now = Date.now(), auto = MT.latestAuto(now);
  return { moment: { ...auto, active: now < Date.parse(auto.deadline) }, next: MT.nextWindow(now), serverNow: new Date(now).toISOString() };
}
/* Întoarce true dacă s-a schimbat momentul (alt moment, sau a început / s-a terminat). */
async function moLoad() {
  let data;
  try {
    const response = await vsApi("/api/moment", { cache: "no-store" });
    data = response.ok ? await response.json() : moLocal();
  } catch { data = moLocal(); }
  moState.offset = Date.parse(data.serverNow) - Date.now() || 0;
  const before = moState.moment;
  Object.assign(moState, { moment: data.moment || null, next: data.next || null, loaded: true, lastAuto: MT.latestAuto(moNow()).id });
  return before?.id !== moState.moment?.id || before?.active !== moState.moment?.active;
}
const moOnPage = () => state.page === "memories" && pageState.memView === "feed";
function moRerender() {
  if (!moOnPage()) return;
  const typing = document.activeElement?.matches?.("input, textarea, select") && !nodes.dialog.contains(document.activeElement);
  if (!typing) renderStandalone();
}

/* ---------- ce arată pagina Pozele despre moment ---------- */
/* Rândul de sus: momentul live (cu secundele) sau când vine următorul. Doar la festivalul din perioada de acum. */
function moStrip() {
  if (!moState.loaded) { moLoad().then(changed => { if (changed) moRerender(); }); return ""; }
  const moment = moState.moment;
  const count = moment ? feedState.posts.filter(post => post.momentId === moment.id).length : 0;
  if (moment?.active) {
    const text = moOrganizer() ? `Toți participanții au primit alerta · ${moPlural(count, "poză", "poze")} până acum`
      : moPosted(moment.id) ? "Ai postat. Acum vezi toate pozele momentului."
      : "Postează de pe telefon: pozele momentului se deblochează aici după ce postezi.";
    return `<p class="mo-strip is-live" role="status"><i class="mo-dot" aria-hidden="true"></i><b>Momentul VibeSync e acum</b>
      <span class="mo-count" data-mo-countdown>${MT.clock(moLeft())}</span><span>${text}</span></p>`;
  }
  const next = MT.nextText(moState.next, moNow());
  return next ? `<p class="mo-strip">${icon("bolt", 15)}<span>Următorul Moment VibeSync: <b>${moEsc(next)}</b>, la un minut surpriză.</span></p>` : "";
}
/* Codul QR spre camera de pe telefon (se calculează o singură dată, adresa nu se schimbă cât stai pe pagină). */
function moQrFor(url) {
  if (moQr[0] !== url) moQr = [url, vsQR.svg(url, { label: "Cod QR: deschide camera VibeSync pe telefon" })];
  return moQr[1];
}
function moPhoneCard() {
  const url = new URL("mobile.html#moment", location.href);
  return `<figure class="mo-phone">
    ${moQrFor(url.href)}
    <figcaption><b>Pozează de pe telefon</b><span>Scanează codul la Momentul VibeSync.</span></figcaption>
  </figure>`;
}

/* ---------- poza mare: reacțiile (cine, cu ce), butoanele de reacție și comentariile de citit ---------- */
function moOpen(id) {
  const post = feedState.posts.find(item => item.id === id);
  if (!post) return;
  if (moGated(post)) return showToast("Postează și tu la moment, de pe telefon, ca să vezi pozele lui.");
  moLightbox = id;
  const me = moUser();
  const stamp = post.momentId && post.late >= MT.LATE_STAMP ? "Târziu" : "";
  const kicker = `${MT.day(post.createdAt, { weekday: "long", day: "numeric", month: "long" })} · ${MT.time(post.createdAt)} · ${stageLabel(post.stage)}`;
  const reactions = post.reactions || [];
  const comments = post.comments || [];
  const html = `<div class="mo-lb">
    <div class="mo-lb-photo">${vsDual.html(post, { eager: true, stamp, alt: post.caption || `Poza lui ${post.author}`,
      quick: { mine: me ? reactions.find(reaction => reaction.uid === me.uid)?.kind || "" : "", attrs: kind => `data-mo="react" data-id="${moEsc(post.id)}" data-kind="${kind}"` } })}</div>
    <div class="mo-lb-side">
      <p class="mo-lb-meta">${post.momentId ? `⚡ Momentul VibeSync · ${moEsc(MT.lateText(post.late))}` : "Amintire din galerie"}</p>
      ${post.caption ? `<p class="mo-lb-caption">${moEsc(post.caption)}</p>` : ""}
      <section class="mo-lb-block" aria-label="Reacții">
        <h3>Reacții <small>${reactions.length}</small></h3>
        ${reactions.length ? `<ul class="mo-faces">${reactions.map(reaction => `<li>${vsDual.face(reaction.name, "is-32")}<span>${moEsc(reaction.name)}</span><i aria-label="a reacționat cu">${vsDual.emoji(reaction.kind)}</i></li>`).join("")}</ul>`
          : '<p class="mo-hint">Încă nicio reacție.</p>'}
      </section>
      <section class="mo-lb-block" aria-label="Comentarii">
        <h3>Comentarii <small>${comments.length}</small></h3>
        ${comments.length ? `<ul class="mo-comments">${comments.map(comment => `<li>${vsDual.face(comment.author, "is-32")}<p><b>${moEsc(comment.author)}${comment.role === "organizer" ? ' <em class="fd-official">Oficial</em>' : ""}</b> <small>${comment.at ? MT.ago(comment.at, moNow()) : ""}</small><br>${moEsc(comment.text)}</p></li>`).join("")}</ul>`
          : '<p class="mo-hint">Încă niciun comentariu.</p>'}
      </section>
      <p class="mo-hint mo-hint-phone">${icon("camera", 14)} De pe laptop poți reacționa. Pozele și comentariile se fac de pe telefon.</p>
      ${me?.role === "organizer" ? `<button type="button" class="text-button mo-delete" data-mo="delete" data-id="${moEsc(post.id)}">Șterge postarea</button>` : ""}
    </div>
  </div>`;
  openDialog(moEsc(kicker), moEsc(post.author), html, true);
}
/* Poza mare deschisă se reîmprospătează când vin reacții sau comentarii noi. */
function moRefreshOpen() {
  if (moLightbox && nodes.dialog.open && nodes.dialog.querySelector(".mo-lb")) moOpen(moLightbox);
}

/* ---------- reacția de pe laptop: aceeași rută ca pe telefon; a doua apăsare pe același emoji o scoate ---------- */
async function moReact(id, kind) {
  const me = moUser(), post = feedState.posts.find(item => item.id === id);
  if (!post) return;
  if (!me) return showToast("Intră în cont ca să reacționezi.");
  const before = post.reactions || [];
  if (before.find(reaction => reaction.uid === me.uid)?.kind === kind) kind = "";
  const others = before.filter(reaction => reaction.uid !== me.uid);
  post.reactions = kind ? [...others, { uid: me.uid, kind, name: me.name, at: new Date().toISOString() }] : others;
  moRefreshOpen();
  try {
    const next = await feedSend(`/api/memories/${id}/react`, { kind });
    if (next?.reactions) { post.reactions = next.reactions; moRefreshOpen(); }
  } catch (problem) { post.reactions = before; moRefreshOpen(); showToast(feedEsc(problem.message)); }
}

/* ---------- organizatorul șterge o postare ---------- */
async function moDelete(id) {
  if (!confirm("Ștergi postarea? Poza se șterge definitiv.")) return;
  try {
    const done = await feedSend(`/api/memories/${id}/delete`, {});
    if (done) {
      feedState.posts = feedState.posts.filter(item => item.id !== id);
      nodes.dialog.close();
      renderStandalone();
      showToast("Postarea a fost ștearsă.");
    }
  } catch (problem) { showToast(feedEsc(problem.message)); }
}

/* ---------- evenimentele ---------- */
document.addEventListener("click", event => {
  const target = event.target.closest?.("[data-mo]");
  if (target?.dataset.mo === "delete") moDelete(target.dataset.id);
  if (target?.dataset.mo === "react") moReact(target.dataset.id, target.dataset.kind);
});
nodes.dialog.addEventListener("close", () => { moLightbox = ""; });

/* Secundele merg fără să redeseneze pagina; momentul nou (din oră în oră) se prinde la secundă. */
setInterval(async () => {
  const left = moLeft();
  document.querySelectorAll("[data-mo-countdown]").forEach(element => { element.textContent = MT.clock(left); });
  if (moState.moment?.active && left === 0) { moState.moment.active = false; moRerender(); }
  if (moState.lastAuto && MT.latestAuto(moNow()).id !== moState.lastAuto && await moLoad()) moRerender();
}, 1000);
setInterval(async () => { if (!document.hidden && moOnPage() && await moLoad()) moRerender(); }, 15000);
window.addEventListener("vs-live", event => {
  if (event.detail?.name === "moments") moLoad().then(changed => { if (changed) moRerender(); });
});

/* index.html#moment (codul QR deschis pe un ecran lat): direct la Pozele festivalului, și la încărcare, și când se
   schimbă doar #moment din adresă. */
function moFromLink() {
  if (location.hash !== "#moment") return;
  history.replaceState(null, "", location.pathname + location.search);
  pageState.memView = "feed";
  if (typeof switchPage === "function") switchPage("memories");
}
window.addEventListener("load", moFromLink);
window.addEventListener("hashchange", moFromLink);
