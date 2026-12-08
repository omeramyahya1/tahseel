// Hero "payment network": payers → rails → Tahseel hub → merchants.
// Plain Canvas 2D. Mirrors in RTL, pauses off-screen or in hidden tabs,
// and renders a single static frame under prefers-reduced-motion.

type Kind = "payer" | "rail" | "hub" | "merchant";
type Pt = { x: number; y: number };
type Node = Pt & {
  kind: Kind;
  label?: string;
  glow: number;
  glowColor: string;
};
type Pulse = {
  path: Node[]; // node sequence, e.g. payer, rail, hub, merchant
  t: number; // 0..path.length-1
  speed: number; // segments per second
  trail: Pt[];
  amount: number;
};
type Toast = { merchant: Node; age: number; amount: number };

const YELLOW = "#fde460";
const BLUE = "#5170ff";
const EMERALD = "#00c48c";
const INK = "#000000";

// Brand mark polygons (from assets/brand/mark-color.svg, origin-shifted). 369×549.
const MARK: { color: string; pts: [number, number][] }[] = [
  {
    color: YELLOW,
    pts: [
      [2.2, 109],
      [2.2, 294.5],
      [109, 294.5],
      [109, 42.7],
    ],
  },
  {
    color: YELLOW,
    pts: [
      [109, 546.5],
      [215.7, 480],
      [215.7, 294.5],
      [109, 294.5],
    ],
  },
  {
    color: BLUE,
    pts: [
      [152.7, 68.5],
      [152.7, 254],
      [259.5, 254],
      [259.5, 2],
    ],
  },
  {
    color: BLUE,
    pts: [
      [259.5, 254],
      [259.5, 505.8],
      [366.3, 439.5],
      [366.3, 254],
    ],
  },
];

const easeOutBack = (x: number) => 1 + 2.2 * (x - 1) ** 3 + 1.2 * (x - 1) ** 2;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

