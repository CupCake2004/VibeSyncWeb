"use strict";

/* Schimbă pe loc doar ce diferă între elementul de pe ecran și HTML-ul nou. innerHTML aruncă tot și pune la loc: pozele se
   încarcă din nou (clipesc), videoclipurile o iau de la capăt, iar telefonul se oprește o clipă. Aici elementele care n-au
   nimic nou rămân aceleași, cu poza, derularea și textul scris în ele.
     vsPatch(element, html)   schimbă ce e în element (nu și atributele lui)
   Elementele se recunosc după data-post, data-key sau id, iar restul după poziție și etichetă. Ce are data-keep nu se atinge
   înăuntru. <details> rămân deschise sau închise cum le-a lăsat omul. */
window.vsPatch = (() => {
  const keyOf = node => node.nodeType === 1 ? node.getAttribute("data-post") || node.getAttribute("data-key") || node.id : "";

  function attributes(from, to) {
    for (const { name } of [...from.attributes]) {
      if (!to.hasAttribute(name) && !(name === "open" && from.nodeName === "DETAILS")) from.removeAttribute(name);
    }
    for (const { name, value } of to.attributes) {
      if (from.getAttribute(name) !== value && !(name === "open" && from.nodeName === "DETAILS")) from.setAttribute(name, value);
    }
  }
  function node(from, to) {
    if (from.isEqualNode(to)) return;
    if (from.nodeType !== 1) { from.nodeValue = to.nodeValue; return; }
    attributes(from, to);
    if (!from.hasAttribute("data-keep")) children(from, to);
  }
  function children(from, to) {
    const keyed = new Map();
    for (const child of from.childNodes) { const key = keyOf(child); if (key) keyed.set(key, child); }
    let at = from.firstChild;
    for (const want of [...to.childNodes]) {
      const key = keyOf(want);
      let have = key ? keyed.get(key) : at && !keyOf(at) ? at : null;
      if (have && (have.nodeType !== want.nodeType || have.nodeName !== want.nodeName)) have = null;
      if (!have) { from.insertBefore(want, at); continue; }
      if (have === at) at = at.nextSibling; else from.insertBefore(have, at);
      node(have, want);
    }
    while (at) { const next = at.nextSibling; at.remove(); at = next; }
  }
  return (element, html) => {
    const next = document.createElement("template");
    next.innerHTML = html;
    children(element, next.content);
  };
})();
