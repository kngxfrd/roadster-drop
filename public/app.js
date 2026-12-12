// Roadster Drop site logic: unlock gate, leaderboard, game flow, garage, share card, tips.
{
const USDT_ADDRESS = 'TCbzPWQiUbT7L2YkKi3F5ovnBn3b4YUxJe';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];

// ---------- local storage ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem('ld_' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('ld_' + k, JSON.stringify(v)); } catch (e) {} },
};
const stats = Object.assign({ best: 0, bestLevel: 0, landings: 0, pads: 0, runs: 0 }, store.get('stats', {}));
const saveStats = () => store.set('stats', stats);

// ---------- skins ----------
const SKIN_RULES = [
  ['white', 'Free', () => true],
  ['black', '3 soft landings', s => s.landings >= 3],
  ['red', 'Reach level 3', s => s.bestLevel >= 3],
  ['blue', '5 pad landings', s => s.pads >= 5],
  ['gold', 'Reach level 6', s => s.bestLevel >= 6],
  ['neon', 'Score 15,000 in a run', s => s.best >= 15000],
  ['chrome', 'Reach level 10', s => s.bestLevel >= 10],
];
const unlockedSkins = () => SKIN_RULES.filter(r => r[2](stats)).map(r => r[0]);
let skin = store.get('skin', 'white');
if (!unlockedSkins().includes(skin)) skin = 'white';