function bezier(a: Pt, b: Pt, t: number): Pt {
  const mx = (a.x + b.x) / 2;
  const u = 1 - t;
  // Control points (mx, a.y) and (mx, b.y): smooth horizontal S-curves.
  const x =
    u ** 3 * a.x + 3 * u * u * t * mx + 3 * u * t * t * mx + t ** 3 * b.x;
  const y =
    u ** 3 * a.y + 3 * u * u * t * a.y + 3 * u * t * t * b.y + t ** 3 * b.y;
  return { x, y };
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

export function startHeroNetwork(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const rtl = getComputedStyle(canvas).direction === "rtl";
  const lang = document.documentElement.lang;
  const rails: string[] = JSON.parse(canvas.dataset.rails ?? "[]");
  const toastText = canvas.dataset.toast ?? "";
  const font = getComputedStyle(document.body).fontFamily;
  const money = new Intl.NumberFormat(lang === "ar" ? "ar-SD" : "en-US");
  const currency = lang === "ar" ? "ج.س" : "SDG";
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduced = motionQuery.matches;

  let W = 0;
  let H = 0;
  let S = 1; // UI scale
  let nodes: Node[] = [];
  let payers: Node[] = [];
  let railNodes: Node[] = [];
  let merchants: Node[] = [];
  let hub: Node = { x: 0, y: 0, kind: "hub", glow: 0, glowColor: BLUE };
  let edges: [Node, Node][] = [];
  let pulses: Pulse[] = [];
  let toasts: Toast[] = [];
  let time = 0;
  let spawnIn = 0;

  const mk = (kind: Kind, fx: number, fy: number, label?: string): Node => ({
    kind,
    x: (rtl ? 1 - fx : fx) * W,
    y: fy * H,
    glow: 0,
    glowColor: kind === "merchant" ? EMERALD : YELLOW,
    ...(label === undefined ? {} : { label }),
  });

  function layout() {
    const rect = canvas.getBoundingClientRect();
    W = rect.width;
    H = rect.height;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
    S = clamp(W / 760, 0.62, 1.1);

    payers = [0.16, 0.39, 0.62, 0.85].map((y) => mk("payer", 0.06, y));
    railNodes = rails.map((r, i) =>
      mk("rail", 0.3, [0.22, 0.5, 0.78][i] ?? 0.5, r),
    );
    hub = mk("hub", 0.6, 0.5);
    hub.glowColor = BLUE;
    merchants = [0.2, 0.5, 0.8].map((y) => mk("merchant", 0.92, y));
    nodes = [...payers, ...railNodes, hub, ...merchants];

    edges = [];
    payers.forEach((p, i) => {
      const a = railNodes[Math.min(railNodes.length - 1, Math.floor(i * 0.75))];
      const b = railNodes[Math.min(railNodes.length - 1, Math.ceil(i * 0.75))];
      if (a) edges.push([p, a]);
      if (b && b !== a) edges.push([p, b]);
    });
    for (const r of railNodes) edges.push([r, hub]);
    for (const m of merchants) edges.push([hub, m]);
    pulses = [];
    toasts = [];
  }

  function spawn() {
    const payerEdges = edges.filter(([a]) => a.kind === "payer");
    const e = payerEdges[Math.floor(Math.random() * payerEdges.length)];
    const m = merchants[Math.floor(Math.random() * merchants.length)];
    if (!e || !m) return;
    const amounts = [2500, 7500, 12000, 18500, 25000, 40000, 65000, 120000];
    pulses.push({
      path: [e[0], e[1], hub, m],
      t: 0,
      speed: 0.85 + Math.random() * 0.35,
      trail: [],
      amount: amounts[Math.floor(Math.random() * amounts.length)] ?? 25000,
    });
  }

  function step(dt: number) {
    time += dt;
    spawnIn -= dt;
    if (spawnIn <= 0 && pulses.length < 9) {
      spawn();
      spawnIn = 0.55 + Math.random() * 0.6;
    }
    for (const n of nodes) n.glow = Math.max(0, n.glow - dt * 1.6);
    for (const p of pulses) {
      const before = Math.floor(p.t);
      p.t += dt * p.speed;
      const after = Math.floor(p.t);
      if (after > before) {
        const reached = p.path[after];
        if (reached) {
          reached.glow = 1;
          if (reached.kind === "merchant") {
            toasts = toasts.filter((t) => t.merchant !== reached);
            toasts.push({ merchant: reached, age: 0, amount: p.amount });
          }
        }
      }
      const pos = position(p);
      if (pos) {
        p.trail.push(pos);
        if (p.trail.length > 16) p.trail.shift();
      }
    }
    pulses = pulses.filter((p) => p.t < p.path.length - 1);
    for (const t of toasts) t.age += dt;
    toasts = toasts.filter((t) => t.age < 2.6);
  }

  function position(p: Pulse): Pt | null {
    const i = Math.floor(p.t);
    const a = p.path[i];
    const b = p.path[i + 1];
    if (!a || !b) return null;
    const f = p.t - i;
    const eased = f < 0.5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2;
    return bezier(a, b, eased);
  }

  // ---------- drawing ----------
  function drawEdges(c: CanvasRenderingContext2D) {
    c.lineWidth = 1.25;
    for (const [a, b] of edges) {
      c.beginPath();
      c.moveTo(a.x, a.y);
      const mx = (a.x + b.x) / 2;
      c.bezierCurveTo(mx, a.y, mx, b.y, b.x, b.y);
      c.strokeStyle = "rgba(0,0,0,0.07)";
      c.setLineDash([]);
      c.stroke();
      c.strokeStyle =
        b.kind === "merchant" ? "rgba(81,112,255,0.28)" : "rgba(0,0,0,0.14)";
      c.setLineDash([3, 7]);
      c.lineDashOffset = -time * 22;
      c.stroke();
    }
    c.setLineDash([]);
  }

  function drawPulses(c: CanvasRenderingContext2D) {
    for (const p of pulses) {
      const color = p.t >= 2 ? BLUE : YELLOW;
      const n = p.trail.length;
      for (let i = 1; i < n; i++) {
        const a = p.trail[i - 1];
        const b = p.trail[i];
        if (!a || !b) continue;
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.strokeStyle = color;
        c.globalAlpha = (i / n) * 0.9;
        c.lineWidth = (i / n) * 4 * S;
        c.lineCap = "round";
        c.stroke();
      }
      c.globalAlpha = 1;
      const head = p.trail[n - 1];
      if (!head) continue;
      const g = c.createRadialGradient(
        head.x,
        head.y,
        0,
        head.x,
        head.y,
        14 * S,
      );
      g.addColorStop(
        0,
        color === BLUE ? "rgba(81,112,255,0.55)" : "rgba(253,228,96,0.8)",
      );
      g.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(head.x, head.y, 14 * S, 0, Math.PI * 2);
      c.fill();
      c.beginPath();
      c.arc(head.x, head.y, 3.6 * S, 0, Math.PI * 2);
      c.fillStyle = color;
      c.fill();
      c.lineWidth = 1.5;
      c.strokeStyle = "#fff";
      c.stroke();
    }
  }

  function glowRing(c: CanvasRenderingContext2D, n: Node, r: number) {
    if (n.glow <= 0) return;
    c.beginPath();
    c.arc(n.x, n.y, r + (1 - n.glow) * 14 * S, 0, Math.PI * 2);
    c.strokeStyle = n.glowColor;
    c.globalAlpha = n.glow * 0.9;
    c.lineWidth = 2.5;
    c.stroke();
    c.globalAlpha = 1;
  }

  function card(
    c: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ) {
    c.save();
    c.shadowColor = "rgba(15,23,42,0.10)";
    c.shadowBlur = 18 * S;
    c.shadowOffsetY = 6 * S;
    roundRect(c, x, y, w, h, r);
    c.fillStyle = "#fff";
    c.fill();
    c.restore();
    roundRect(c, x, y, w, h, r);
    c.strokeStyle = "rgba(0,0,0,0.08)";
    c.lineWidth = 1;
    c.stroke();
  }

  function drawPayer(c: CanvasRenderingContext2D, n: Node) {
    const w = 24 * S;
    const h = 38 * S;
    glowRing(c, n, 24 * S);
    card(c, n.x - w / 2, n.y - h / 2, w, h, 6 * S);
    roundRect(
      c,
      n.x - w / 2 + 3 * S,
      n.y - h / 2 + 5 * S,
      w - 6 * S,
      h - 12 * S,
      3 * S,
    );
    c.fillStyle =
      n.glow > 0
        ? `rgba(253,228,96,${0.35 + n.glow * 0.5})`
        : "rgba(81,112,255,0.10)";
    c.fill();
  }

  function drawRail(c: CanvasRenderingContext2D, n: Node) {
    c.font = `600 ${13 * S}px ${font}`;
    c.direction = rtl ? "rtl" : "ltr";
    const label = n.label ?? "";
    const tw = c.measureText(label).width;
    const w = tw + 34 * S;
    const h = 32 * S;
    glowRing(c, n, w / 2);
    card(c, n.x - w / 2, n.y - h / 2, w, h, h / 2);
    const dotX = rtl ? n.x + w / 2 - 14 * S : n.x - w / 2 + 14 * S;
    c.beginPath();
    c.arc(dotX, n.y, 4 * S, 0, Math.PI * 2);
    c.fillStyle = n.glow > 0.05 ? YELLOW : "rgba(0,0,0,0.18)";
    c.fill();
    c.fillStyle = INK;
    c.textBaseline = "middle";
    c.textAlign = "center";
    c.fillText(label, n.x + (rtl ? -6 : 6) * S, n.y + 1);
  }

  function drawHub(c: CanvasRenderingContext2D) {
    const size = 92 * S;
    // Breathing rings.
    for (let i = 0; i < 3; i++) {
      const ph = (time * 0.45 + i / 3) % 1;
      c.beginPath();
      c.arc(hub.x, hub.y, size * 0.55 + ph * size * 0.9, 0, Math.PI * 2);
      c.strokeStyle = i % 2 ? YELLOW : BLUE;
      c.globalAlpha = (1 - ph) * 0.35;
      c.lineWidth = 1.5;
      c.stroke();
    }
    c.globalAlpha = 1;
    const halo = c.createRadialGradient(
      hub.x,
      hub.y,
      size * 0.3,
      hub.x,
      hub.y,
      size * 1.3,
    );
    halo.addColorStop(0, `rgba(81,112,255,${0.16 + hub.glow * 0.2})`);
    halo.addColorStop(1, "rgba(81,112,255,0)");
    c.fillStyle = halo;
    c.beginPath();
    c.arc(hub.x, hub.y, size * 1.3, 0, Math.PI * 2);
    c.fill();

    card(c, hub.x - size / 2, hub.y - size / 2, size, size, 22 * S);
    const k = (size * 0.56) / 549;
    const ox = hub.x - (369 * k) / 2;
    const oy = hub.y - (549 * k) / 2;
    for (const poly of MARK) {
      c.beginPath();
      poly.pts.forEach(([px, py], i) => {
        if (i === 0) c.moveTo(ox + px * k, oy + py * k);
        else c.lineTo(ox + px * k, oy + py * k);
      });
      c.closePath();
      c.fillStyle = poly.color;
      c.fill();
    }
  }

  function drawMerchant(c: CanvasRenderingContext2D, n: Node) {
    const s = 40 * S;
    glowRing(c, n, s * 0.62);
    card(c, n.x - s / 2, n.y - s / 2, s, s, 12 * S);
    // Storefront glyph: awning + door.
    const x = n.x - s * 0.26;
    const y = n.y - s * 0.2;
    const w = s * 0.52;
    c.fillStyle = n.glow > 0.05 ? EMERALD : BLUE;
    roundRect(c, x, y, w, s * 0.14, 2 * S);
    c.fill();
    c.strokeStyle = INK;
    c.globalAlpha = 0.75;
    c.lineWidth = 1.6 * S;
    roundRect(c, x + w * 0.08, y + s * 0.14, w * 0.84, s * 0.28, 1.5 * S);
    c.stroke();
    c.beginPath();
    c.moveTo(n.x, y + s * 0.42);
    c.lineTo(n.x, y + s * 0.24);
    c.stroke();
    c.globalAlpha = 1;
  }

  function drawToasts(c: CanvasRenderingContext2D) {
    for (const t of toasts) {
      const inT = clamp(t.age / 0.35, 0, 1);
      const outT = clamp((2.6 - t.age) / 0.4, 0, 1);
      const a = Math.min(inT, outT);
      const sc = 0.85 + 0.15 * easeOutBack(inT);
      const n = t.merchant;
      c.font = `600 ${12 * S}px ${font}`;
      c.direction = rtl ? "rtl" : "ltr";
      const amt = `${money.format(t.amount)} ${currency}`;
      const w =
        Math.max(c.measureText(toastText).width, c.measureText(amt).width) +
        50 * S;
      const h = 46 * S;
      // Anchor toward the canvas interior so it never clips at the edge.
      const edge = n.x + (rtl ? -1 : 1) * 24 * S;
      const x = rtl ? edge : edge - w;
      const y = n.y - 28 * S - h - (1 - a) * 8;
      c.save();
      c.globalAlpha = a;
      c.translate(x + w / 2, y + h / 2);
      c.scale(sc, sc);
      c.translate(-(x + w / 2), -(y + h / 2));
      c.shadowColor = "rgba(15,23,42,0.18)";
      c.shadowBlur = 22 * S;
      c.shadowOffsetY = 8 * S;
      roundRect(c, x, y, w, h, 12 * S);
      c.fillStyle = "#0b0b0f";
      c.fill();
      c.shadowColor = "transparent";
      const cx = rtl ? x + w - 22 * S : x + 22 * S;
      c.beginPath();
      c.arc(cx, y + h / 2, 10 * S, 0, Math.PI * 2);
      c.fillStyle = EMERALD;
      c.fill();
      c.beginPath();
      c.moveTo(cx - 4.5 * S, y + h / 2);
      c.lineTo(cx - 1 * S, y + h / 2 + 3.5 * S);
      c.lineTo(cx + 5 * S, y + h / 2 - 3.5 * S);
      c.strokeStyle = "#fff";
      c.lineWidth = 2 * S;
      c.lineCap = "round";
      c.lineJoin = "round";
      c.stroke();
      const tx = rtl ? x + w - 40 * S : x + 40 * S;
      c.textAlign = "start";
      c.textBaseline = "middle";
      c.fillStyle = "#fff";
      c.fillText(toastText, tx, y + h / 2 - 8 * S);
      c.fillStyle = "rgba(255,255,255,0.6)";
      c.font = `500 ${11.5 * S}px ${font}`;
      c.fillText(amt, tx, y + h / 2 + 9 * S);
      c.restore();
    }
  }

  function draw() {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    drawEdges(ctx);
    drawPulses(ctx);
    for (const n of payers) drawPayer(ctx, n);
    for (const n of railNodes) drawRail(ctx, n);
    drawHub(ctx);
    for (const n of merchants) drawMerchant(ctx, n);
    drawToasts(ctx);
  }

  // ---------- loop ----------
  let raf = 0;
  let last = 0;
  let visible = true;

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    step(dt);
    draw();
    raf = requestAnimationFrame(frame);
  };

  const play = () => {
    if (raf || reduced || !visible || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };
  const pause = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  function staticFrame() {
    // Pre-simulate so the still frame shows pulses in flight and a toast.
    for (let i = 0; i < 160; i++) step(1 / 30);
    draw();
  }

  layout();
  // Warm up so the first visible frame is already busy.
  for (let i = 0; i < 60; i++) step(1 / 30);
  if (reduced) staticFrame();
  else play();

  new ResizeObserver(() => {
    layout();
    for (let i = 0; i < 60; i++) step(1 / 30);
    draw();
  }).observe(canvas);

  new IntersectionObserver(([entry]) => {
    visible = entry?.isIntersecting ?? true;
    if (visible) play();
    else pause();
  }).observe(canvas);

  // A still frame never redraws on its own: repaint once late fonts arrive.
  document.fonts.addEventListener("loadingdone", () => {
    if (!raf) draw();
  });

  motionQuery.addEventListener("change", () => {
    reduced = motionQuery.matches;
    if (reduced) {
      pause();
      draw();
    } else play();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
    else play();
  });
}
