"use strict";

/* Jurnalul drumului tău, doar pe telefonul tău (localStorage, nu pleacă nicăieri): de fiecare dată când apeși
   „Sunt aici” pe hartă se scrie locul și ora; alertele „M-am pierdut de gașcă” (ale tale și ale prietenilor) se țin
   ca să apară în Wrapped („aici v-ați pierdut”). Prietenii din gașcă văd traseul tău doar cât îți arăți locul
   (backend/gasca/gasca-api.js, câmpul trail). Wrapped-ul îl citește cu vsWrappedLog.read(). */
window.vsWrappedLog = (() => {
  const KEY = "vibesync-drum-v1", MAX = 1500, MAX_EVENTS = 200;
  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      return { here: Array.isArray(value?.here) ? value.here : [], events: Array.isArray(value?.events) ? value.events : [] };
    } catch { return { here: [], events: [] }; }
  }
  function write(log) {
    try { localStorage.setItem(KEY, JSON.stringify({ here: log.here.slice(-MAX), events: log.events.slice(-MAX_EVENTS) })); } catch {}
  }
  /* Doar în zilele biletului (backend/bilete/permis.js → vsPass.recording). */
  const festival = () => { try { return localStorage.getItem("vibesync-festival") || "beach_please"; } catch { return "beach_please"; } };
  const allowed = () => !window.vsPass?.recording || window.vsPass.recording(festival()).ok;
  /* Același loc apăsat din nou în 10 minute nu mai e o oprire nouă. */
  function add(spot, at = Date.now()) {
    if (!spot || !allowed()) return;
    const log = read(), last = log.here[log.here.length - 1];
    if (last && last.s === spot && at - last.t < 10 * 60e3) return;
    log.here.push({ s: String(spot).slice(0, 20), t: at });
    write(log);
  }
  function event(item) {
    if (!item?.id || !allowed()) return;
    const log = read();
    if (log.events.some(entry => entry.id === item.id && entry.k === item.k)) return;
    log.events.push(item);
    write(log);
  }
  const clear = () => { try { localStorage.removeItem(KEY); } catch {} };

  /* Alerta „M-am pierdut de gașcă” vine live din gașcă (evenimentul vs-live „squad”). */
  window.addEventListener("vs-live", entry => {
    if (entry.detail?.name !== "squad") return;
    let ping = null;
    try { ping = window.vsSquad?.current?.()?.ping; } catch { return; }   /* Firebase încă nu e pornit */
    if (ping?.id && ping.at && ping.spot) event({ k: "lost", id: ping.id, uid: ping.uid || "", name: ping.name || "", s: ping.spot, t: ping.at });
  });

  return { add, event, read, clear, allowed };
})();
