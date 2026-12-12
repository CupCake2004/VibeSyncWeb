"use strict";

/* Fundalul constant al site-ului: o panglică de fire luminoase, ca în referința de pe Instagram, desenată de placa
   video (WebGL), nu de procesor, deci nu încarcă pagina.
   - Firele se răsucesc ca o frânghie: fiecare fir are locul lui pe cercul panglicii, iar cercul se rotește de-a lungul
     ei, așa că firele se încrucișează în „noduri” și se desfac la loc. Firele din față sunt mai luminoase decât cele
     din spate; câteva fire rătăcite ies mai larg.
   - Pe fire aleargă lumini scurte, iar panglica are o strălucire moale în jur.
   - Derularea paginii nu le atinge: firele și punctele stau pe loc și se mișcă doar singure.
   - În spate, o rețea de puncte pe două straturi (aproape și departe), aprinse unde trec firele.
   - Culorile sunt ale festivalului ales: verde-lime cu puțin cyan la Beach, Please!, mov-lila cu puțin indigo la NIBIRU.
   Desenat la cel mult ~1280 px lățime și ~30 de cadre pe secundă, oprit când tabul nu se vede. Cu „reduce motion”
   e desenat o singură dată, nemișcat. Fără WebGL: o variantă simplă, desenată o dată pe canvas 2D. */
