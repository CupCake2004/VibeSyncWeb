"use strict";

/* Feed prietenos (Amintiri): înainte să plece o poză sau un comentariu, se verifică aici.
   - Pozele: NSFWJS, un model antrenat să recunoască nuditatea (clasele Porn, Hentai, Sexy), rulat în browser cu
     TensorFlow.js, pe un fir separat (moderare-lucrator.js). Poza nu pleacă nicăieri ca să fie verificată. Ce iese peste prag nu se mai postează.
   - Textul (comentariile): o listă de înjurături, jigniri și cuvinte de ură, în română și engleză. Aceeași listă e și în
     regulile bazei de date (firestore.rules → cleanText), deci nu se poate ocoli din afara aplicației.
   - Ce scapă totuși: oricine cu bilet poate raporta o postare (Raportează); organizatorul o vede în pagina Organizator
     → Implicare și o șterge.
   Modelul (≈ 3 MB) se încarcă o singură dată, la prima poză. Fără internet spre CDN, poza trece (și rămâne raportarea). */
window.vsModeration = (() => {
  const BLOCK = { Porn: 0.55, Hentai: 0.55, Sexy: 0.8 };
  /* Aceeași listă ca în firestore.rules (cleanText). Cuvintele se caută oriunde în text, fără diacritice și litere mari. */
  const WORDS = /(pul[aăe]|pizd|muie|futu|fute|cur[vw]|ta[cț]a|morții|mortii|sugi|labagi|bulang|handicapat|țigan|tigan|jidan|poponar|bozgor|fuck|shit|bitch|cunt|nigg|fag|whore|slut|retard|kill yourself|kys|cioroi|ciori|cioar[aă]|bozgori|jidov|1488|14\/88|sieg heil|heil hitler|white power|white pride|kkk|nazi|hitler|卐|卍|ϟϟ|🖕|negroid|nigga|chink|gypsy scum|subuman)/i;
  const SIZE = 224, LIMIT = 25000, IDLE = 60000;

  /* Modelul rulează într-un Web Worker (moderare-lucrator.js), ca pagina să rămână liberă cât se verifică poza. */
  const here = document.currentScript?.src || new URL("../backend/amintiri/moderare.js", location.href).href;
  let worker = null, count = 0, idle = 0;
  const waiting = new Map();
  function stop(reason = "oprit") {
    worker?.terminate(); worker = null;
    for (const { reject } of waiting.values()) reject(new Error(reason));
    waiting.clear();
  }
  function ask(image = null) {
    clearTimeout(idle);
    if (!worker) {
      worker = new Worker(new URL("moderare-lucrator.js", here));
      worker.onmessage = ({ data }) => {
        const task = waiting.get(data.id);
        waiting.delete(data.id);
        if (data.error) task?.reject(new Error(data.error)); else task?.resolve(data.scores);
        /* Un minut fără poze: eliberăm memoria telefonului. */
        if (!waiting.size) { clearTimeout(idle); idle = setTimeout(stop, IDLE); }
      };
      worker.onerror = () => stop("model indisponibil");
    }
    const id = ++count;
    return new Promise((resolve, reject) => { waiting.set(id, { resolve, reject }); worker.postMessage({ id, image }); });
  }

  function text(value) {
    const clean = String(value || "").toLowerCase();
    return WORDS.test(clean) ? { ok: false, reason: "Comentariul are cuvinte jignitoare. Feed-ul VibeSync e prietenos: scrie-l altfel." } : { ok: true };
  }

  async function image(dataUrl) {
    if (!dataUrl) return { ok: true };
    let scores;
    try {
      const img = new Image();
      img.src = dataUrl;
      await img.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: SIZE, height: SIZE });
      const g = canvas.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, SIZE, SIZE);
      scores = await Promise.race([ask(g.getImageData(0, 0, SIZE, SIZE)),
        new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), LIMIT))]);
    } catch { return { ok: true, unchecked: true }; }
    const hit = Object.entries(BLOCK).find(([name, limit]) => (scores[name] || 0) >= limit);
    return hit ? { ok: false, reason: "Poza nu poate fi postată: pare să conțină nuditate. Feed-ul VibeSync e pentru toată lumea.", scores } : { ok: true, scores };
  }

  async function images(list) {
    for (const item of list.filter(Boolean)) {
      const result = await image(item);
      if (!result.ok) return result;
    }
    return { ok: true };
  }

  /* Modelul începe să se încarce pe fundal când deschizi camera, ca verificarea să fie rapidă la postare. */
  const warm = () => { try { ask().catch(() => {}); } catch { /* fără Web Worker */ } };
  /* Filtrul de pe server (backend/functions/src/moderare.js) e pornit? status/moderation îl ține serverul, deci mențiunea
     „Moderat cu Sightengine” apare doar cât verificarea chiar merge. */
  let server = null, asked = null;
  function status() {
    asked ||= (async () => {
      const lib = window.vsApi.lib;
      await lib.start();
      const { doc, getDoc } = lib.fb.store;
      const snap = await getDoc(doc(lib.fb.db, "status", "moderation"));
      server = snap.exists() ? snap.data() : { on: false };
      if (server.on) window.dispatchEvent(new CustomEvent("vs-moderation"));
    })().catch(() => { asked = null; });
    return server;
  }
  /* Rândul de sub feed. */
  const credit = () => {
    const state = status();
    return state?.on ? "Feed prietenos: pozele și comentariile sunt verificate automat, ca să nu apară nuditate, violență, simboluri de ură sau jigniri."
      : "Feed prietenos: pozele și comentariile sunt verificate automat, ca să nu apară nuditate sau jigniri.";
  };
  return { text, image, images, warm, WORDS, status, credit };
})();
