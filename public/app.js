// Roadster Drop site logic: unlock gate, leaderboard, game flow, garage, share card.
import { create, SKINS, carThumb } from './game3d.js?v=20261212b';
{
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
  // once unlocked the hero's Play now is the only play button: drop the whole unlock section
  $('#unlock').classList.toggle('hidden', on);
  const best = $('#heroBest');
  best.textContent = stats.best ? `Your best: ${stats.best.toLocaleString()} points, level ${stats.bestLevel}` : '';
  best.classList.toggle('hidden', !on || !stats.best);
}
$('#unlockForm').addEventListener('submit', async e => {
  e.preventDefault();
  let url = $('#postUrl').value.trim();
  if (url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  const err = $('#unlockErr'); err.textContent = '';
  if (!POST_RE.some(r => r.test(url))) { err.textContent = 'That doesn’t look like a post link. Copy the link from the post’s Share button and paste it here.'; return; }
  const btn = e.submitter || $('#unlockForm button'); btn.disabled = true;
  let r, j;
  try {
    r = await fetch('/api/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url }) });
    j = await r.json().catch(() => ({}));
  } catch (x) { err.textContent = 'Network error, check your connection and try again.'; btn.disabled = false; return; }
  btn.disabled = false;
  if (!r.ok || !j.ok) { err.textContent = j.error || 'Could not unlock, try again.'; return; }
  // only a failed request is a network error; anything after this is the page's own problem
  store.set('unlocked', true);
  try { refreshGate(); showGame(); } catch (x) { console.error(x); location.reload(); }
});
for (const id of ['#heroPlay', '#navPlay']) $(id).addEventListener('click', e => { if (store.get('unlocked', false)) { e.preventDefault(); showGame(); } });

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
      const sm = document.createElement('small'); sm.textContent = `Level ${r.level} · ${(SKINS[r.skin] || SKINS.white).name}`; nm.append(sm);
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

// ---------- hero: live 3D attract mode ----------
let hero = null;
try { hero = create($('#heroCv'), { demo: true }); hero.setSkin(skin); } catch (e) { console.warn('3D unavailable', e); }

// ---------- game ----------
let engine = null, run = null, runStart = 0;
function ensureEngine() {
  if (engine) return;
  engine = create($('#gcv'), { onEnd });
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
  if (hero) hero.pause(true);
  ensureEngine(); engine.pause(false); hideOvers(); newRun();
}
function showHome() {
  setMenu(false);
  $('#game').classList.add('hidden'); document.body.style.overflow = '';
  if (engine) engine.pause(true);
  if (hero) { hero.setSkin(skin); hero.pause(false); }
  refreshGate(); loadBoard(); loadStats(); renderPeek();
}
function hideOvers() { $('#overLand').classList.add('hidden'); $('#overEnd').classList.add('hidden'); }

function onEnd(res) {
  const before = unlockedSkins();
  if (res.ok) {
    stats.landings++; if (res.pad) stats.pads++;
    stats.bestLevel = Math.max(stats.bestLevel, res.level + 1);
    saveStats();
    $('#lTitle').textContent = res.pad ? 'On the pad' : 'Soft landing';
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
    $('#eBest').textContent = isBest && score > 0 ? 'New personal best' : `Personal best: ${stats.best.toLocaleString()}`;
    $('#pName').value = store.get('name', '');
    $('#subNote').textContent = score > 0 ? '' : 'Land at least once to get on the leaderboard.';
    $('#subBtn').disabled = score <= 0; $('#subBtn').textContent = 'Submit score';
    lastRun = { score, level: res.level };
    $('#overEnd').classList.remove('hidden');
  }
  const fresh = unlockedSkins().filter(s => !before.includes(s));
  if (fresh.length) toast(`New paint unlocked: ${SKINS[fresh[0]].name}`);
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
// one menu button holds Home, Garage, Sound and Background
function setMenu(open) {
  $('#gpanel').classList.toggle('hidden', !open); $('#gscrim').classList.toggle('hidden', !open);
  $('#menuBtn').setAttribute('aria-expanded', open);
  if (engine) engine.G.holding = false;
}
$('#menuBtn').addEventListener('click', () => setMenu($('#gpanel').classList.contains('hidden')));
$('#gscrim').addEventListener('pointerdown', e => { e.preventDefault(); setMenu(false); });
$('#gpanel').addEventListener('click', e => { if (e.target.closest('button,label')) setTimeout(() => setMenu(false), 0); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#gpanel').classList.contains('hidden')) setMenu(false); });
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
    const spr = carThumb(id), cv = document.createElement('canvas'); cv.width = spr.width; cv.height = spr.height; cv.getContext('2d').drawImage(spr, 0, 0);
    const n = document.createElement('b'); n.textContent = SKINS[id].name;
    const s = document.createElement('small'); s.textContent = ok ? (id === skin ? 'Equipped' : 'Tap to equip') : 'Locked: ' + rule;
    b.append(cv, n, s);
    b.addEventListener('click', () => { skin = id; store.set('skin', id); if (engine) engine.setSkin(id); if (hero) hero.setSkin(id); renderGarage(); renderPeek(); });
    box.append(b);
  }
}
$$('[data-garage]').forEach(b => b.addEventListener('click', e => { e.preventDefault(); renderGarage(); $('#dlgGarage').showModal(); }));
function renderPeek() {
  const box = $('#garagePeek'); if (!box) return; box.textContent = ''; const un = unlockedSkins();
  for (const [id, rule] of SKIN_RULES.slice(0, 8)) {
    const f = document.createElement('figure'); if (!un.includes(id)) f.className = 'lock';
    const spr = carThumb(id), cv = document.createElement('canvas'); cv.width = spr.width; cv.height = spr.height; cv.getContext('2d').drawImage(spr, 0, 0);
    const c = document.createElement('figcaption'); c.textContent = un.includes(id) ? SKINS[id].name : rule;
    f.append(cv, c); box.append(f);
  }
  const more = document.createElement('figure'); more.innerHTML = '<button class="btn quiet">Open garage</button>';
  more.querySelector('button').addEventListener('click', () => { renderGarage(); $('#dlgGarage').showModal(); }); box.append(more);
}

$$('dialog').forEach(d => {
  d.querySelector('[data-close]').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
});

// ---------- share card ----------
let shareBlob = null;
function makeCard() {
  const W = 1080, H = 1350, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#0b0b0e'; c.fillRect(0, 0, W, H);
  const F = "Manrope,Inter,Arial,sans-serif";
  // logo: the loop mark, drawn from the same paths as /logo.svg
  c.save(); c.translate(84, 72); c.scale(2, 2); c.lineCap = 'round'; c.lineWidth = 3.4;
  c.strokeStyle = '#f2f1ee'; c.stroke(new Path2D('M3 27H17a10.5 10.5 0 0 0 0-21'));
  c.strokeStyle = '#d4232b'; c.stroke(new Path2D('M17 6H8'));
  c.fillStyle = '#f2f1ee'; c.beginPath(); c.arc(6.5, 15, 2.4, 0, 7); c.fill(); c.restore();
  c.fillStyle = '#f2f1ee'; c.font = `700 40px ${F}`; c.fillText('Roadster Drop', 160, 118);
  c.fillStyle = '#9b9ba3'; c.font = `500 38px ${F}`; c.fillText('I scored', 90, 290);
  c.fillStyle = '#f2f1ee'; c.font = `700 190px ${F}`; c.fillText(lastRun.score.toLocaleString(), 80, 470);
  c.font = `600 42px ${F}`; c.fillText(`Level ${lastRun.level}${lastRun.rank ? '   ·   #' + lastRun.rank + ' worldwide' : ''}`, 90, 550);
  const spr = carThumb(skin, 900, 450); c.drawImage(spr, (W - 900) / 2, 640);
  c.fillStyle = '#24242b'; c.fillRect(90, 1110, W - 180, 2);
  c.fillStyle = '#9b9ba3'; c.font = `500 34px ${F}`; c.fillText('Can you land it softer?', 90, 1190);
  c.fillStyle = '#f2f1ee'; c.font = `600 34px ${F}`; c.fillText(location.host, 90, 1245);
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
refreshGate(); loadBoard(); loadStats(); renderPeek();
if (location.hash === '#play' && store.get('unlocked', false)) showGame();
}