// ---------- unlock gate ----------
const POST_RE = [
  /^https?:\/\/(www\.|m\.)?tiktok\.com\/@[\w.-]+\/(video|photo)\/\d+/i, /^https?:\/\/(vm|vt)\.tiktok\.com\/[\w-]+\/?/i,
  /^https?:\/\/(www\.)?tiktok\.com\/t\/[\w-]+\/?/i, /^https?:\/\/(www\.)?instagram\.com\/(p|reel|reels|tv)\/[\w-]+/i,
  /^https?:\/\/(www\.|mobile\.)?(x|twitter)\.com\/\w+\/status\/\d+/i, /^https?:\/\/(www\.|m\.)?(facebook\.com|fb\.watch)\/.+/i,
  /^https?:\/\/(www\.)?(youtube\.com\/shorts\/|youtu\.be\/)[\w-]+/i, /^https?:\/\/(www\.)?snapchat\.com\/(spotlight|t)\/[\w-]+/i,
];
function refreshGate() {
  const on = store.get('unlocked', false);
  $('#unlockBox').classList.toggle('hidden', on);
  $('#playBox').classList.toggle('hidden', !on);
  $('#bestLine').textContent = stats.best ? `Your best: ${stats.best.toLocaleString()} points, level ${stats.bestLevel}. Beat it.` : 'Beat your best and climb the board.';
}
$('#unlockForm').addEventListener('submit', async e => {
  e.preventDefault();
  let url = $('#postUrl').value.trim();
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  const err = $('#unlockErr'); err.textContent = '';
  if (!POST_RE.some(r => r.test(url))) { err.textContent = 'That doesn’t look like a post link. Copy the link from the post’s Share button and paste it here.'; return; }
  const btn = e.submitter || $('#unlockForm button'); btn.disabled = true;
  try {
    const r = await fetch('/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { err.textContent = j.error || 'Could not unlock, try again.'; return; }
    store.set('unlocked', true); refreshGate(); showGame();
  } catch (x) { err.textContent = 'Network error, check your connection and try again.'; }
  finally { btn.disabled = false; }
});
$('#playBtn').addEventListener('click', showGame);

// ---------- leaderboard ----------
let period = 'all';
async function loadBoard() {
  const ol = $('#lb');
  try {
    const rows = await (await fetch('/api/leaderboard?period=' + period)).json();
    ol.textContent = '';
    if (!rows.length) { const li = document.createElement('li'); li.className = 'empty'; li.textContent = 'No scores yet. Be the first on the board.'; ol.append(li); return; }
    const me = (store.get('name', '') || '').toLowerCase();
    rows.forEach((r, i) => {
      const li = document.createElement('li'); if (r.name.toLowerCase() === me) li.className = 'me';
      const rk = document.createElement('span'); rk.className = 'rk'; rk.textContent = i + 1;
      const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = r.name;
      const sm = document.createElement('small'); sm.textContent = `Level ${r.level} · ${(RoadsterDrop.SKINS[r.skin] || RoadsterDrop.SKINS.white).name}`; nm.append(sm);
      const sc = document.createElement('span'); sc.className = 'sc'; sc.textContent = Number(r.score).toLocaleString();
      li.append(rk, nm, sc); ol.append(li);
    });
  } catch (e) { ol.innerHTML = '<li class="empty">Leaderboard unavailable right now.</li>'; }
}
$$('.tab').forEach(t => t.addEventListener('click', () => {
  period = t.dataset.period; $$('.tab').forEach(x => x.setAttribute('aria-selected', x === t)); loadBoard();
}));
async function loadStats() {
  try { const s = await (await fetch('/api/stats')).json(); $('#stPlayers').textContent = (s.players || 0).toLocaleString(); $('#stRuns').textContent = (s.runs || 0).toLocaleString(); } catch (e) {}
}

// ---------- hero animation ----------
(function hero() {
  const cv = $('#heroCv'), c = cv.getContext('2d');
  const W = cv.width, H = cv.height, GY = 470;
  let t0 = performance.now();
  function draw(now) {
    const t = ((now - t0) / 1000) % 6;
    const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8d8174'); g.addColorStop(.6, '#4a433e'); g.addColorStop(1, '#221f1d');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    for (const [x, y, r] of [[160, 120, 110], [610, 90, 90]]) { const l = c.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, 'rgba(255,246,225,.85)'); l.addColorStop(1, 'rgba(255,240,210,0)'); c.fillStyle = l; c.fillRect(x - r, y - r, 2 * r, 2 * r); }
    // gantry
    c.strokeStyle = '#1e2024'; c.lineWidth = 4; c.strokeRect(600, 60, 40, GY - 60);
    for (let y = 60; y < GY; y += 34) { c.beginPath(); c.moveTo(600, y); c.lineTo(640, y + 34); c.moveTo(640, y); c.lineTo(600, y + 34); c.stroke(); }
    c.fillStyle = '#d4232b'; c.fillRect(330, 74, 310, 12);
    c.strokeStyle = '#c9ccd0'; c.lineWidth = 20; c.beginPath(); c.arc(470, 280, 195, Math.PI * .5, Math.PI * 1.5, true); c.stroke();
    c.strokeStyle = '#b9161e'; c.lineWidth = 3; c.beginPath(); c.arc(470, 280, 206, Math.PI * .5, Math.PI * 1.5, true); c.stroke();
    // road
    c.fillStyle = '#26292d'; c.fillRect(0, GY - 30, W, 80); c.fillStyle = '#d9a52a'; c.fillRect(0, GY - 26, W, 3); c.fillRect(0, GY + 44, W, 3);
    c.fillStyle = '#e9e9e9'; for (let x = 20; x < W; x += 180) c.fillRect(x, GY + 8, 110, 4);
    // car: falls from deck, thrusts, lands
    const k = Math.min(1, t / 3.6), ease = 1 - Math.pow(1 - k, 2.2);
    const x = 330 - ease * 140, y = 100 + ease * (GY - 100 + 8);
    const img = RoadsterDrop.carSprite(skin);
    if (k > .45 && k < 1) for (let i = 0; i < 6; i++) { c.fillStyle = `rgba(235,238,242,${.6 - i * .09})`; c.beginPath(); c.arc(x - 45 + (i % 2) * 90, y + 8 + i * 10, 6 + i * 2, 0, 7); c.fill(); }
    c.save(); c.translate(x, y - 25); c.scale(-1, 1); c.drawImage(img, -img.width / 2, -img.height / 2); c.restore();
    if (t > 3.6) { c.fillStyle = 'rgba(28,30,34,.88)'; c.fillRect(W / 2 - 150, 200, 300, 64); c.fillStyle = '#2fd59a'; c.font = '800 22px Inter,sans-serif'; c.textAlign = 'center'; c.fillText('SOFT LANDING', W / 2, 232); c.fillStyle = '#dfe5e9'; c.font = '600 14px Inter,sans-serif'; c.fillText('CAR INTACT', W / 2, 254); c.textAlign = 'left'; }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
})();

// ---------- game ----------
let engine = null, run = null, runStart = 0;
function ensureEngine() {
  if (engine) return;
  engine = RoadsterDrop.create($('#gcv'), { onEnd });
  engine.setSkin(skin);
  if (location.search.includes('debug')) window.__ld = engine;
  engine.G.muted = store.get('muted', false); setMuteLabel();
}
async function newRun() {
  run = null; runStart = Date.now();
  fetch('/api/run', { method: 'POST' }).then(r => r.json()).then(j => { run = j; }).catch(() => {});
  engine.newRun();
}
function showGame() {
  if (!store.get('unlocked', false)) { $('#postUrl').focus(); return; }
  $('#game').classList.remove('hidden'); document.body.style.overflow = 'hidden';
  ensureEngine(); hideOvers(); newRun();
}
function showHome() {
  $('#game').classList.add('hidden'); document.body.style.overflow = '';
  if (engine) engine.pause(true);
  refreshGate(); loadBoard(); loadStats();
}
function hideOvers() { $('#overLand').classList.add('hidden'); $('#overEnd').classList.add('hidden'); }

function onEnd(res) {
  const before = unlockedSkins();
  if (res.ok) {
    stats.landings++; if (res.pad) stats.pads++;
    stats.bestLevel = Math.max(stats.bestLevel, res.level + 1);
    saveStats();
    $('#lTitle').textContent = res.pad ? 'Bullseye landing!' : 'Soft landing!';
    $('#lSub').textContent = `Level ${res.level} cleared at ${res.impact.toFixed(1)} m/s.`;
    const L = $('#lLines'); L.textContent = '';
    const add = (a, b, cls) => { const d = document.createElement('div'); if (cls) d.className = cls; const x = document.createElement('span'); x.textContent = a; const y = document.createElement('span'); y.textContent = b; d.append(x, y); L.append(d); };
    add('Landing', '+' + res.base); add('Softness', '+' + res.soft); add('Gas left', '+' + res.gas);
    if (res.padUsed) add('Landing pad', res.pad ? '+' + res.pad : 'missed');
    add('Combo', '×' + res.mult.toFixed(2));
    add('This drop', '+' + res.total.toLocaleString(), 'tot');
    $('#nextBtn').onclick = () => { hideOvers(); engine.nextLevel(res.total); };
    $('#overLand').classList.remove('hidden'); $('#nextBtn').focus();
  } else {
    const score = engine.G.score;
    stats.runs++; stats.bestLevel = Math.max(stats.bestLevel, res.level);
    const isBest = score > stats.best; stats.best = Math.max(stats.best, score); saveStats();
    $('#eSub').textContent = `Hit the road at ${res.impact.toFixed(1)} m/s on level ${res.level}.`;
    $('#eScore').textContent = score.toLocaleString();
    $('#eBest').textContent = isBest && score > 0 ? 'New personal best!' : `Personal best: ${stats.best.toLocaleString()}`;
    $('#pName').value = store.get('name', '');
    $('#subNote').textContent = score > 0 ? '' : 'Land at least once to get on the leaderboard.';
    $('#subBtn').disabled = score <= 0; $('#subBtn').textContent = 'Submit score';
    lastRun = { score, level: res.level };
    $('#overEnd').classList.remove('hidden');
  }
  const fresh = unlockedSkins().filter(s => !before.includes(s));
  if (fresh.length) toast(`New paint unlocked: ${RoadsterDrop.SKINS[fresh[0]].name}! Open the Garage.`);
}
let lastRun = null;

$('#submitForm').addEventListener('submit', async e => {
  e.preventDefault();
  const name = $('#pName').value.trim(), note = $('#subNote');
  if (name.length < 2) { note.textContent = 'Enter a name (2–16 characters).'; return; }
  if (!run) { note.textContent = 'Could not reach the server for this run, so it can’t be submitted.'; return; }
  store.set('name', name); $('#subBtn').disabled = true; note.textContent = 'Submitting…';
  try {
    const r = await fetch('/api/scores', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, score: lastRun.score, level: lastRun.level, skin, runId: run.id, sig: run.sig }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { note.textContent = j.error || 'Could not submit.'; $('#subBtn').disabled = false; return; }
    note.textContent = `Submitted. You're #${j.rank} all time.`; $('#subBtn').textContent = 'Submitted';
    lastRun.rank = j.rank;
  } catch (x) { note.textContent = 'Network error.'; $('#subBtn').disabled = false; }
});
$('#againBtn').addEventListener('click', () => { hideOvers(); newRun(); });
$('#homeBtn').addEventListener('click', showHome);
$('#quitBtn').addEventListener('click', showHome);
function setMuteLabel() { $('#muteBtn').textContent = engine && engine.G.muted ? 'Sound off' : 'Sound on'; }
$('#muteBtn').addEventListener('click', () => { engine.G.muted = !engine.G.muted; store.set('muted', engine.G.muted); setMuteLabel(); });
$('#bgFile').addEventListener('change', e => {
  const f = e.target.files[0]; if (!f) return; const u = URL.createObjectURL(f);
  const img = $('#bgImg'), vid = $('#bgVid');
  if (f.type.startsWith('video')) { vid.src = u; vid.classList.remove('hidden'); img.classList.add('hidden'); vid.play().catch(() => {}); }
  else { img.src = u; img.classList.remove('hidden'); vid.classList.add('hidden'); }
  engine.setBg(true);
});
function toast(msg) {
  const d = document.createElement('div'); d.className = 'unlockToast'; d.textContent = msg; $('#gwrap').append(d); setTimeout(() => d.remove(), 2700);
}

// ---------- garage ----------
function renderGarage() {
  const box = $('#skins'); box.textContent = ''; const un = unlockedSkins();
  for (const [id, rule] of SKIN_RULES) {
    const b = document.createElement('button'); b.className = 'skin'; b.type = 'button';
    const ok = un.includes(id); b.disabled = !ok; b.setAttribute('aria-pressed', id === skin);
    const spr = RoadsterDrop.carSprite(id), cv = document.createElement('canvas'); cv.width = spr.width; cv.height = spr.height; cv.getContext('2d').drawImage(spr, 0, 0);
    const n = document.createElement('b'); n.textContent = RoadsterDrop.SKINS[id].name;
    const s = document.createElement('small'); s.textContent = ok ? (id === skin ? 'Equipped' : 'Tap to equip') : 'Locked: ' + rule;
    b.append(cv, n, s);
    b.addEventListener('click', () => { skin = id; store.set('skin', id); if (engine) engine.setSkin(id); renderGarage(); });
    box.append(b);
  }
}
$$('[data-garage]').forEach(b => b.addEventListener('click', () => { renderGarage(); $('#dlgGarage').showModal(); }));

// ---------- donate ----------
$('#addr').textContent = USDT_ADDRESS;
let qrDone = false;
$$('[data-donate]').forEach(b => b.addEventListener('click', e => {
  e.preventDefault();
  if (!qrDone && window.qrcode) { const q = qrcode(0, 'M'); q.addData(USDT_ADDRESS); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 5, margin: 0 }); qrDone = true; }
  if (!window.qrcode) $('#qr').classList.add('hidden');
  $('#dlgDonate').showModal();
}));
$('#copyAddr').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(USDT_ADDRESS); $('#copyAddr').textContent = 'Copied!'; }
  catch (e) { const r = document.createRange(); r.selectNodeContents($('#addr')); getSelection().removeAllRanges(); getSelection().addRange(r); $('#copyAddr').textContent = 'Selected, press copy'; }
  setTimeout(() => $('#copyAddr').textContent = 'Copy address', 1800);
});
$$('dialog').forEach(d => {
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
});

