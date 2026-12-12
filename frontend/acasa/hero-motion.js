"use strict";

/* Hero card "Între scene": a glowing wire that always runs from Beach, Please! Stage to Space Theatre,
   with a light travelling along it. The stops and the card follow the cursor with a soft spring. */
(() => {
  if (document.documentElement.classList.contains("is-phone")) return; /* varianta de telefon nu folosește efectul */
  const hero = document.getElementById("festival-entry");
  const lineup = document.getElementById("entry-lineup");
  if (!hero || !lineup) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const svgNS = "http://www.w3.org/2000/svg";

  let diagram = null, stops = [], label = null, wire = null, glow = null, flow = null, spark = null, svg = null;
  let frame = 0, visible = true;
  const started = performance.now();
  const target = {x:0,y:0}, now = {x:0,y:0};

  function enhance() {
    const next = lineup.querySelector(".entry-diagram");
    if (!next || next===diagram) return;
    diagram = next;
    diagram.classList.add("is-live");
    stops = [diagram.querySelector(".entry-stop-main"),diagram.querySelector(".entry-stop-orbit")];
    label = diagram.querySelector(".entry-connection span");
    svg = document.createElementNS(svgNS,"svg");
    svg.classList.add("entry-wire");
    svg.setAttribute("aria-hidden","true");
    svg.innerHTML = `
      <defs>
        <linearGradient id="entry-wire-tone" x1="0" x2="1" y1="0" y2="0">
          <stop offset="0" stop-color="#bd92ee" stop-opacity=".25"/>
          <stop offset=".5" stop-color="#e1ccf9"/>
          <stop offset="1" stop-color="#bd92ee" stop-opacity=".25"/>
        </linearGradient>
      </defs>
      <path class="entry-wire-glow"/>
      <path class="entry-wire-base"/>
      <path class="entry-wire-flow"/>
      <circle class="entry-wire-spark" r="3.2"/>`;
    diagram.prepend(svg);
    [glow,wire,flow] = svg.querySelectorAll("path");
    spark = svg.querySelector("circle");
    kick();
  }
  new MutationObserver(enhance).observe(lineup,{childList:true,subtree:true});
  enhance();

  /* Cursor position over the hero, -1..1, eased towards the target every frame. */
  hero.addEventListener("pointermove",event => {
    if (event.pointerType==="touch") return;
    const box = hero.getBoundingClientRect();
    target.x = (event.clientX-box.left)/box.width*2-1;
    target.y = (event.clientY-box.top)/box.height*2-1;
    kick();
  });
  hero.addEventListener("pointerleave",() => { target.x = 0; target.y = 0; kick(); });

  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) kick(); }).observe(hero);
  function kick() { if (!frame) frame = requestAnimationFrame(tick); }

  function tick(time) {
    frame = 0;
    if (!diagram || !diagram.isConnected || hero.hidden) return;
    const still = reduced.matches;
    now.x += (target.x-now.x)*(still ? 1 : .085);
    now.y += (target.y-now.y)*(still ? 1 : .085);
    const t = (time-started)/1000;
    const float = still ? 0 : 1;

    /* The two stops drift apart in depth: Main leans with the cursor, Orbit against it. */
    const moves = [
      [now.x*16+Math.sin(t*.9)*3*float, -12+now.y*10+Math.cos(t*1.1)*3*float],
      [-now.x*12+Math.sin(t*.8+2)*3*float, 12-now.y*8+Math.cos(t*1.2+1)*3*float],
    ];
    stops.forEach((stop,index) => { stop.style.transform = `translate(${moves[index][0].toFixed(2)}px,${moves[index][1].toFixed(2)}px)`; });
    lineup.style.setProperty("--tilt-x",(-now.y*2.2).toFixed(3)+"deg");
    lineup.style.setProperty("--tilt-y",(now.x*3).toFixed(3)+"deg");
    lineup.style.setProperty("--glare-x",((now.x+1)*50).toFixed(1)+"%");
    draw(t);

    const settled = Math.abs(target.x-now.x)<.001 && Math.abs(target.y-now.y)<.001;
    if (visible && (!settled || !still)) kick();
  }

  function draw(t) {
    const box = diagram.getBoundingClientRect();
    if (!box.width) return;
    svg.setAttribute("viewBox",`0 0 ${box.width.toFixed(1)} ${box.height.toFixed(1)}`);
    const a = stops[0].getBoundingClientRect(), b = stops[1].getBoundingClientRect();
    const x1 = a.right-box.left, y1 = a.top+a.height/2-box.top;
    const x2 = b.left-box.left, y2 = b.top+b.height/2-box.top;
    const reach = Math.max(30,(x2-x1)*.5);
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${(x1+reach).toFixed(1)} ${y1.toFixed(1)} ${(x2-reach).toFixed(1)} ${y2.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    for (const path of [glow,wire,flow]) path.setAttribute("d",d);
    const length = wire.getTotalLength();
    const middle = wire.getPointAtLength(length/2);
    if (label) { label.style.left = middle.x+"px"; label.style.top = middle.y+"px"; }
    const travel = reduced.matches ? .5 : (t*.32)%1;
    const point = wire.getPointAtLength(length*travel);
    spark.setAttribute("cx",point.x.toFixed(1));
    spark.setAttribute("cy",point.y.toFixed(1));
    spark.style.opacity = reduced.matches ? 0 : String(Math.sin(travel*Math.PI));
  }

  addEventListener("resize",kick);
  reduced.addEventListener?.("change",kick);
})();
