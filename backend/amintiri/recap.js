"use strict";

/* Recapul tău de festival (ca un „Wrapped”): din pozele tale de la un festival, calculează ce povestește recapul:
   câte momente ai prins și câte la timp, cea mai lungă serie, scena ta, ora ta, poza cu cele mai multe reacții,
   reacțiile și comentariile primite și un titlu („Mereu la timp”, „Pasăre de noapte”…).
   Funcții pure: le folosesc telefonul (Amintirile mele), site-ul (Ce ai făcut) și testele (backend/teste/recap.test.cjs).
   Povestea pe tot ecranul și imaginea de distribuit sunt în recap-poveste.js. */
const vsRecap = (() => {
  const T = typeof vsMoments !== "undefined" ? vsMoments : require("./momente.js");
  const P = typeof vsPeriods !== "undefined" ? vsPeriods : require("./perioade.js");

  /* Cea mai lungă serie: momente automate prinse în ore consecutive (auto-AAAA-LL-ZZ-HH). */
  function bestStreak(momentIds) {
    const hours = [...new Set(momentIds)].map(id => /^auto-(\d{4})-(\d{2})-(\d{2})-(\d{2})$/.exec(String(id || "")))
      .filter(Boolean).map(([, y, m, d, h]) => Date.UTC(+y, m - 1, +d, +h) / 3600000).sort((a, b) => a - b);
    let best = 0, run = 0;
    hours.forEach((hour, index) => {
      run = index && hour === hours[index - 1] + 1 ? run + 1 : 1;
      best = Math.max(best, run);
    });
    return best;
  }

  /* Titlul recapului: primul care se potrivește, în ordinea asta. */
  const TITLES = [
    { id: "punctual", emoji: "⚡", name: "Mereu la timp", text: "Ai ridicat telefonul primul, de fiecare dată.",
      test: r => r.moments >= 3 && r.onTimePct >= 80 },
    { id: "night", emoji: "🌙", name: "Pasăre de noapte", text: "Cele mai bune poze ale tale au fost după miezul nopții.",
      test: r => r.topHour !== null && (r.topHour >= 23 || r.topHour < 5) },
    { id: "explorer", emoji: "🧭", name: "Exploratorul scenelor", text: "N-ai stat locului: ai prins festivalul din toate unghiurile.",
      test: r => r.stagesVisited >= 4 },
    { id: "star", emoji: "⭐", name: "Starul gașcăi", text: "Pozele tale au strâns cele mai multe reacții.",
      test: r => r.reactions >= 10 },
    { id: "streak", emoji: "🔥", name: "Nu ratezi nimic", text: "Ai ținut seria vie oră după oră.",
      test: r => r.bestStreak >= 3 },
    { id: "soul", emoji: "🎶", name: "Suflet de festival", text: "Ai fost acolo și ai păstrat totul.", test: () => true },
  ];

  /* posts: toate postările (ale tuturor, ca din /api/memories); uid: al tău; festival: "beach_please" | "nibiru";
     saved: câte concerte ai salvat în program; stages: { id: { name } }. */
  function build({ posts = [], uid = "", name = "", festival = P.DEFAULT, saved = 0, stages = {} } = {}) {
    const fest = P.get(festival);
    const mine = posts.filter(post => post && post.authorId === uid && !post.pending
      && P.ofPost(post, T.hourOf(post).date) === fest.id);
    const moments = mine.filter(post => post.momentId);
    const onTime = moments.filter(post => !post.late).length;
    const perStage = new Map(), perHour = Array(24).fill(0), days = new Set();
    for (const post of mine) {
      const { date, hour } = T.hourOf(post);
      days.add(date);
      perHour[hour] += 1;
      if (post.stage && post.stage !== "other") perStage.set(post.stage, (perStage.get(post.stage) || 0) + 1);
    }
    const [topStageId, topStageCount] = [...perStage].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0] || ["", 0];
    const peak = Math.max(...perHour);
    const topHour = peak ? perHour.indexOf(peak) : null;
    const reactionsOf = post => (post.reactions || []).filter(item => item.uid !== uid).length;
    const commentsOf = post => (post.comments || []).filter(item => item.authorId !== uid).length;
    const topPost = [...mine].sort((a, b) => reactionsOf(b) + commentsOf(b) - reactionsOf(a) - commentsOf(a)
      || String(b.createdAt).localeCompare(String(a.createdAt)))[0] || null;
    const recap = {
      festival: fest.id, festivalName: fest.name, name: String(name || "").trim(),
      year: (mine.map(post => T.hourOf(post).date).sort()[0] || new Date().toISOString()).slice(0, 4),
      total: mine.length, moments: moments.length, onTime, late: moments.length - onTime,
      onTimePct: moments.length ? Math.round(onTime / moments.length * 100) : 0,
      bestStreak: bestStreak(moments.map(post => post.momentId)),
      days: days.size, perHour, topHour,
      topStage: topStageId ? { id: topStageId, name: stages[topStageId]?.name || topStageId, count: topStageCount } : null,
      stagesVisited: perStage.size,
      reactions: mine.reduce((sum, post) => sum + reactionsOf(post), 0),
      comments: mine.reduce((sum, post) => sum + commentsOf(post), 0),
      topPost: topPost && { id: topPost.id, photo: topPost.photo, selfie: topPost.selfie || "", caption: topPost.caption || "",
        reactions: reactionsOf(topPost), comments: commentsOf(topPost), createdAt: topPost.createdAt, stage: topPost.stage },
      saved: Number(saved) || 0,
    };
    const title = TITLES.find(item => item.test(recap));
    recap.title = { id: title.id, emoji: title.emoji, name: title.name, text: title.text };
    recap.empty = recap.total === 0;
    return recap;
  }

  const hourText = hour => hour === null ? "" : `${T.pad(hour)}:00`;

  return { build, bestStreak, hourText, TITLES };
})();

if (typeof module !== "undefined") module.exports = vsRecap;
