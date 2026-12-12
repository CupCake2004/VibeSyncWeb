"use strict";

/* Impactul VibeSync în cifre: cât conținut și câtă implicare produce publicul, pe momente, pe scene și pe artiști.
   Funcții pure (fără pagină, fără Firebase): le folosesc pagina Impact a organizatorului (backend/impact/impact.js) și
   testele din backend/teste/impact.test.cjs. Primesc postările așa cum le dă /api/memories (amintiri-api.js → publicPost):
   { authorId, stage, day, momentId, late, createdAt, reactions:[{uid}], comments:[{authorId}], likes:[uid] }. */
const vsImpact = (() => {
  const reactionsOf = post => post.reactions || [];
  const commentsOf = post => post.comments || [];
  const likesOf = post => post.likes || [];
  /* O interacțiune = o reacție FaceMoji, un comentariu sau un like. */
  const interactions = post => reactionsOf(post).length + commentsOf(post).length + likesOf(post).length;
  const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
  const pct = (part, whole) => whole ? Math.round(part * 100 / whole) : 0;
  const one = value => Math.round(value * 10) / 10;
  const byInteractions = (a, b) => interactions(b) - interactions(a) || String(b.createdAt).localeCompare(String(a.createdAt));

  /* Toți oamenii care au făcut ceva: au postat, au reacționat, au comentat sau au dat like. */
  function engagedPeople(posts) {
    const people = new Set();
    for (const post of posts) {
      if (post.authorId) people.add(post.authorId);
      reactionsOf(post).forEach(item => item.uid && people.add(item.uid));
      commentsOf(post).forEach(item => item.authorId && people.add(item.authorId));
      likesOf(post).forEach(uid => uid && people.add(uid));
    }
    return people.size;
  }

  /* Totalul: pozele, câți oameni au postat și câți au interacționat, câte poze au venit la Momentul VibeSync și cât
     la sută dintre ele în cele 2 minute, interacțiunile (și media pe poză). */
  function summary(posts) {
    const atMoment = posts.filter(post => post.momentId);
    const onTime = atMoment.filter(post => !post.late);
    const total = sum(posts, interactions);
    return {
      posts: posts.length,
      people: new Set(posts.map(post => post.authorId)).size,
      engaged: engagedPeople(posts),
      atMoment: atMoment.length,
      moments: new Set(atMoment.map(post => post.momentId)).size,
      onTime: pct(onTime.length, atMoment.length),
      interactions: total,
      reactions: sum(posts, post => reactionsOf(post).length),
      comments: sum(posts, post => commentsOf(post).length),
      likes: sum(posts, post => likesOf(post).length),
      perPost: posts.length ? one(total / posts.length) : 0,
    };
  }

  /* Fiecare Moment VibeSync care are poze: câte, de la câți oameni, cât la sută la timp, câte interacțiuni.
     Cel mai recent primul (după prima poză a momentului). */
  function byMoment(posts) {
    const groups = new Map();
    for (const post of posts) {
      if (!post.momentId) continue;
      if (!groups.has(post.momentId)) groups.set(post.momentId, []);
      groups.get(post.momentId).push(post);
    }
    return [...groups].map(([id, list]) => ({
      id,
      at: list.map(post => String(post.createdAt)).sort()[0],
      posts: list.length,
      people: new Set(list.map(post => post.authorId)).size,
      onTime: pct(list.filter(post => !post.late).length, list.length),
      interactions: sum(list, interactions),
    })).sort((a, b) => b.at.localeCompare(a.at));
  }

  /* Fiecare scenă: poze, interacțiuni și partea ei din toate pozele. Scenele fără poze apar și ele, cu zero; locurile
     care nu sunt scene („other”) apar la sfârșit, doar dacă au poze. */
  function byStage(posts, stageIds) {
    const extra = [...new Set(posts.map(post => post.stage || "other"))].filter(id => !stageIds.includes(id));
    return [...stageIds, ...extra].map(id => {
      const list = posts.filter(post => (post.stage || "other") === id);
      return { stage: id, posts: list.length, people: new Set(list.map(post => post.authorId)).size,
        interactions: sum(list, interactions), share: pct(list.length, posts.length) };
    });
  }

  /* Raportul unui artist: cererea (salvările în program), publicul din zona scenei (ocuparea cea mai mare), pozele
     făcute din fața scenei în ziua concertului, oamenii și interacțiunile lor, plus cele mai apreciate 3 poze.
     În prototip pozele se leagă de scenă și de zi; în festival se filtrează și pe ora setului. */
  function artistReport(show, posts, { crowd = 0, day = "" } = {}) {
    const list = posts.filter(post => post.stage === show.stage && (!day || !post.day || post.day === day));
    return {
      id: show.id, name: show.name, stage: show.stage, start: show.start, end: show.end, genre: show.genre || "",
      saves: show.saves || 0, crowd, posts: list.length, people: new Set(list.map(post => post.authorId)).size,
      interactions: sum(list, interactions), top: [...list].sort(byInteractions).slice(0, 3),
    };
  }

  /* Textul raportului, gata de trimis artistului, managementului lui sau unui partener (butonul „Copiază”). */
  function reportText(report, { stageName = report.stage, festival = "festival", dayLabel = "" } = {}) {
    const n = value => new Intl.NumberFormat("ro-RO").format(value);
    return [
      `${report.name} · ${festival}`,
      `${stageName} · ${dayLabel ? dayLabel + ", " : ""}${report.start}–${report.end}${report.genre ? " · " + report.genre : ""}`,
      "",
      `• ${n(report.saves)} oameni și-au salvat concertul în programul lor VibeSync`,
      `• ${report.crowd}% ocupare maximă în zona scenei`,
      `• ${n(report.posts)} poze din public făcute din fața scenei, de la ${n(report.people)} ${report.people === 1 ? "om" : "oameni"}`,
      `• ${n(report.interactions)} interacțiuni (reacții FaceMoji, comentarii, like-uri) la aceste poze`,
      "",
      "Pozele din public pot fi distribuite cu acordul autorilor. Generat de VibeSync.",
    ].join("\n");
  }

  return { interactions, engagedPeople, summary, byMoment, byStage, artistReport, reportText, pct };
})();

if (typeof module !== "undefined") module.exports = vsImpact;
