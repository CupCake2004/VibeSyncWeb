"use strict";

(() => {
  if (document.documentElement.classList.contains("is-phone")) return; /* varianta de telefon nu folosește efectul */
  const scenes = new Map();
  for (const canvas of document.querySelectorAll("[data-ambient-light]")) {
    const context = canvas.getContext("2d");
    if (context) scenes.set(canvas,context);
  }
  if (!scenes.size) return;

  const control = document.getElementById("entry-motion");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let enabled = !motion.matches;
  const visibleScenes = new Set();
  let request = 0;
  let lastFrame = 0;
  let elapsed = 0;

  function trace(context, offset, phase) {
    const shimmer = Math.sin(phase + offset * 2) * .024;
    const drift = Math.cos(phase * .7 + offset) * .021;
    context.beginPath();
    context.moveTo(.92 + offset * .18, 1.18);
    context.bezierCurveTo(
      .81 + offset * .28, .93 + drift,
      .43 + offset * .16, .77 + offset * .18,
      .50 + shimmer + offset * .025, .56 + offset * .044,
    );
    context.bezierCurveTo(
      .58 + offset * .23, .31 + drift,
      .83 + offset * .12, .035 + offset * .20 + shimmer,
      1.12, -.03 + offset * .24,
    );
    context.stroke();
  }

  function draw(canvas) {
    const context = scenes.get(canvas);
    const {width,height} = canvas;
    if (!width || !height) return;
    const hero = canvas.id==="entry-light";

    context.setTransform(1,0,0,1,0,0);
    context.clearRect(0,0,width,height);
    context.setTransform(width,0,0,height,0,0);
    context.lineCap = "round";

    const light = context.createLinearGradient(.37,.87,.86,.12);
    light.addColorStop(0,"#6d3ca500");
    light.addColorStop(.20,"#965fd5ad");
    light.addColorStop(.39,"#cfacf6");
    light.addColorStop(.57,"#a979e0c2");
    light.addColorStop(.84,"#8f58ce9e");
    light.addColorStop(1,"#63329c00");
    context.strokeStyle = light;

    const phase = elapsed / 4700 + (hero ? 0 : 3);
    const bands = hero ? 24 : 13;
    for (let band = 0; band < bands; band++) {
      const progress = band / bands;
      context.lineWidth = .17 - progress * .144;
      context.globalAlpha = .012 + progress * .017;
      trace(context,0,phase);
    }
    const filaments = hero ? 75 : 41;
    for (let filament = 0; filament < filaments; filament++) {
      const offset = 2 * filament / (filaments-1) - 1;
      const pulse = (Math.sin(phase * 2 + filament * .7) + 1) / 2;
      context.lineWidth = filament % 9 === 0 ? .0017 : .00065;
      context.globalAlpha = .041 + pulse * .18 * (1 - Math.abs(offset) * .63);
      trace(context,offset,phase);
    }
    context.globalAlpha = .8;
    context.lineWidth = .0026;
    trace(context,.023,phase);
    context.globalAlpha = 1;
  }

  function frame(now) {
    request = 0;
    if (now - lastFrame >= 32) {
      elapsed += lastFrame ? Math.min(now - lastFrame,48) : 0;
      lastFrame = now;
      for (const canvas of visibleScenes) draw(canvas);
    }
    request = requestAnimationFrame(frame);
  }

  function sync() {
    control.setAttribute("aria-pressed",String(enabled));
    if (enabled && visibleScenes.size && !document.hidden) {
      if (!request) request = requestAnimationFrame(frame);
    } else {
      cancelAnimationFrame(request);
      request = 0;
      lastFrame = 0;
    }
  }

  const resize = new ResizeObserver(entries => {
    for (const {target,contentRect} of entries) {
      const scale = Math.min(devicePixelRatio,target.id==="entry-light" ? 1.3 : 1);
      target.width = Math.round(contentRect.width * scale);
      target.height = Math.round(contentRect.height * scale);
      draw(target);
    }
  });

  const intersect = new IntersectionObserver(entries => {
    for (const {target,isIntersecting} of entries) {
      if (isIntersecting) visibleScenes.add(target);
      else visibleScenes.delete(target);
    }
    sync();
  });
  for (const canvas of scenes.keys()) {
    resize.observe(canvas);
    intersect.observe(canvas);
  }

  control.hidden = false;
  control.addEventListener("click",() => { enabled = !enabled; sync(); });
  motion.addEventListener("change",() => { enabled = !motion.matches; sync(); });
  document.addEventListener("visibilitychange",sync);
  sync();
})();
