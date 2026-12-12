"use strict";

/* Starea aplicației web: datele festivalului (festival.js), starea salvată în browser, datele live din Firebase,
   elementele paginii (nodes) și ajutoarele folosite peste tot (button, statusPill, conditions, allShows…). Se încarcă primul. */

let clock = festivalModel.clock;
if (festivalModel.realTime) window.addEventListener("vs-clock", () => { clock = festivalModel.clock; });   /* ora reală, pe telefon */
const {stages,zones,tickets,surprise:surpriseShow,minutes,timeAt,crowdLevel} = festivalModel;

const storageKey = "vibesync-festival-demo-v1";

function demoDefaults() {
  return {
    ticket:"general",saved:new Set(["luna"]),read:new Set(),updates:{},changes:[],accepted:[],
    route:null,sos:"",sosAid:"",surprise:"",demand:"normal",crowd:false,claims:{},sosReport:null,
  };
}

function loadDemo() {
  const defaults = demoDefaults();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !tickets[saved.ticket] || !Array.isArray(saved.saved) || !Array.isArray(saved.changes)
      || !Array.isArray(saved.read) || !Array.isArray(saved.accepted)) return defaults;
    return {...defaults,...saved,saved:new Set(saved.saved),read:new Set(saved.read)};
  } catch {
    return defaults;
  }
}

const state = {
  ...loadDemo(),
  role: "participant", page: "map", entry: true, selected: "", panel: "overview", mode: "3d",
  perspective: "gold", filter: "all", sosPicking: false,
  organizerShow: "luna", variant: 0, variants: [], tour: false, tourIndex: 0, offer: "credit", archiveDay: festivalModel.today,
  previewRoute: null, quoteType: "general", quoteQuantity: 1,
};

/* Date live din Firebase (api.js): concertul-surpriză trimis de organizator și Pulsul festivalului (scene active,
   concerte în seara asta, ocuparea zonelor). Până vin datele (sau fără legătură), pagina folosește estimările din festival.js. */
const live = { surprise:null, pulse:null, loaded:false, offline:false };

const liveSurprise = () => live.surprise;

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

function persistDemo() {
  const snapshot = Object.fromEntries(Object.keys(demoDefaults()).map(key=>[key,state[key] instanceof Set ? [...state[key]] : state[key]]));
  try { localStorage.setItem(storageKey,JSON.stringify(snapshot)); }
  catch { /* The current tab still keeps the demo when storage is unavailable. */ }
}

const nodes = Object.fromEntries([
  "navigation", "account-control", "intro", "workspace", "map-title",
  "festival-entry", "entry-details", "festival-story", "festival-interlude",
  "festival-links", "festival-pulse", "festival-numbers", "festival-footer",
  "story-content", "pulse-content", "numbers-content",
  "map-viewport", "map-markers", "map-tools", "view-caption", "map-alert", "map-instruction", "mobile-sos",
  "map-legend", "map-tour", "tour-scroll", "tour-stop", "detail-panel", "live-panel", "secondary-content", "standalone-content", "dialog", "toast",
].map(id=>[id,document.getElementById(id)]));

const money = value => new Intl.NumberFormat("ro-RO").format(value) + " lei";

const count = value => new Intl.NumberFormat("ro-RO").format(value);

const allShows = () => festivalModel.showsWith(state.updates,liveSurprise());

const showById = id => allShows().find(show=>show.id===id);

/* Ocuparea zonelor: valoarea live din Firestore când există, altfel estimarea demo (cu fluxul ales de organizator). */
const conditions = () => Object.fromEntries(Object.entries(zones).map(([id,zone])=>{
  const measured = live.pulse?.zones?.[id];
  const crowd = measured && measured.source!=="estimare" ? measured.crowd
    : zone.crowd+(state.demand==="peak" ? 14 : state.demand==="light" ? -25 : 0);
  return [id,{...zone,crowd:Math.max(0,Math.min(100,crowd))}];
}));

const statusNames = { live:"În desfășurare", upcoming:"Urmează", late:"Decalat", moved:"Mutat", cancelled:"Anulat", finished:"Încheiat" };

const button = (action,label,style="primary-button",symbol="",value="") =>
  `<button type="button" class="${style}" data-action="${action}"${value ? ` data-value="${value}"` : ""}>${symbol ? icon(symbol,16) : ""}${label}</button>`;

const statusPill = (type,label = statusNames[type]) => `<span class="status ${type}">${label}</span>`;

const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
