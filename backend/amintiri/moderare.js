"use strict";

/* Feed prietenos (Amintiri): înainte să plece o poză sau un comentariu, se verifică aici.
   - Pozele: NSFWJS, un model antrenat să recunoască nuditatea (clasele Porn, Hentai, Sexy), rulat în browser cu
     TensorFlow.js. Poza nu pleacă nicăieri ca să fie verificată. Ce iese peste prag nu se mai postează.
   - Textul (comentariile): o listă de înjurături, jigniri și cuvinte de ură, în română și engleză. Aceeași listă e și în
     regulile bazei de date (firestore.rules → cleanText), deci nu se poate ocoli din afara aplicației.
   - Ce scapă totuși: oricine cu bilet poate raporta o postare (Raportează); organizatorul o vede în pagina Organizator
     → Implicare și o șterge.
   Modelul (≈ 3 MB) se încarcă o singură dată, la prima poză. Fără internet spre CDN, poza trece (și rămâne raportarea). */
window.vsModeration = (() => {
  const TF = "https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js";
  const NSFW = "https://cdn.jsdelivr.net/npm/nsfwjs@2.4.2/dist/nsfwjs.min.js";
  const MODEL = "https://cdn.jsdelivr.net/gh/infinitered/nsfwjs@master/models/mobilenet_v2/";
  const BLOCK = { Porn: 0.55, Hentai: 0.55, Sexy: 0.8 };
  /* Aceeași listă ca în firestore.rules (cleanText). Cuvintele se caută oriunde în text, fără diacritice și litere mari. */
  const WORDS = /(pul[aăe]|pizd|muie|futu|fute|cur[vw]|ta[cț]a|morții|mortii|sugi|labagi|bulang|handicapat|țigan|tigan|jidan|poponar|bozgor|fuck|shit|bitch|cunt|nigg|fag|whore|slut|retard|kill yourself|kys|cioroi|ciori|cioar[aă]|bozgori|jidov|1488|14\/88|sieg heil|heil hitler|white power|white pride|kkk|nazi|hitler|卐|卍|ϟϟ|🖕|negroid|nigga|chink|gypsy scum|subuman)/i;
  let model = null;

  function load(src) {
    return new Promise((resolve, reject) => {
      if (document.querySelector(`script[src="${src}"]`)) return resolve();
      const script = Object.assign(document.createElement("script"), { src, async: true, crossOrigin: "anonymous" });
      script.onload = resolve; script.onerror = () => reject(new Error("model indisponibil"));
      document.head.append(script);
    });
  }
  async function ready() {
    if (model) return model;
    /* Adresa implicită a modelului (pe S3) nu mai răspunde: îl luăm din depozitul NSFWJS, prin CDN. */
    model = (async () => { await load(TF); await load(NSFW); return window.nsfwjs.load(MODEL, { size: 224 }); })();
    model.catch(() => { model = null; });
    return model;
  }

  function text(value) {
    const clean = String(value || "").toLowerCase();
    return WORDS.test(clean) ? { ok: false, reason: "Comentariul are cuvinte jignitoare. Feed-ul VibeSync e prietenos: scrie-l altfel." } : { ok: true };
  }

  async function image(dataUrl) {
    if (!dataUrl) return { ok: true };
    let net;
    try { net = await Promise.race([ready(), new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 15000))]); }
    catch { return { ok: true, unchecked: true }; }
    const img = new Image();
    img.src = dataUrl;
    try { await img.decode(); } catch { return { ok: true, unchecked: true }; }
    const scores = Object.fromEntries((await net.classify(img)).map(item => [item.className, item.probability]));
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
  const warm = () => { ready().catch(() => {}); };
  return { text, image, images, warm, WORDS };
})();
