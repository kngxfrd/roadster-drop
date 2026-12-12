// Roadster Drop game engine. Exposes window.RoadsterDrop.
(function () {
const W = 576, H = 1024, GY = 800, S = 28;
const DECK = 7, SAFE = 2.0;

const SKINS = {
  white:  { name: 'Pearl',    top: '#ffffff', mid: '#eef0f2', low: '#b9bec4', line: '#8c9198', glass: '#1c2026' },
  black:  { name: 'Midnight', top: '#4a4f57', mid: '#24272c', low: '#0e0f11', line: '#000',    glass: '#5a6a7a' },
  red:    { name: 'Ember',    top: '#ff6b6b', mid: '#d9252e', low: '#7c0d13', line: '#5a0a0e', glass: '#1c2026' },
  blue:   { name: 'Tide',     top: '#7cc8ff', mid: '#1f7fe0', low: '#0b3d7a', line: '#0a2d5c', glass: '#0f1720' },
  gold:   { name: 'Gold rush',top: '#fff1a8', mid: '#e8b82e', low: '#8a6410', line: '#6b4c08', glass: '#1c2026' },
  neon:   { name: 'Neon',     top: '#b9ffda', mid: '#2fe39a', low: '#0f7d58', line: '#0a5c40', glass: '#120c24', glow: '#2fe39a' },
  chrome: { name: 'Chrome',   top: '#ffffff', mid: '#9aa3ad', low: '#f5f7fa', line: '#59616b', glass: '#0d1116', shine: true },
};

const CL = 5.6 * S, CH = 50;
const carCache = {};
function carSprite(skin) {
  if (carCache[skin]) return carCache[skin];
  const k = SKINS[skin] || SKINS.white;
  const cv = document.createElement('canvas'); cv.width = CL + 24; cv.height = CH + 24;
  const c = cv.getContext('2d'); c.translate(12, 12);
  if (k.glow) { c.shadowColor = k.glow; c.shadowBlur = 14; }
  const body = new Path2D();
  body.moveTo(4, 30); body.bezierCurveTo(2, 22, 10, 19, 24, 17); body.lineTo(52, 9);
  body.bezierCurveTo(70, 1, 104, 0, 122, 8); body.bezierCurveTo(140, 14, 154, 20, 156, 27);
  body.lineTo(157, 36); body.bezierCurveTo(157, 41, 152, 42, 146, 42); body.lineTo(10, 42);
  body.bezierCurveTo(4, 42, 3, 37, 4, 30); body.closePath();
  const g = c.createLinearGradient(0, 0, 0, 42);
  g.addColorStop(0, k.top); g.addColorStop(.55, k.mid); g.addColorStop(1, k.low);
  if (k.shine) { g.addColorStop(.3, '#d7dde3'); }
  c.fillStyle = g; c.fill(body); c.shadowBlur = 0;
  c.strokeStyle = k.line; c.lineWidth = 1.2; c.stroke(body);
  c.beginPath(); c.moveTo(56, 11); c.bezierCurveTo(72, 4, 102, 4, 118, 10); c.lineTo(128, 18); c.lineTo(60, 19); c.closePath();
  c.fillStyle = k.glass; c.fill();
  c.strokeStyle = k.mid; c.lineWidth = 2; c.beginPath(); c.moveTo(92, 6); c.lineTo(94, 19); c.stroke();
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(14, 27); c.lineTo(150, 27); c.stroke();
  c.fillStyle = '#d23b3b'; c.fillRect(5, 22, 6, 4); c.fillStyle = '#cfe8ff'; c.fillRect(148, 22, 8, 3);
  for (const x of [36, 124]) {
    c.fillStyle = '#111'; c.beginPath(); c.arc(x, 40, 11, 0, 7); c.fill();
    c.fillStyle = '#5b6068'; c.beginPath(); c.arc(x, 40, 6, 0, 7); c.fill();
    c.fillStyle = '#22252a'; c.beginPath(); c.arc(x, 40, 2.2, 0, 7); c.fill();
  }
  carCache[skin] = cv; return cv;
}

function levelConfig(n) {
  return {
    top: Math.min(36, 17.5 + (n - 1) * 2.2),
    gas: Math.max(50, 100 - (n - 1) * 5),
    wind: n < 3 ? 0 : Math.min(3.2, 0.5 + (n - 3) * 0.35),
    pad: n >= 2,
    padW: Math.max(5, 9 - (n - 2) * 0.4),
    gravity: 5.0 + Math.min(1.5, (n - 1) * 0.08),
  };
}

function create(canvas, hooks) {
  const ctx = canvas.getContext('2d');
  const G = { skin: 'white', bg: null, holding: false, level: 1, score: 0, combo: 1, muted: false };
  let st, cfg, R, DT, ARC, last = 0, shake = 0, parts = [], debris = [], confetti = [];

  // background
  const bgc = document.createElement('canvas'); bgc.width = W; bgc.height = H;
  (function () {
    const c = bgc.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#9b8d7f'); g.addColorStop(.45, '#5e5650'); g.addColorStop(1, '#2a2624');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const [x, y, r] of [[120, 260, 90], [430, 220, 70], [300, 120, 60]]) {
      const l = c.createRadialGradient(x, y, 0, x, y, r);
      l.addColorStop(0, 'rgba(255,246,225,.9)'); l.addColorStop(.2, 'rgba(255,240,210,.35)'); l.addColorStop(1, 'rgba(255,240,210,0)');
      c.fillStyle = l; c.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    c.fillStyle = 'rgba(30,28,27,.35)'; c.fillRect(0, 520, W, 240);
    c.fillStyle = 'rgba(15,14,14,.35)'; for (let i = 0; i < 6; i++) c.fillRect(30 + i * 95, 540, 70, 200);
    c.fillStyle = '#4a3f37'; c.fillRect(0, 860, W, H - 860);
    const v = c.createRadialGradient(W / 2, H / 2, H * .3, W / 2, H / 2, H * .75);
    v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); c.fillStyle = v; c.fillRect(0, 0, W, H);
  })();

  // audio
  let ac, ng;
  function audio() {
    if (ac) return;
    try {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      const b = ac.createBuffer(1, ac.sampleRate, ac.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const n = ac.createBufferSource(); n.buffer = b; n.loop = true;
      const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900;
      ng = ac.createGain(); ng.gain.value = 0; n.connect(f).connect(ng).connect(ac.destination); n.start();
    } catch (e) { ac = null; }
  }
  function tone(fn) { if (ac && !G.muted) try { fn(ac); } catch (e) {} }
  const boom = () => tone(a => {
    const o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth';
    o.frequency.setValueAtTime(140, a.currentTime); o.frequency.exponentialRampToValueAtTime(30, a.currentTime + .6);
    g.gain.setValueAtTime(.5, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .8);
    o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + .8);
  });
  const cheer = () => tone(a => [523, 659, 784, 1047].forEach((f, i) => {
    const o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * .09;
    o.frequency.value = f; g.gain.setValueAtTime(.18, t); g.gain.exponentialRampToValueAtTime(.001, t + .4);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + .4);
  }));

  function setupDrop() {
    cfg = levelConfig(G.level);
    R = (cfg.top + 1.8) / 2; DT = 2 * R; ARC = Math.PI * R;
    const launchX = -DECK;
    st = {
      phase: 'ready', x: -11, y: 0, vx: 0, vy: 0, s: 0, gas: cfg.gas, gasMax: cfg.gas, rot: 0, mir: 1, roll: 1,
      camX: -4, t: 0, endT: 0, impact: 0, ok: false, wind: 0, windT: 0, windTarget: 0, reported: false,
      padX: cfg.pad ? launchX - (5 + Math.random() * (5 + G.level)) : null, onPad: false,
    };
    parts = []; debris = []; confetti = [];
  }

  function trackPos(s) {
    if (s < ARC) { const th = -Math.PI / 2 + s / R; return { x: R * Math.cos(th), y: R + R * Math.sin(th), a: th + Math.PI / 2 }; }
    return { x: -(s - ARC), y: DT, a: Math.PI };
  }

  function press() {
    audio(); G.holding = true;
    if (st.phase === 'ready') { st.phase = 'drive'; st.vx = Math.sqrt(16 * DT + 60); hooks.onLaunch && hooks.onLaunch(); }
  }
  function release() { G.holding = false; }

  canvas.addEventListener('pointerdown', e => { e.preventDefault(); canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId); press(); });
  canvas.addEventListener('pointerup', release); canvas.addEventListener('pointercancel', release);
  addEventListener('keydown', e => {
    if ((e.code === 'Space' || e.code === 'ArrowUp') && G.active) { e.preventDefault(); if (!e.repeat) press(); }
  });
  addEventListener('keyup', e => { if (e.code === 'Space' || e.code === 'ArrowUp') release(); });

  function update(dt) {
    st.t += dt; const p = st.phase;
    if (p === 'drive') { st.x += st.vx * dt; if (st.x >= 0) { st.phase = 'track'; st.s = 0; st.spd = st.vx; } }
    else if (p === 'track') {
      const h = Math.max(0, trackPos(st.s).y);
      st.spd = Math.max(6, Math.sqrt(Math.max(0, st.vx * st.vx - 16 * h)));
      st.s += st.spd * dt; const q = trackPos(st.s); st.x = q.x; st.y = q.y; st.rot = q.a;
      if (st.s >= ARC + DECK) { st.phase = 'fly'; st.vx = -st.spd; st.vy = 0; st.y = cfg.top; st.rollT = 0; }
    } else if (p === 'fly') {
      st.rollT += dt; const k = Math.min(1, st.rollT / .7); st.mir = -1; st.rot = 0; st.roll = -Math.cos(k * Math.PI);
      const thr = G.holding && st.gas > 0; st.thr = thr;
      if (thr) {
        st.gas = Math.max(0, st.gas - 24 * dt); st.vy += (9.4 - cfg.gravity) * dt; if (st.vy > 0) st.vy = 0;
        for (const ox of [-1.6, 1.6]) parts.push({ x: st.x + ox, y: st.y - .1, vx: (Math.random() - .5) * 1.2 + st.vx * .3, vy: -6 - Math.random() * 3, l: .45, m: .45, r: 3 + Math.random() * 3, k: 'jet' });
      } else st.vy -= cfg.gravity * dt;
      // wind
      if (cfg.wind) {
        st.windT -= dt; if (st.windT <= 0) { st.windT = 1.2 + Math.random() * 1.5; st.windTarget = (Math.random() * 2 - 1) * cfg.wind; }
        st.wind += (st.windTarget - st.wind) * Math.min(1, dt * 1.5); st.vx += st.wind * dt;
        if (Math.random() < dt * 8) parts.push({ x: st.camX + (st.wind > 0 ? -12 : 12), y: 3 + Math.random() * 25, vx: st.wind * 6, vy: 0, l: 1.6, m: 1.6, r: 1, k: 'wind' });
      }
      st.vx *= Math.pow(.7, dt); st.x += st.vx * dt; st.y += st.vy * dt;
      if (st.y <= 0) land();
    }
    if (ng) ng.gain.setTargetAtTime(st.thr && !G.muted ? .22 : 0, ac.currentTime, .03);
    const tx = (p === 'drive' || p === 'ready') ? Math.min(st.x + 6, 2) : st.x + (st.padX != null && p !== 'track' ? Math.max(-3, Math.min(3, (st.padX - st.x) * .25)) : 0);
    st.camX += (tx - st.camX) * Math.min(1, dt * 4);
    for (const q of parts) { q.l -= dt; q.x += q.vx * dt; q.y += q.vy * dt; if (q.k === 'fire') { q.vy += 2 * dt; q.r *= 1 + dt * 1.5; } else if (q.k === 'jet') q.r *= 1 + dt * 2.5; }
    parts = parts.filter(q => q.l > 0);
    for (const d of debris) {
      if (d.rest) continue; d.vy -= 12 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
      if (d.y <= 0) { d.y = 0; d.vy *= -.35; d.vx *= .6; d.va *= .6; if (Math.abs(d.vy) < .8) { d.vy = 0; d.rest = Math.abs(d.vx) < .3; } }
    }
    for (const c of confetti) {
      c.vy -= 1.2 * dt; c.vy *= Math.pow(.6, dt); c.vx *= Math.pow(.6, dt); c.x += c.vx * dt; c.y += c.vy * dt; c.ph += dt * c.w;
      c.trail.push([c.x + Math.sin(c.ph) * .25, c.y]); if (c.trail.length > 14) c.trail.shift();
    }
    confetti = confetti.filter(c => c.y > -6);
    shake = Math.max(0, shake - dt * 30);
    if (p === 'ended' && !st.reported && st.t - st.endT > 1.3) { st.reported = true; hooks.onEnd && hooks.onEnd(result()); }
  }

  function land() {
    st.y = 0; st.impact = -st.vy; st.endT = st.t; st.phase = 'ended'; st.thr = false; st.ok = st.impact <= SAFE;
    st.onPad = st.padX != null && Math.abs(st.x - st.padX) <= cfg.padW / 2;
    if (st.ok) { cheer(); burstConfetti(); } else { boom(); explode(); }
  }

  function result() {
    if (!st.ok) return { ok: false, impact: st.impact, level: G.level };
    const soft = Math.round(((SAFE - st.impact) / SAFE) * 600);
    const gas = Math.round(st.gas * 6);
    const pad = st.onPad ? 400 + Math.round((1 - Math.abs(st.x - st.padX) / (cfg.padW / 2)) * 300) : 0;
    const base = 500;
    const mult = 1 + 0.25 * (G.level - 1);
    const total = Math.round((base + soft + gas + pad) * mult);
    return { ok: true, impact: st.impact, level: G.level, base, soft, gas, pad, padUsed: st.padX != null, mult, total, gasLeft: st.gas };
  }

  function explode() {
    shake = 14;
    for (let i = 0; i < 60; i++) {
      const a = Math.random() * Math.PI, v = 2 + Math.random() * 7;
      parts.push({ x: st.x + (Math.random() - .5) * 3, y: .6, vx: Math.cos(a) * v, vy: Math.sin(a) * v * .7, l: .5 + Math.random() * .6, m: 1.1, r: 6 + Math.random() * 12, k: 'fire' });
    }
    const k = SKINS[G.skin] || SKINS.white, cols = [k.top, k.mid, k.low];
    for (let i = 0; i < 11; i++) debris.push({ x: st.x + (Math.random() - .5) * 4, y: .8, vx: (Math.random() - .5) * 14, vy: 3 + Math.random() * 6, a: Math.random() * 6, va: (Math.random() - .5) * 14, w: 8 + Math.random() * 26, h: 6 + Math.random() * 12, c: cols[i % 3], wheel: i < 2 });
  }
  function burstConfetti() {
    const cols = ['#22d6f2', '#f3e14a', '#2fd59a', '#ffffff', '#f3e14a'];
    for (let i = 0; i < 90; i++) confetti.push({ x: st.camX + (Math.random() - .5) * 22, y: 22 + Math.random() * 16, vx: (Math.random() - .5) * 3, vy: -Math.random() * 3, ph: Math.random() * 6, w: 3 + Math.random() * 5, c: cols[i % 5], trail: [], lw: 2 + Math.random() * 2 });
  }

  const sx = x => (x - st.camX) * S + W / 2, sy = y => GY - y * S;

  function road() {
    const off = ((st.camX * S) % 220 + 220) % 220;
    ctx.fillStyle = '#26292d'; ctx.fillRect(0, 756, W, 96);
    ctx.fillStyle = '#d9a52a'; ctx.fillRect(0, 762, W, 3); ctx.fillRect(0, 843, W, 3);
    ctx.fillStyle = '#e9e9e9'; for (let x = -off; x < W; x += 220) ctx.fillRect(x + 30, 799, 150, 4);
    ctx.fillStyle = '#121315'; ctx.fillRect(0, 848, W, 10);
    for (let x = -off; x < W + 220; x += 220) {
      const g = ctx.createRadialGradient(x + 110, 856, 0, x + 110, 856, 26);
      g.addColorStop(0, 'rgba(255,170,60,.95)'); g.addColorStop(1, 'rgba(255,140,40,0)');
      ctx.fillStyle = g; ctx.fillRect(x + 84, 846, 52, 22);
    }
    if (st.padX != null) {
      const a = sx(st.padX - cfg.padW / 2), b = sx(st.padX + cfg.padW / 2);
      if (b > -10 && a < W + 10) {
        ctx.fillStyle = 'rgba(34,214,242,.18)'; ctx.fillRect(a, 768, b - a, 74);
        ctx.save(); ctx.beginPath(); ctx.rect(a, 806, b - a, 14); ctx.clip();
        for (let x = a - 20; x < b; x += 20) { ctx.fillStyle = (Math.round((x - a) / 20) % 2) ? '#111' : '#f3e14a'; ctx.beginPath(); ctx.moveTo(x, 820); ctx.lineTo(x + 10, 806); ctx.lineTo(x + 20, 806); ctx.lineTo(x + 10, 820); ctx.fill(); }
        ctx.restore();
        ctx.fillStyle = '#22d6f2'; ctx.fillRect(a, 768, 3, 74); ctx.fillRect(b - 3, 768, 3, 74);
        ctx.font = '800 13px Inter,sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.fillText('LANDING PAD', (a + b) / 2, 836); ctx.textAlign = 'left';
      }
    }
  }

  function truss() {
    const tL = sx(R + .3), tR = sx(R + 2.4), yT = sy(DT + 1.9), yB = sy(0);
    if (tR < -50 && sx(-DECK - 3) < -50) return;
    ctx.strokeStyle = '#202226'; ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.strokeRect(tL, yT, tR - tL, yB - yT); ctx.lineWidth = 2.5;
    const n = Math.round(DT / 1.7), hs = (yB - yT) / n;
    for (let i = 0; i < n; i++) { const y = yT + i * hs; ctx.beginPath(); ctx.moveTo(tL, y); ctx.lineTo(tR, y + hs); ctx.moveTo(tR, y); ctx.lineTo(tL, y + hs); ctx.moveTo(tL, y); ctx.lineTo(tR, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(32,34,38,.85)'; ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) { const a = -Math.PI / 2 + i * Math.PI / 6, b = a + Math.PI / 6; ctx.beginPath(); ctx.moveTo(sx(R * Math.cos(a) * 1.02), sy(R + R * Math.sin(a) * 1.02)); ctx.lineTo(tL, sy(R + R * Math.sin(b))); ctx.stroke(); }
    const dL = sx(-DECK - .5), dR = tR, y1 = sy(DT + .75), y2 = sy(DT + 2.1);
    ctx.strokeStyle = '#202226'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(dL, y1); ctx.lineTo(dR, y1); ctx.moveTo(dL + 12, y2); ctx.lineTo(dR, y2); ctx.stroke();
    ctx.lineWidth = 2.5;
    for (let x = dL + 12, i = 0; x < dR; x += 30, i++) { ctx.beginPath(); ctx.moveTo(x, i % 2 ? y1 : y2); ctx.lineTo(x + 30, i % 2 ? y2 : y1); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); }
    ctx.fillStyle = '#d4232b'; ctx.fillRect(dL, y1, dR - dL, 10); ctx.fillStyle = '#7a1015'; ctx.fillRect(dL, y1 + 10, dR - dL, 4);
    ctx.fillStyle = '#141517'; ctx.fillRect(dL - 4, sy(DT + 2.2), 8, sy(DT + .4) - sy(DT + 2.2));
  }

  function track() {
    const pts = [];
    for (let x = -9; x < 0; x += .5) pts.push([x, 0]);
    for (let i = 0; i <= 60; i++) { const th = -Math.PI / 2 + i / 60 * Math.PI; pts.push([R * Math.cos(th), R + R * Math.sin(th)]); }
    const draw = (w, c, o) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.lineJoin = 'round'; ctx.beginPath(); pts.forEach(([x, y], i) => { const X = sx(x), Y = sy(y) + o; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke(); };
    draw(34, '#b9161e', 2); draw(26, '#c9ccd0', 0); draw(18, '#dfe1e4', -2);
    ctx.setLineDash([16, 18]); draw(1.5, '#f7f7f7', -2); ctx.setLineDash([]);
  }

  function drawCar() {
    if (st.phase === 'ended' && !st.ok) return;
    const img = carSprite(G.skin), X = sx(st.x), Y = sy(st.y); ctx.save();
    if (st.phase === 'fly' || st.phase === 'ended') { ctx.translate(X, Y - CH / 2 + 2); ctx.scale(st.mir, st.roll); ctx.drawImage(img, -CL / 2 - 12, -CH / 2 - 12); }
    else { ctx.translate(X, Y); ctx.rotate(-st.rot); ctx.scale(st.mir, st.roll); ctx.drawImage(img, -CL / 2 - 12, -CH - 12 + 2); }
    ctx.restore();
  }

  function particles() {
    for (const q of parts) {
      const a = Math.max(0, q.l / q.m);
      if (q.k === 'jet') { ctx.fillStyle = `rgba(235,238,242,${a * .8})`; ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), q.r, 0, 7); ctx.fill(); }
      else if (q.k === 'wind') { ctx.strokeStyle = `rgba(255,255,255,${a * .35})`; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx(q.x), sy(q.y)); ctx.lineTo(sx(q.x) - Math.sign(q.vx) * 40, sy(q.y)); ctx.stroke(); }
      else {
        const g = ctx.createRadialGradient(sx(q.x), sy(q.y), 0, sx(q.x), sy(q.y), q.r);
        g.addColorStop(0, `rgba(255,250,200,${a})`); g.addColorStop(.4, `rgba(255,170,40,${a * .9})`); g.addColorStop(1, 'rgba(200,40,20,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx(q.x), sy(q.y), q.r, 0, 7); ctx.fill();
      }
    }
    for (const d of debris) {
      ctx.save(); ctx.translate(sx(d.x), sy(d.y) - d.h / 2); ctx.rotate(d.a);
      if (d.wheel) { ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0, 0, 10, 0, 7); ctx.fill(); ctx.fillStyle = '#5b6068'; ctx.beginPath(); ctx.arc(0, 0, 5, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = d.c; ctx.strokeStyle = 'rgba(0,0,0,.4)'; ctx.beginPath(); ctx.moveTo(-d.w / 2, -d.h / 2); ctx.lineTo(d.w / 2, -d.h / 3); ctx.lineTo(d.w / 3, d.h / 2); ctx.lineTo(-d.w / 2, d.h / 3); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.restore();
    }
    for (const c of confetti) {
      if (c.trail.length < 2) continue; ctx.strokeStyle = c.c; ctx.lineWidth = c.lw; ctx.lineCap = 'round'; ctx.beginPath();
      c.trail.forEach(([x, y], i) => { const X = sx(x), Y = sy(y); i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); }); ctx.stroke();
    }
  }

  function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x, y, w, h, r) : ctx.rect(x, y, w, h); }
  function hud() {
    const x = 68, y = 80, w = 440, h = 96;
    ctx.fillStyle = 'rgba(28,30,34,.88)'; rr(x, y, w, h, 3); ctx.fill();
    const p = st.phase; let label, sub;
    if (p === 'ready' || p === 'drive' || p === 'track') { label = 'HOLD TO BRAKE'; sub = 'HOLD TO SLOW THE FALL'; }
    else if (p === 'fly') label = st.thr ? 'THRUST ON' : st.gas <= 0 ? 'EMPTY - COASTING' : 'COASTING';
    else { label = 'FLIGHT ENDED'; sub = st.ok ? (st.onPad ? 'SOFT LANDING - ON THE PAD' : 'SOFT LANDING - CAR INTACT') : `HARD LANDING ${st.impact.toFixed(1)} m/s - CAR DESTROYED`; }
    ctx.fillStyle = '#eef3f6'; ctx.font = '800 17px Inter,sans-serif'; ctx.textBaseline = 'middle';
    const gt = `GAS ${Math.round(st.gas)}%`; ctx.fillText(gt, x + 16, y + 24); ctx.fillText(label, x + 16 + ctx.measureText(gt).width + 20, y + 24);
    ctx.fillStyle = '#1e2b33'; ctx.fillRect(x + 16, y + 46, w - 32, 10);
    ctx.fillStyle = st.gas < 15 ? '#ff5a4f' : '#22d6f2'; ctx.fillRect(x + 16, y + 46, (w - 32) * st.gas / 100, 10);
    if (st.gasMax < 100) { ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x + 16 + (w - 32) * st.gasMax / 100, y + 44, 2, 14); }
    ctx.fillStyle = '#dfe5e9'; ctx.font = '600 13px Inter,sans-serif';
    if (!sub) { sub = `HEIGHT ${Math.max(0, st.y).toFixed(1)} m     DESCENT ${Math.max(0, -st.vy).toFixed(1)} m/s`; if (cfg.wind) sub += `     WIND ${st.wind < 0 ? '←' : '→'} ${Math.abs(st.wind).toFixed(1)}`; }
    ctx.fillText(sub, x + 16, y + 77);
    // level chip
    ctx.fillStyle = 'rgba(28,30,34,.88)'; rr(x, 34, w, 34, 3); ctx.fill();
    ctx.fillStyle = '#f3e14a'; ctx.font = '800 15px Inter,sans-serif'; ctx.fillText(`LEVEL ${G.level}`, x + 16, 51);
    ctx.fillStyle = '#eef3f6'; ctx.fillText(`x${(1 + .25 * (G.level - 1)).toFixed(2)} COMBO`, x + 120, 51);
    ctx.textAlign = 'right'; ctx.fillText(`SCORE ${G.score.toLocaleString()}`, x + w - 16, 51); ctx.textAlign = 'left';
    if (p === 'ready') {
      ctx.textAlign = 'center'; ctx.font = '800 22px Inter,sans-serif';
      ctx.fillStyle = `rgba(255,255,255,${.65 + .35 * Math.sin(st.t * 5)})`; ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 8;
      ctx.fillText('TAP TO LAUNCH', W / 2, 640); ctx.shadowBlur = 0;
      ctx.font = '600 14px Inter,sans-serif'; ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.fillText(`Drop ${cfg.top.toFixed(1)} m · ${cfg.gas}% gas${cfg.wind ? ' · wind up to ' + cfg.wind.toFixed(1) : ''}`, W / 2, 672);
      ctx.fillText('Hold to fire thrusters. Touch down under 2.0 m/s.', W / 2, 694);
      ctx.textAlign = 'left';
    }
  }

  function frame(t) {
    const dt = Math.min(.033, (t - last) / 1000 || 0); last = t;
    if (G.active) update(dt);
    ctx.save(); if (shake) ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake);
    if (G.bg) ctx.clearRect(-20, -20, W + 40, H + 40); else ctx.drawImage(bgc, 0, 0);
    truss(); road(); track(); particles(); drawCar();
    ctx.restore(); hud(); requestAnimationFrame(frame);
  }

  setupDrop(); requestAnimationFrame(frame);
  return {
    G,
    newRun() { G.level = 1; G.score = 0; G.active = true; setupDrop(); },
    nextLevel(add) { G.score += add; G.level++; setupDrop(); },
    setSkin(s) { G.skin = s; },
    setBg(on) { G.bg = on; },
    pause(v) { G.active = !v; },
    peek() { return st; },
  };
}

window.RoadsterDrop = { create, SKINS, carSprite, levelConfig };
})();