// ---------- share card ----------
let shareBlob = null;
function makeCard() {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a3530'); g.addColorStop(1, '#121417'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  c.fillStyle = '#26292d'; c.fillRect(0, 900, W, 150); c.fillStyle = '#d9a52a'; c.fillRect(0, 908, W, 5); c.fillRect(0, 1036, W, 5);
  c.fillStyle = '#e9e9e9'; for (let x = 40; x < W; x += 300) c.fillRect(x, 968, 200, 7);
  const spr = RoadsterDrop.carSprite(skin); c.save(); c.translate(W / 2, 880); c.scale(2.6, 2.6); c.drawImage(spr, -spr.width / 2, -spr.height + 12); c.restore();
  c.fillStyle = '#eef3f6'; c.font = '900 64px Archivo,Inter,sans-serif'; c.fillText('ROADSTER', 80, 150); c.fillStyle = '#22d6f2'; c.fillText('DROP', 80 + c.measureText('ROADSTER').width + 8, 150);
  c.fillStyle = '#9aa4ad'; c.font = '700 40px Inter,sans-serif'; c.fillText('I scored', 80, 300);
  c.fillStyle = '#f3e14a'; c.font = '900 190px Archivo,Inter,sans-serif'; c.fillText(lastRun.score.toLocaleString(), 70, 480);
  c.fillStyle = '#eef3f6'; c.font = '800 46px Inter,sans-serif';
  c.fillText(`Level ${lastRun.level}${lastRun.rank ? '  ·  #' + lastRun.rank + ' worldwide' : ''}`, 80, 570);
  c.fillStyle = '#9aa4ad'; c.font = '600 38px Inter,sans-serif'; c.fillText('Can you land it softer?', 80, 640);
  c.fillStyle = '#22d6f2'; c.font = '800 44px Inter,sans-serif'; c.fillText(location.host, 80, 1200);
  return cv;
}
$('#shareBtn').addEventListener('click', () => {
  if (!lastRun) return;
  const cv = makeCard(); const url = cv.toDataURL('image/png');
  $('#sharePrev').src = url; $('#shareDl').href = url; $('#shareNote').textContent = '';
  cv.toBlob(b => { shareBlob = b; }, 'image/png');
  $('#dlgShare').showModal();
});
$('#shareNative').addEventListener('click', async () => {
  const text = `I scored ${lastRun.score.toLocaleString()} on Roadster Drop (level ${lastRun.level}). Can you land it softer? ${location.origin}`;
  try {
    const file = shareBlob && new File([shareBlob], 'roadster-drop-score.png', { type: 'image/png' });
    if (file && navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text });
    else if (navigator.share) await navigator.share({ text, url: location.origin });
    else { await navigator.clipboard.writeText(text); $('#shareNote').textContent = 'Share text copied. Download the card and post it with the text.'; }
  } catch (e) { if (e.name !== 'AbortError') $('#shareNote').textContent = 'Sharing isn’t available here. Download the card instead.'; }
});

// ---------- boot ----------
refreshGate(); loadBoard(); loadStats();
if (location.hash === '#play' && store.get('unlocked', false)) showGame();
}
