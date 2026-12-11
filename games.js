// Your Little Helper — Break room. Five tiny, low-pressure breaks. No scores to chase, no timers to fail.
(() => {
'use strict';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const LS = { get(k, d) { try { const v = localStorage.getItem('ls.g.' + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ls.g.' + k, JSON.stringify(v)); } catch {} } };
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rng = seed => () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const shuffle = (a, r = Math.random) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

const CSS = `
.g-top{display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.g-top>div{flex:1;min-width:200px}
.g-top .acts{display:flex;gap:8px;flex-wrap:wrap}
.mand{display:grid;grid-template-columns:minmax(0,1fr) 200px;gap:20px;align-items:start}
.mand svg{width:100%;max-width:560px;aspect-ratio:1;display:block;margin:0 auto;touch-action:manipulation;background:#fff;border-radius:50%}
.mand path{cursor:pointer;transition:fill .15s}
.pal{display:grid;grid-template-columns:repeat(4,1fr);gap:8px}
.pal button{aspect-ratio:1;border-radius:50%;border:3px solid var(--paper);box-shadow:0 0 0 1.5px var(--line);cursor:pointer;padding:0}
.pal button[aria-pressed=true]{box-shadow:0 0 0 3px var(--ink)}
.pal .er{background:repeating-linear-gradient(45deg,#fff 0 5px,#eee 5px 10px)!important}
@media(max-width:700px){.mand{grid-template-columns:minmax(0,1fr)}.pal{grid-template-columns:repeat(8,1fr)}}
.mem{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;max-width:480px;margin:0 auto}
.mc{aspect-ratio:1;border:0;padding:0;background:none;cursor:pointer;perspective:600px}
.mc .in{position:relative;width:100%;height:100%;transition:transform .35s;transform-style:preserve-3d}
.mc.up .in,.mc.ok .in{transform:rotateY(180deg)}
.mc .f,.mc .b{position:absolute;inset:0;border-radius:14px;backface-visibility:hidden;-webkit-backface-visibility:hidden;display:grid;place-items:center}
.mc .b{background:var(--acc);background-image:radial-gradient(#ffffff40 2px,transparent 2.5px);background-size:14px 14px}
.mc .f{background:var(--soft);transform:rotateY(180deg);border:2px solid var(--line)}
.mc.ok .f{border-color:var(--acc2)}
.mc svg{width:58%;height:58%}
.wd-ans{display:flex;gap:8px;justify-content:center;flex-wrap:wrap;min-height:64px;margin:6px 0 18px}
.wd-tiles{display:flex;gap:8px;justify-content:center;flex-wrap:wrap}
.tile{width:54px;height:58px;border-radius:12px;border:1.5px solid var(--line);background:var(--paper);font:800 26px var(--f);text-transform:uppercase;cursor:pointer;box-shadow:0 3px 0 var(--line);color:var(--ink)}
.tile.slot{background:var(--soft);box-shadow:none;border-style:dashed}
.tile.on{background:var(--acc);border-color:var(--acc);color:#fff;box-shadow:0 3px 0 color-mix(in srgb,var(--acc) 60%,#000)}
.tile[disabled]{opacity:.25;cursor:default}
.shake{animation:shake .35s}
@keyframes shake{25%{transform:translateX(-8px)}50%{transform:translateX(8px)}75%{transform:translateX(-4px)}}
.wd-msg{text-align:center;font-weight:700;min-height:1.6em;margin:8px 0}
.bub{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:8px;max-width:520px;margin:0 auto}
.bb{aspect-ratio:1;border-radius:50%;border:0;cursor:pointer;background:radial-gradient(circle at 34% 30%,#fff 0 12%,color-mix(in srgb,var(--acc2) 30%,#fff) 30%,color-mix(in srgb,var(--acc2) 55%,#fff) 100%);box-shadow:inset -3px -4px 8px #0002,0 2px 4px #0002;transition:transform .1s}
.bb:active{transform:scale(.9)}
.bb.pop{background:color-mix(in srgb,var(--acc2) 16%,var(--soft));box-shadow:inset 2px 3px 6px #0002;cursor:default}
.br-wrap{display:grid;place-items:center;gap:18px;padding:10px 0 20px}
.br-ring{width:min(240px,60vw);aspect-ratio:1;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--acc2) 12%,var(--soft))}
.br-dot{width:40%;aspect-ratio:1;border-radius:50%;background:var(--acc2);opacity:.85;transform:scale(1);transition:transform 4s ease-in-out}
.br-say{font-size:24px;font-weight:800;text-align:center;min-height:1.4em}
`;
let styled = false;
function style() { if (styled) return; styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); }

// ---------- 1. Colour in: a new mandala every day ----------
const PAL = ['#ff8fab', '#ffc2d1', '#ffd6a5', '#fdffb6', '#caffbf', '#9bf6ff', '#a0c4ff', '#bdb2ff', '#ffc6ff', '#e63950', '#3a68d1', '#5a9a3a', '#f2b72e', '#7a4a6a', '#2b2b3a'];
function mandala(seed) {
  const R = rng(seed), C = 200, regs = [];
  const P = (r, a) => `${(C + r * Math.cos(a)).toFixed(2)},${(C + r * Math.sin(a)).toFixed(2)}`;
  const ring = (r1, r2) => `M${C + r2},${C}A${r2},${r2} 0 1 0 ${C - r2},${C}A${r2},${r2} 0 1 0 ${C + r2},${C}ZM${C + r1},${C}A${r1},${r1} 0 1 1 ${C - r1},${C}A${r1},${r1} 0 1 1 ${C + r1},${C}Z`;
  const dot = (r, a, s) => { const [x, y] = P(r, a).split(','); return `M${+x + s},${y}A${s},${s} 0 1 0 ${+x - s},${y}A${s},${s} 0 1 0 ${+x + s},${y}Z`; };
  let rad = 16 + R() * 8;
  regs.push({ d: `M${C + rad},${C}A${rad},${rad} 0 1 0 ${C - rad},${C}A${rad},${rad} 0 1 0 ${C + rad},${C}Z` });
  const counts = [6, 8, 8, 12, 12, 16, 16, 20, 24];
  let k = 0;
  while (rad < 186 && k < 7) {
    const r1 = rad, r2 = Math.min(196, rad + 22 + R() * 16);
    const n = counts[Math.min(counts.length - 1, k + Math.floor(R() * 3))];
    const w = Math.PI / n, off = (k % 2) * w, shape = Math.floor(R() * 4);
    regs.push({ d: ring(r1, r2), ev: true });
    for (let i = 0; i < n; i++) {
      const a = off + i * 2 * w, rm = r1 + (r2 - r1) * .45;
      let d;
      if (shape === 0) d = `M${P(r1, a)}Q${P(rm, a - w * 1.25)} ${P(r2 - 1, a)}Q${P(rm, a + w * 1.25)} ${P(r1, a)}Z`;
      else if (shape === 1) d = `M${P(r1, a)}C${P(r1 + (r2 - r1) * .35, a - w * 1.3)} ${P(r2, a - w * .8)} ${P(r2 - 1, a)}C${P(r2, a + w * .8)} ${P(r1 + (r2 - r1) * .35, a + w * 1.3)} ${P(r1, a)}Z`;
      else if (shape === 2) d = `M${P(r1, a - w * .92)}C${P(r2 + 2, a - w * .92)} ${P(r2 + 2, a + w * .92)} ${P(r1, a + w * .92)}Z`;
      else d = `M${P(r1, a - w * .55)}L${P(r2 - 1, a)}L${P(r1, a + w * .55)}Q${P(r1 + 4, a)} ${P(r1, a - w * .55)}Z`;
      regs.push({ d });
    }
    if (R() < .6 && r2 < 186) { const s = Math.min(5.5, (r2 - r1) * .2); for (let i = 0; i < n; i++) regs.push({ d: dot(r2 - s - 2, off + i * 2 * w + w, s) }); }
    rad = r2; k++;
  }
  return regs;
}
function colouring(el, ctx) {
  const day = todayKey();
  let seed = LS.get('cseed.' + day, hash('mandala' + day));
  let fills = LS.get('cfill.' + seed, {});
  let cur = LS.get('cpen', PAL[0]);
  const draw = () => {
    const regs = mandala(seed);
    el.innerHTML = `<div class="g-top"><div><h2>Colour in</h2><p class="sub">Today’s pattern. Pick a colour, tap a shape. No rules, no wrong colours.</p></div><div class="acts"><button class="btn sm" data-g="new">New pattern</button><button class="btn sm" data-g="clear">Start over</button><button class="btn sm" data-g="save">Save picture</button></div></div>
    <div class="mand"><svg viewBox="0 0 400 400" role="img" aria-label="Colouring pattern" stroke="#3a2a35" stroke-width="1.2" stroke-linejoin="round">${regs.map((r, i) => `<path d="${r.d}" data-i="${i}" fill="${esc(fills[i] || '#ffffff')}"${r.ev ? ' fill-rule="evenodd"' : ''}/>`).join('')}</svg>
    <div><div class="pal">${PAL.map(c => `<button data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${c === cur}"></button>`).join('')}<button class="er" data-c="#ffffff" aria-label="Eraser" aria-pressed="${cur === '#ffffff'}"></button></div><p class="small mute" style="margin:10px 0 0">Your colouring saves by itself. Come back to it anytime today.</p></div></div>`;
  };
  draw();
  const click = e => {
    const p = e.target.closest('path[data-i]');
    if (p) { const i = p.dataset.i; p.setAttribute('fill', cur); if (cur === '#ffffff') delete fills[i]; else fills[i] = cur; LS.set('cfill.' + seed, fills); return; }
    const c = e.target.closest('[data-c]');
    if (c) { cur = c.dataset.c; LS.set('cpen', cur); el.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', b.dataset.c === cur)); return; }
    const g = e.target.closest('[data-g]'); if (!g) return;
    if (g.dataset.g === 'new') { seed = (Math.random() * 4294967296) >>> 0; LS.set('cseed.' + day, seed); fills = LS.get('cfill.' + seed, {}); draw(); }
    if (g.dataset.g === 'clear') { fills = {}; LS.set('cfill.' + seed, fills); draw(); }
    if (g.dataset.g === 'save') {
      const svg = el.querySelector('svg').outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200"');
      const img = new Image(); img.onload = () => { const cv = document.createElement('canvas'); cv.width = cv.height = 1200; const x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 1200, 1200); x.drawImage(img, 0, 0); cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `little-helper-colouring-${day}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); ctx.toast('Saved your picture.'); }); };
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    }
  };
  el.addEventListener('click', click);
  return () => el.removeEventListener('click', click);
}

// ---------- 2. Memory match ----------
const ICONS = [
  ['#e63950', '<path d="M12 21s-7.5-4.6-9.3-9.2C1.4 8.4 3.6 5 7 5c2 0 3.4 1.1 5 3 1.6-1.9 3-3 5-3 3.4 0 5.6 3.4 4.3 6.8C19.5 16.4 12 21 12 21z"/>'],
  ['#f2b72e', '<path d="M12 2.8l2.8 5.8 6.3.9-4.6 4.4 1.1 6.3L12 17.2l-5.6 3 1.1-6.3-4.6-4.4 6.3-.9z"/>'],
  ['#3a68d1', '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/>'],
  ['#5a9a3a', '<path d="M5 19C5 10 11 5 20 4c0 9-5 15-14 15zM5 19l7-7"/>'],
  ['#9b5de5', '<circle cx="12" cy="7" r="3.2"/><circle cx="7" cy="12" r="3.2"/><circle cx="17" cy="12" r="3.2"/><circle cx="12" cy="17" r="3.2"/><circle cx="12" cy="12" r="2.4" fill="#f2b72e"/>'],
  ['#00a6a6', '<path d="M12 3s6 6.6 6 11a6 6 0 0 1-12 0c0-4.4 6-11 6-11z"/>'],
  ['#ff7a3d', '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2" stroke="#ff7a3d" stroke-width="2" stroke-linecap="round"/>'],
  ['#d6337a', '<path d="M4 20l8-16 8 16z"/>']
];
function memory(el, ctx) {
  let deck, open, moves, matched, lock = false;
  const start = () => {
    const picks = shuffle(ICONS).slice(0, 6);
    deck = shuffle([...picks, ...picks].map((ic, i) => ({ ic, k: ICONS.indexOf(ic), i })));
    open = []; moves = 0; matched = 0; draw();
  };
  const draw = () => {
    el.innerHTML = `<div class="g-top"><div><h2>Memory match</h2><p class="sub">Flip two cards at a time and find the pairs. Take it slow.</p></div><div class="acts"><span class="mute small" id="mm">${moves} moves</span><button class="btn sm" data-g="again">New game</button></div></div>
    <div class="mem">${deck.map((c, i) => `<button class="mc" data-i="${i}" aria-label="Card ${i + 1}"><div class="in"><div class="b"></div><div class="f"><svg viewBox="0 0 24 24" fill="${c.ic[0]}">${c.ic[1]}</svg></div></div></button>`).join('')}</div>
    <p class="wd-msg" id="mmsg"></p>`;
  };
  const click = e => {
    if (e.target.closest('[data-g=again]')) { start(); return; }
    const b = e.target.closest('.mc'); if (!b || lock || b.classList.contains('up') || b.classList.contains('ok')) return;
    b.classList.add('up'); open.push(b);
    if (open.length === 2) {
      moves++; el.querySelector('#mm').textContent = moves + ' moves';
      const [a, c] = open, same = deck[a.dataset.i].k === deck[c.dataset.i].k;
      if (same) { a.classList.add('ok'); c.classList.add('ok'); open = []; matched++; if (matched === 6) { el.querySelector('#mmsg').textContent = `All pairs found in ${moves} moves. Nice reset.`; ctx.burst(c); } }
      else { lock = true; setTimeout(() => { a.classList.remove('up'); c.classList.remove('up'); open = []; lock = false; }, 800); }
    }
  };
  el.addEventListener('click', click); start();
  return () => el.removeEventListener('click', click);
}

// ---------- 3. Word of the day ----------
const WORDS = ['bloom', 'cozy', 'sunny', 'gentle', 'breeze', 'cocoa', 'maple', 'cloud', 'garden', 'honey', 'lemon', 'mellow', 'pebble', 'ripple', 'velvet', 'willow', 'meadow', 'candle', 'cookie', 'dream', 'peach', 'river', 'shine', 'smile', 'sprout', 'tulip', 'waves', 'cheer', 'brave', 'calm', 'happy', 'heart', 'lucky', 'magic', 'peace', 'proud', 'relax', 'quiet', 'daisy', 'forest', 'orchid', 'pillow', 'teapot', 'sunset', 'puzzle', 'marble', 'biscuit', 'blanket', 'mango', 'otter', 'panda', 'kitten', 'rainbow', 'cherry', 'clover', 'coffee', 'sparkle', 'giggle', 'hammock', 'picnic'];
function word(el, ctx) {
  const day = todayKey();
  let w, letters, picked, solved, bonus = false;
  const setup = (seedStr) => {
    const r = rng(hash(seedStr)); w = WORDS[Math.floor(r() * WORDS.length)];
    let s; do { s = shuffle(w.split(''), r); } while (s.join('') === w && w.length > 1);
    letters = s.map((ch, i) => ({ ch, i })); picked = [];
    solved = !bonus && LS.get('word.' + day, false);
    draw();
  };
  const draw = () => {
    el.innerHTML = `<div class="g-top"><div><h2>${bonus ? 'Bonus word' : 'Word of the day'}</h2><p class="sub">Unscramble the letters. It’s always something nice.</p></div><div class="acts"><button class="btn sm" data-g="hint">Hint</button><button class="btn sm" data-g="mix">Shuffle</button>${solved ? '<button class="btn sm pri" data-g="bonus">Another one</button>' : ''}</div></div>
    <div class="wd-ans" id="ans">${solved ? w.split('').map(ch => `<span class="tile on" style="display:grid;place-items:center">${esc(ch)}</span>`).join('') : w.split('').map((_, i) => picked[i] != null ? `<button class="tile on" data-u="${i}">${esc(letters[picked[i]].ch)}</button>` : '<span class="tile slot"></span>').join('')}</div>
    ${solved ? '' : `<div class="wd-tiles">${letters.map((l, i) => `<button class="tile" data-p="${i}"${picked.includes(i) ? ' disabled' : ''}>${esc(l.ch)}</button>`).join('')}</div>`}
    <p class="wd-msg">${solved ? (bonus ? 'Got it!' : 'Solved! A new word arrives tomorrow.') : ''}</p>`;
  };
  const check = () => {
    if (picked.length !== w.length) return;
    const guess = picked.map(i => letters[i].ch).join('');
    if (guess === w) { solved = true; if (!bonus) LS.set('word.' + day, true); draw(); ctx.burst(el.querySelector('#ans')); }
    else { const a = el.querySelector('#ans'); a.classList.add('shake'); setTimeout(() => { picked = []; draw(); }, 380); }
  };
  const click = e => {
    const p = e.target.closest('[data-p]'), u = e.target.closest('[data-u]'), g = e.target.closest('[data-g]');
    if (p && !p.disabled) { picked.push(+p.dataset.p); draw(); check(); }
    else if (u) { picked.splice(+u.dataset.u); draw(); }
    else if (g) {
      if (g.dataset.g === 'mix' && !solved) { const free = letters.filter((_, i) => !picked.includes(i)); const pk = picked.map(i => letters[i]); letters = [...pk, ...shuffle(free)]; picked = pk.map((_, i) => i); draw(); }
      if (g.dataset.g === 'hint' && !solved) { const n = picked.findIndex((pi, k) => letters[pi].ch !== w[k]); const keep = n === -1 ? picked.length : n; picked = picked.slice(0, keep); if (keep < w.length) { const idx = letters.findIndex((l, i) => l.ch === w[keep] && !picked.includes(i)); if (idx > -1) picked.push(idx); } draw(); check(); }
      if (g.dataset.g === 'bonus') { bonus = true; setup('bonus' + Math.random()); }
    }
  };
  el.addEventListener('click', click); setup('word' + day);
  return () => el.removeEventListener('click', click);
}

// ---------- 4. Bubble wrap ----------
function bubbles(el, ctx) {
  let total = LS.get('bubbles', 0);
  const sheet = () => {
    el.innerHTML = `<div class="g-top"><div><h2>Bubble wrap</h2><p class="sub">Pop them. That’s it. A fresh sheet appears when you finish.</p></div><div class="acts"><span class="mute small" id="bcount">${total} popped all-time</span><button class="btn sm" data-g="fresh">Fresh sheet</button></div></div>
    <div class="bub">${Array.from({ length: 35 }, (_, i) => `<button class="bb" data-b="${i}" aria-label="Bubble"></button>`).join('')}</div>`;
  };
  const pop = () => { try { const a = ctx.audio(); if (!a) return; const t = a.currentTime, len = .06, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3); const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 900; g.gain.value = .5; s.buffer = buf; s.connect(f).connect(g).connect(a.destination); s.start(t); } catch {} };
  const click = e => {
    if (e.target.closest('[data-g=fresh]')) { sheet(); return; }
    const b = e.target.closest('.bb'); if (!b || b.classList.contains('pop')) return;
    b.classList.add('pop'); b.disabled = true; pop(); total++; LS.set('bubbles', total);
    el.querySelector('#bcount').textContent = total + ' popped all-time';
    if (!el.querySelector('.bb:not(.pop)')) setTimeout(sheet, 600);
  };
  el.addEventListener('click', click); sheet();
  return () => el.removeEventListener('click', click);
}

// ---------- 5. One-minute breathing ----------
function breathe(el) {
  let timer = null, step = 0;
  const PH = [['Breathe in', 1.6], ['Hold', 1.6], ['Breathe out', 1], ['Hold', 1]];
  const draw = () => {
    el.innerHTML = `<div class="g-top"><div><h2>One-minute breathe</h2><p class="sub">Box breathing: in for 4, hold for 4, out for 4, hold for 4. Four rounds.</p></div><div class="acts"><button class="btn sm pri" data-g="go">Start</button><button class="btn sm" data-g="stop">Stop</button></div></div>
    <div class="br-wrap"><div class="br-ring"><div class="br-dot" id="dot"></div></div><div class="br-say" id="say">Ready when you are</div><div class="mute small" id="cnt"></div></div>`;
  };
  const stop = (msg) => { clearInterval(timer); timer = null; const s = el.querySelector('#say'); if (s) s.textContent = msg || 'Ready when you are'; const d = el.querySelector('#dot'); if (d) d.style.transform = 'scale(1)'; const c = el.querySelector('#cnt'); if (c) c.textContent = ''; };
  const go = () => {
    stop(); step = 0; let sec = 4;
    const show = () => { const [txt, sc] = PH[step % 4]; el.querySelector('#say').textContent = txt; el.querySelector('#dot').style.transform = `scale(${sc})`; el.querySelector('#cnt').textContent = `Round ${Math.floor(step / 4) + 1} of 4 · ${sec}`; };
    show();
    timer = setInterval(() => { sec--; if (sec === 0) { step++; sec = 4; if (step >= 16) { stop('Nice. Notice how you feel.'); return; } } show(); }, 1000);
  };
  const click = e => { const g = e.target.closest('[data-g]'); if (!g) return; if (g.dataset.g === 'go') go(); else stop(); };
  el.addEventListener('click', click); draw();
  return () => { clearInterval(timer); el.removeEventListener('click', click); };
}

const ART = {
  colour: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="18" fill="#fff" stroke="#3a2a35"/><g stroke="#3a2a35" stroke-width=".8"><path d="M20 8Q24 14 20 20Q16 14 20 8Z" fill="#ff8fab"/><path d="M32 20Q26 24 20 20Q26 16 32 20Z" fill="#a0c4ff"/><path d="M20 32Q16 26 20 20Q24 26 20 32Z" fill="#caffbf"/><path d="M8 20Q14 16 20 20Q14 24 8 20Z" fill="#ffd6a5"/></g><circle cx="20" cy="20" r="3" fill="#f2b72e"/></svg>',
  memory: '<svg viewBox="0 0 40 40"><rect x="4" y="8" width="14" height="20" rx="3" fill="#e63950" transform="rotate(-8 11 18)"/><rect x="20" y="10" width="14" height="20" rx="3" fill="#fff" stroke="#3a68d1" stroke-width="1.5" transform="rotate(6 27 20)"/><path d="M27 15l1.5 3 3.3.5-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.5z" fill="#f2b72e"/></svg>',
  word: '<svg viewBox="0 0 40 40"><rect x="3" y="13" width="10" height="12" rx="2" fill="#fff" stroke="#7a4a6a"/><rect x="15" y="13" width="10" height="12" rx="2" fill="#e63950"/><rect x="27" y="13" width="10" height="12" rx="2" fill="#fff" stroke="#7a4a6a"/><text x="8" y="22.5" font-size="8" font-weight="800" text-anchor="middle" fill="#7a4a6a" font-family="sans-serif">S</text><text x="20" y="22.5" font-size="8" font-weight="800" text-anchor="middle" fill="#fff" font-family="sans-serif">U</text><text x="32" y="22.5" font-size="8" font-weight="800" text-anchor="middle" fill="#7a4a6a" font-family="sans-serif">N</text></svg>',
  bubbles: '<svg viewBox="0 0 40 40"><g fill="#a0c4ff" stroke="#3a68d1" stroke-width=".8"><circle cx="11" cy="12" r="6"/><circle cx="26" cy="12" r="6"/><circle cx="11" cy="27" r="6"/><circle cx="26" cy="27" r="6" fill="#e6eefc"/></g><g fill="#fff"><circle cx="9" cy="10" r="1.6"/><circle cx="24" cy="10" r="1.6"/><circle cx="9" cy="25" r="1.6"/></g></svg>',
  breathe: '<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="16" fill="none" stroke="#3a68d1" stroke-width="1.2" stroke-dasharray="2 3"/><circle cx="20" cy="20" r="10" fill="#a0c4ff"/><circle cx="20" cy="20" r="5" fill="#3a68d1"/></svg>'
};
const LIST = [
  { key: 'colour', name: 'Colour in', desc: 'A new pattern every day to fill with colour.', tag: 'Daily · as long as you like', art: ART.colour, run: colouring },
  { key: 'memory', name: 'Memory match', desc: 'Flip cards and find the six pairs.', tag: 'About 2 minutes', art: ART.memory, run: memory },
  { key: 'word', name: 'Word of the day', desc: 'Unscramble one cheerful word.', tag: 'Daily · about 1 minute', art: ART.word, run: word },
  { key: 'bubbles', name: 'Bubble wrap', desc: 'Pop, pop, pop. Satisfying and pointless.', tag: 'Any length', art: ART.bubbles, run: bubbles },
  { key: 'breathe', name: 'One-minute breathe', desc: 'Follow the circle for four slow rounds.', tag: '1 minute', art: ART.breathe, run: breathe }
];
window.Games = {
  list: LIST,
  mount(el, key, ctx) { style(); const g = LIST.find(x => x.key === key); if (!g) return () => {}; el.innerHTML = ''; return g.run(el, ctx || { audio: () => null, toast() {}, burst() {} }); }
};
})();