(() => {
  const canvas = document.getElementById("vibe-backdrop");
  if (!canvas) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let festival = "beach_please";
  try { festival = localStorage.getItem("vibesync-festival") || festival; } catch {}

  /* a, b: the two ends of the main colour; c: the few accent threads; base: the dark of the page behind them. */
  const PALETTES = {
    beach_please: { a: [.30, .76, .07], b: [.80, 1, .34], c: [.12, .62, 1], haze: [.05, .10, .02], base: [.018, .03, .024] },
    nibiru: { a: [.40, .16, .86], b: [.86, .66, 1], c: [.32, .40, 1], haze: [.08, .03, .12], base: [.03, .022, .04] },
  };
  const palette = PALETTES[festival] || PALETTES.beach_please;

  const vertexSource = `
    attribute vec2 position;
    void main() { gl_Position = vec4(position, 0.0, 1.0); }
  `;

  const fragmentSource = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
    precision highp float;
    #else
    precision mediump float;
    #endif
    uniform vec2 resolution;
    uniform float time;
    uniform float scroll;      // eased: the ribbon changes shape smoothly
    uniform float pageScroll;  // exact: the dots slide with the page, frame by frame
    uniform vec3 colA, colB, colC, haze, base;

    const int THREADS = 26;

    // The ribbon's middle line, as x for a given height y; its shape follows the scroll.
    float middle(float y, float s, float mobile) {
      float mid = .52 + .07 * sin(s * .9);
      float bend = (y - mid) * (3.3 + .7 * cos(s * .7));
      return .80 + .15 * y - (.38 + .07 * cos(s * .7)) * exp(-bend * bend)
        + .05 * sin(s * .5 + y * 2.2) - .13 * mobile;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / resolution;
      float aspect = resolution.x / resolution.y;
      float y = uv.y;
      float s = scroll;
      float mobile = 1.0 - smoothstep(.60, 1.35, aspect);
      float center = middle(y, s, mobile);
      float slope = (middle(y + .01, s, mobile) - middle(y - .01, s, mobile)) / .02 * aspect;
      float scale = inversesqrt(1.0 + slope * slope);
      float mid = .52 + .07 * sin(s * .9);
      float spread = .055 + .13 * pow(abs(y - mid), .78) + .12 * (1.0 - y) * mobile;

      vec3 color = base;
      float toMiddle = (uv.x - center) * aspect * scale;
      color += haze * exp(-abs(toMiddle) * 7.0);
      color += mix(colA, colB, .6) * .07 * exp(-abs(toMiddle) / (spread * aspect * .35));   // the bright heart of the bundle

      float lit = 0.0;   // how much thread light reaches this spot (lights up the dots of the grid)
      for (int i = 0; i < THREADS; i++) {
        float lane = float(i);
        float seed = fract(lane * .618034);
        float stray = step(.84, seed);
        float angle = lane / float(THREADS) * 6.2832 + seed * .7 + y * 7.0 - time * .32 + s * 1.3;
        float offset = cos(angle) * spread * (.45 + .55 * seed) * (1.0 + stray * 1.1);
        float depth = .5 + .5 * sin(angle);
        float sway = sin(y * 10.0 + lane * .52 - time * .43) * (.003 + .002 * seed);
        float d = abs((uv.x - center - offset - sway) * aspect) * scale;
        float core = exp(-d / max(.0011, 1.0 / resolution.y));
        float glow = exp(-d / (.010 + .008 * seed));
        float wave = .5 + .5 * cos(y * (14.0 + seed * 5.0) - time * (1.6 + seed) + lane * 1.57);
        float pulse = pow(wave, 7.0);
        vec3 hue = mix(mix(colA, colB, seed), colC, step(.8, seed));
        float light = (.35 + .65 * depth) * (1.0 - .45 * stray);
        color += hue * light * (core * (.2 + .8 * pulse) + glow * (.024 + .07 * pulse));
        lit += glow * light * (.6 + .4 * pulse);
      }

      // A grid of dots behind the threads, in two layers for depth: the near one denser and brighter, the far one
      // sparser and dimmer. They light up where the threads pass, and they slide slower than the page when it scrolls
      // (the far layer slower still), so the screen feels deep.
      float near = resolution.y * .034, far = near * 1.85;
      vec2 cellNear = (fract((gl_FragCoord.xy + vec2(0.0, pageScroll * resolution.y * .30)) / near) - .5) * near;
      vec2 cellFar = (fract((gl_FragCoord.xy + vec2(far * .5, pageScroll * resolution.y * .13)) / far) - .5) * far;
      float dotNear = smoothstep(2.1, .9, length(cellNear));
      float dotFar = smoothstep(1.6, .6, length(cellFar));
      float reach = 1.0 - exp(-lit * .55);
      vec3 dotColor = mix(colA, colB, .55);
      color += dotColor * (dotNear * (.075 + .6 * reach) + dotFar * (.04 + .25 * reach));

      color *= 1.0 - .46 * length((uv - .5) * vec2(.9, 1.0));
      gl_FragColor = vec4(1.0 - exp(-color * 1.3), 1.0);
    }
  `;

  function webglRenderer(surface) {
    const gl = surface.getContext("webgl", { alpha: false, antialias: false, powerPreference: "low-power" });
    if (!gl) return null;
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "position");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    const at = name => gl.getUniformLocation(program, name);
    const resolution = at("resolution"), clock = at("time"), scrolled = at("scroll"), page = at("pageScroll");
    gl.uniform3fv(at("colA"), palette.a);
    gl.uniform3fv(at("colB"), palette.b);
    gl.uniform3fv(at("colC"), palette.c);
    gl.uniform3fv(at("haze"), palette.haze);
    gl.uniform3fv(at("base"), palette.base);
    return (width, height, elapsed, scroll, exact) => {
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
      gl.uniform1f(clock, elapsed);
      gl.uniform1f(scrolled, scroll);
      gl.uniform1f(page, exact);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
  }

  /* Without WebGL: the same ribbon, simpler, drawn once (no animation, so it costs nothing afterwards). */
  function canvasRenderer(surface) {
    const ctx = surface.getContext("2d");
    const rgb = c => c.map(v => Math.round(v * 255)).join(",");
    return (width, height) => {
      ctx.fillStyle = `rgb(${rgb(palette.base)})`;
      ctx.fillRect(0, 0, width, height);
      const mobile = width / height < 1 ? .13 : 0;
      for (let lane = 0; lane < 16; lane++) {
        const seed = lane * .618034 % 1;
        ctx.strokeStyle = `rgba(${rgb(seed >= .8 ? palette.c : palette.a.map((v, i) => v + (palette.b[i] - v) * seed))},.55)`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        for (let sample = 0; sample <= 64; sample++) {
          const y = sample / 64;
          const bend = (y - .52) * 3.3;
          const curve = .8 + .15 * y - .38 * Math.exp(-bend * bend) - mobile;
          const spread = .055 + .13 * Math.abs(y - .52) ** .78;
          const x = curve + Math.cos(lane / 16 * 6.2832 + y * 7) * spread * (.45 + .55 * seed);
          ctx.lineTo(x * width, (1 - y) * height);
        }
        ctx.stroke();
      }
    };
  }

  let draw = null, animated = true, dirty = true;
  try { draw = webglRenderer(canvas); } catch (error) { console.warn("Fundal WebGL:", error.message); }
  if (!draw) {
    /* A canvas that already holds a WebGL context cannot give a 2D one: use a fresh copy. */
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    draw = canvasRenderer(replacement);
    animated = false;
  }
  else canvas.addEventListener("webglcontextlost", () => {
    const replacement = canvas.cloneNode();
    canvas.replaceWith(replacement);
    draw = canvasRenderer(replacement);
    animated = false; dirty = true;
  }, { once: true });

  /* Drawn on every frame the screen shows, so the threads flow smoothly. Scrolling does not touch them: the ribbon
     and the dots stay where they are and only move on their own (the scroll uniforms stay 0). If this computer cannot
     keep up (frames slower than ~20 ms for a second), the picture is drawn smaller and stretched: a bit softer, but
     never stuttering. */
  if (animated) document.documentElement.classList.add("live-bg");
  let time = 0, previous, quality = 1, slow = 0;
  addEventListener("resize", () => { dirty = true; });
  reduced.addEventListener?.("change", () => { dirty = true; });

  function frame(now) {
    requestAnimationFrame(frame);
    const delta = previous === undefined ? 0 : Math.min((now - previous) / 1000, .1);
    previous = now;
    if (document.hidden) return;
    const moving = animated && !reduced.matches;
    if (moving) time += Math.min(delta, .05);
    if (moving && delta > .021) { slow += delta; if (slow > 1 && quality > .55) { quality -= .15; slow = 0; dirty = true; } }
    else slow = Math.max(0, slow - delta * .5);
    if (dirty) {
      const surface = document.getElementById("vibe-backdrop");
      const factor = Math.min(devicePixelRatio || 1, 1, 1280 / Math.max(1, surface.clientWidth)) * quality;
      surface.width = Math.max(1, Math.round(surface.clientWidth * factor));
      surface.height = Math.max(1, Math.round(surface.clientHeight * factor));
    }
    if (dirty || moving) {
      const surface = document.getElementById("vibe-backdrop");
      draw(surface.width, surface.height, time, 0, 0);
      dirty = false;
    }
  }
  requestAnimationFrame(frame);
})();
