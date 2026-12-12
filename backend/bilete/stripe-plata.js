"use strict";

/* Legătura site-ului și a telefonului cu plățile Stripe (serverul: backend/functions/src/plata.js), în sandbox.
     vsPay.start(date, ține)  serverul face sesiunea Stripe Checkout, iar omul pleacă pe pagina Stripe să plătească;
                              `ține` (ce trebuie arătat la întoarcere) stă în sessionStorage până revine;
     vsPay.returned()         la întoarcerea de pe Stripe (?plata=ok&session_id=… sau ?plata=anulat): null dacă nu e o
                              întoarcere; altfel { ok, saved, confirm() }, iar confirm() cere serverului comanda plătită;
     vsPay.account()          biletele, comenzile (cu ratele de la Stripe) și brățara contului, de pe server; după fiecare
                              încărcare pagina primește evenimentul "vs-account" (detail = datele contului);
     vsPay.bestTicket(fest)   biletul tău cu cea mai bună zonă la festivalul dat (harta și Biletul meu îl arată).
   Nimic nu e simulat: fără server sau fără Stripe, plata nu pornește și omul vede de ce. */
window.vsPay = (() => {
  const KEY = "vibesync-checkout";
  const RANK = { general: 0, gold: 1, vip: 2 };
  let last = null, loading = null;

  async function call(name, data = {}) {
    const api = window.vsApi?.lib;
    if (!api) throw new Error("Serverul VibeSync nu e încărcat.");
    await api.start();
    try { return await api.call(name, data); }
    catch (error) {
      if (error.fallback) throw Object.assign(new Error("Serverul de plăți nu răspunde acum. Încearcă din nou peste un minut."), { code: error.code });
      throw error;
    }
  }

  async function start(data, keep = {}) {
    const session = await call("createCheckout", { ...data, back: location.origin + location.pathname });
    try { sessionStorage.setItem(KEY, JSON.stringify({ ...keep, kind: session.kind })); } catch {}
    location.assign(session.url);
    return session;
  }

  function returned() {
    const params = new URLSearchParams(location.search);
    const result = params.get("plata");
    if (!result) return null;
    let saved = null;
    try { saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch {}
    /* Adresa păstrează sesiunea până confirmă serverul: dacă pică rețeaua, reîncărcarea paginii încearcă din nou. */
    const clear = () => {
      history.replaceState(null, "", location.pathname + location.hash);
      try { sessionStorage.removeItem(KEY); } catch {}
    };
    if (result !== "ok") { clear(); return { ok: false, saved }; }
    return {
      ok: true, saved,
      async confirm() {
        const order = await call("confirmCheckout", { sessionId: params.get("session_id") || "" });
        clear();
        account().catch(() => {});
        return order;
      },
    };
  }

  function account() {
    if (loading) return loading;
    loading = call("myAccount").then(data => {
      last = data;
      window.dispatchEvent(new CustomEvent("vs-account", { detail: data }));
      return data;
    }).finally(() => { loading = null; });
    return loading;
  }

  const bestTicket = (festival, data = last) => (data?.tickets || [])
    .filter(ticket => ticket.zone in RANK && (!festival || ticket.festival === festival))
    .sort((a, b) => RANK[b.zone] - RANK[a.zone])[0] || null;

  /* Contul se încarcă de pe server la fiecare intrare în cont. */
  const load = user => { if (user) account().catch(error => console.warn("Contul de pe server nu s-a încărcat:", error.message)); };
  window.vsAuth?.ready?.then(() => load(window.vsAuth.user));
  window.vsAuth?.onChange?.(load);

  return { call, start, returned, account, bestTicket, RANK, get last() { return last; } };
})();
