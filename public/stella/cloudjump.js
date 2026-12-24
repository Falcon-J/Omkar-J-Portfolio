/* Cloud jump: an opt-in bonus game. Stella bounces up the clouds collecting treats.
   Loaded only when someone turns it on (or presses play), so the page pays nothing otherwise.
   The page's own sky turns into the game: the page fades into sky, Stella leaps in from where
   she is standing, and when you leave the sky fades back to the page.
   Uses the page's Stella sprites (SPRITES) and theme (html[data-theme]).
   The play field is always 180 units wide, so a phone and a desktop get the same course.
   Type scale: pixel font only at 16px and up; nothing under 14px. */
(() => {
if (window.CloudJump) return;
const root = document.documentElement;
const sprites = () => (typeof SPRITES !== 'undefined' ? SPRITES : window.SPRITES) || null;
const light = () => root.dataset.theme === 'light';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const COARSE = matchMedia('(pointer:coarse)').matches;
const FIELD = 180, GRAV = 520, BOUNCE = 252, SPEED = 150;
const STEP = 1 / 120;   // physics always ticks at 120 Hz, so every jump is the same height on any screen or frame rate
const STANCE = .12;     // paws stay on the cloud this long: touch down, absorb, spring
const CX = 16;          // Stella's body centre in her frames; she is about 34 units wide, close to a cloud (38-52)
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = t => 1 - (1 - t) ** 3;
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, k) => a.map((v, i) => Math.round(v + (b[i] - v) * k));
const rgb = c => `rgb(${c})`;

/* ---------- leaderboard: the site's top 10 lives in Vercel Blob behind /api/cloudjump.
   If that isn't reachable (not set up yet, offline), the board falls back to your own
   runs on this device, and says so. A short name only (up to 12 letters or numbers): no accounts or IP addresses. */
const LOCALKEY = 'cj-board', BESTKEY = 'cj-best', INITKEY = 'cj-init', API = '/api/cloudjump';
/* name rules: same as lib/cloudjump.ts (the server checks again) */
const NAME_MAX = 12, NAME_RE = /^(?=.*[A-Z])[A-Z0-9]+( [A-Z0-9]+)*$/;
const BAD_WORD = /^(ASS|FUK|FUC|FCK|SEX|CUM|DIK|DIC|KKK|NIG|FAG|TIT|POO|WTF|XXX|STD|GAY|HOE|PUSSY|ANUS|ANAL|PORN|NAZI|DICK|COCK|TITS|SHIT|PISS)$/;
const BAD_PART = /FUCK|FUK|SHIT|CUNT|NIGG|NIGA|FAGG|BITCH|WHORE|SLUT|RAPE|PENIS|VAGINA|BOOB|DILDO|HITLER|NAZI|RETARD|WANK|TWAT|PORN|PUSSY|COCK|DICKH|ASSHOLE|MOTHERF|KILLYOU|KYS/;
const unleet = s => s.replace(/0/g, 'O').replace(/1/g, 'I').replace(/3/g, 'E').replace(/4/g, 'A').replace(/5/g, 'S').replace(/7/g, 'T');
const rude = n => n.split(' ').some(w => BAD_WORD.test(w) || BAD_WORD.test(unleet(w))) || BAD_PART.test(unleet(n.replace(/ /g, '')));
const store = { get(k){ try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v){ try { localStorage.setItem(k, v); } catch (e) {} } };
const LB = {
  rows: [], live: false,
  local(){ try { const b = JSON.parse(store.get(LOCALKEY)); if (Array.isArray(b)) return b; } catch (e) {} return (window.__cjSample || []).map(([n, s]) => ({ n, s })); },
  async load(){
    try { const r = await fetch(API, { cache: 'no-store' }); const j = r.ok ? await r.json() : null;
      if (j && j.live && Array.isArray(j.board)){ this.live = true; this.rows = j.board; return; } } catch (e) {}
    this.live = false; this.rows = this.local();
  },
  fits(s){ const b = this.rows; return s > 0 && (b.length < 10 || s > b[b.length - 1].s); },
  async add(n, run){
    const s = run.h + run.tr * 10 + run.gd * 50;
    if (this.live){
      try { const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ n, ...run }) });
        const j = await r.json(); if (r.ok && Array.isArray(j.board)){ this.rows = j.board.map(e => ({ ...e, me: j.rank && e === j.board[j.rank - 1] ? 1 : 0 })); return j.rank || 0; }
        if (j && j.error) return { error: j.error }; } catch (e) {}
      return { error: 'The board is busy. Try again in a moment.' };
    }
    const b = this.local(); const e = { n, s, me: Date.now() }; b.push(e); b.sort((a, c) => c.s - a.s); this.rows = b.slice(0, 10);
    store.set(LOCALKEY, JSON.stringify(this.rows)); return this.rows.indexOf(e) + 1;
  }
};
const best = () => +(store.get(BESTKEY) || 0);

/* ---------- markup ---------- */
const CSS = `
.cj{position:fixed;inset:0;width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:transparent;color:var(--fg);overflow:hidden;font:var(--type-body) var(--sans)}
.cj::backdrop{background:transparent}
.cj [hidden]{display:none!important}
.cj canvas.cjv{position:absolute;inset:0;width:100%;height:100%;image-rendering:pixelated;touch-action:none}
.cj canvas.cjv:focus{outline:none}
.cj .cjpad{position:absolute;left:0;right:0;bottom:0;display:none;gap:var(--space-150);padding:var(--space-150) var(--space-150) max(var(--space-150),env(safe-area-inset-bottom))}
.cj.playing .cjpad{display:flex}
.cj .cjpad button{flex:1;display:grid;place-items:center;height:72px;border:1px solid var(--line-ctl);border-radius:var(--r-sheet);background:color-mix(in srgb,var(--bg2) 78%,transparent);color:var(--fg);cursor:pointer;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
.cj .cjpad button.on{background:color-mix(in srgb,var(--accent) 28%,var(--bg2));border-color:var(--accent)}
.cj .cjpad svg{width:28px;height:28px}
@media (pointer:fine){.cj .cjpad{display:none!important}}
.cj .ui{transition:opacity .3s}.cj:not(.in) .ui{opacity:0;pointer-events:none}
.cj .cjhud{position:absolute;left:0;right:0;top:0;display:flex;align-items:flex-start;gap:var(--space-100);padding:max(var(--space-150),env(safe-area-inset-top)) var(--space-150) var(--space-150);pointer-events:none}
.cj .cjhud>*{pointer-events:auto}
.cj .cjsc{margin:0 auto 0 0;display:grid;gap:var(--space-050);padding:var(--space-100) var(--space-200) var(--space-100);border-radius:var(--r-card);background:color-mix(in srgb,var(--bg2) 82%,transparent);border:1px solid var(--line);backdrop-filter:blur(4px)}
.cj .cjsc b{font:600 var(--text-h1)/1 var(--pix);color:var(--fg);font-variant-numeric:tabular-nums;display:inline-block;transform-origin:left center}
.cj .cjsc b.bump{animation:cjb .32s var(--out,ease-out)}
.cj .cjsc span{display:flex;gap:var(--space-200);color:var(--mute);font-size:var(--text-body);line-height:1}
.cj .cjsc i{display:inline-flex;gap:var(--space-100);align-items:center;font-style:normal}
.cj .cjsc canvas{width:14px;height:8px;image-rendering:pixelated}
.cj .tbtn{width:44px;height:44px}
.cj .cjti{position:absolute;left:50%;top:13%;transform:translateX(-50%);width:min(420px,calc(100% - 24px));padding:var(--space-300) var(--space-200) var(--space-150);text-align:center;border-radius:var(--r-sheet);background:radial-gradient(closest-side,color-mix(in srgb,var(--bg) 78%,transparent),color-mix(in srgb,var(--bg) 55%,transparent) 70%,transparent)}
.cj .cjti h2{font:600 3rem/1 var(--pix);margin:0 0 var(--space-150);color:var(--fg);text-shadow:0 2px 0 var(--bg)}
.cj .cjti p{margin:0 0 var(--space-100);color:var(--fg);font-size:var(--text-body);line-height:var(--lh-body);text-shadow:0 1px 0 var(--bg)}
.cj .cjti .tap{display:inline-flex;align-items:center;min-height:48px;margin:var(--space-150) 0 var(--space-100);padding:0 var(--space-200);border:0;border-radius:var(--r);background:var(--accent);color:var(--accent-ink);font:600 var(--type-h3) var(--pix);cursor:pointer}
.cj .cjti .tap:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
@media (prefers-reduced-motion:no-preference){.cj .cjti .tap{animation:cjp 1.6s ease-in-out infinite}}
.cj .cjti .sub{display:flex;justify-content:center;gap:var(--space-050) var(--space-200);flex-wrap:wrap;color:var(--fg);font-size:var(--text-body);line-height:var(--lh-body);opacity:.85}
.cj .lk{margin-top:var(--space-100);font-size:var(--text-body);line-height:var(--lh-body)}
.cj .cjsheet{position:absolute;left:50%;bottom:var(--kb,0px);width:min(460px,100%);max-height:min(calc(90dvh - var(--kb,0px)),680px);overflow:auto;transform:translateX(-50%);background:var(--bg2);border:1px solid var(--line);border-bottom:0;border-radius:var(--r-sheet) var(--r-sheet) 0 0;padding:var(--space-300) var(--space-200) calc(var(--space-200) + env(safe-area-inset-bottom));box-shadow:0 -18px 50px rgba(0,0,0,.28)}
@media (min-width:768px){.cj .cjsheet{bottom:50%;transform:translate(-50%,50%);border-bottom:1px solid var(--line);border-radius:var(--r-sheet);padding:var(--space-300) var(--space-300) var(--space-300)}}
@media (prefers-reduced-motion:no-preference){.cj .cjsheet{animation:cjup .42s var(--out,ease-out) both}}
@media (prefers-reduced-motion:no-preference) and (min-width:768px){.cj .cjsheet{animation-name:cjupd}}
.cj h3{font:600 var(--type-h2) var(--pix);margin:0 0 var(--space-050);color:var(--fg)}
.cj .big{display:flex;align-items:center;gap:var(--space-150);font:600 var(--text-display)/1 var(--pix);color:var(--fg);margin:var(--space-100) 0 var(--space-100);font-variant-numeric:tabular-nums}
.cj .new{padding:var(--space-050) var(--space-150);border-radius:var(--r-chip);background:var(--accent);color:var(--accent-ink);font:600 var(--text-body)/1 var(--pix)}
.cj .brk{display:flex;flex-wrap:wrap;gap:var(--space-100);margin:0 0 var(--space-050);padding:0;list-style:none}
.cj .brk li{padding:var(--space-050) var(--space-150);border-radius:var(--r);background:var(--surface-2);color:var(--fg);font-size:var(--text-body);line-height:var(--lh-body)}
.cj .row{display:flex;flex-wrap:wrap;gap:var(--space-150);margin-top:var(--space-200)}.cj .row .btn{min-height:48px;flex:1 1 auto;justify-content:center;padding-inline:var(--space-200);font-size:var(--text-body);line-height:var(--lh-body)}
.cj form{display:flex;flex-wrap:wrap;gap:var(--space-100);margin:var(--space-200) 0 0;padding:var(--space-200);border-radius:var(--r-card);background:var(--surface-2)}
.cj label{flex:0 0 100%;font-size:var(--text-body);line-height:var(--lh-body);color:var(--fg)}
.cj input{font:600 var(--type-h3) var(--mono);letter-spacing:.06em;text-transform:uppercase;flex:1 1 9em;width:9em;min-height:48px;padding:0 var(--space-150);border-radius:var(--r);border:1px solid var(--line-ctl);background:var(--bg);color:var(--fg)}
.cj form .btn{min-height:48px;font-size:var(--text-body);line-height:var(--lh-body)}
.cj input:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.cj .err{flex:0 0 100%;color:var(--fg);font-size:var(--text-small);line-height:var(--lh-small);margin:0}.cj .err:empty{display:none}
.cj .none{margin:var(--space-100) 0 0;color:var(--mute);font-size:var(--text-body);line-height:var(--lh-body)}
.cj .lbh{display:flex;justify-content:space-between;align-items:baseline;margin-top:var(--space-200)}
.cj .lbh h4{font:600 var(--type-h3) var(--pix);margin:0;color:var(--fg)}.cj .lbh small{color:var(--mute);font-size:var(--text-small);line-height:var(--lh-small)}
.cj ol{list-style:none;margin:var(--space-100) 0 0;padding:0;font-size:var(--text-body);line-height:var(--lh-body);counter-reset:r}
.cj ol li{display:grid;grid-template-columns:30px 1fr auto;gap:var(--space-100);align-items:center;min-height:36px;padding:0 var(--space-150);border-radius:var(--r);counter-increment:r}
.cj ol li::before{content:counter(r);color:var(--mute);font-weight:600}
.cj ol li:nth-child(-n+3)::before{color:var(--accent)}
.cj ol li:nth-child(odd){background:var(--surface-2)}
.cj ol li.me{outline:2px solid var(--accent);outline-offset:-2px}
.cj ol li b{font:600 var(--type-body) var(--mono);letter-spacing:.06em;color:var(--fg);overflow-wrap:anywhere}.cj ol li span{color:var(--fg);font-variant-numeric:tabular-nums}
.cj .cjtop{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(380px,calc(100% - 32px));max-height:calc(100dvh - 120px);overflow:auto;background:var(--bg2);border:1px solid var(--line);border-radius:var(--r-sheet);padding:var(--space-100) var(--space-200) var(--space-200);box-shadow:0 24px 60px rgba(0,0,0,.3)}
.cj .cjpz{position:absolute;inset:0;display:grid;place-items:center;align-content:center;gap:var(--space-200);background:color-mix(in srgb,var(--bg) 45%,transparent);text-align:center}
.cj .cjpz h3{font-size:var(--text-h1);line-height:var(--lh-h1)}.cj .cjpz .row{justify-content:center;margin:0}.cj .cjpz .row .btn{flex:0 0 auto}
.cj .pop{position:absolute;transform:translate(-50%,-100%);font:600 var(--type-h3) var(--pix);color:var(--fg);text-shadow:0 2px 0 var(--bg),0 0 6px var(--bg);pointer-events:none}
.cj .pop.gold{color:var(--accent);font-size:var(--text-h2);line-height:var(--lh-h2)}
@media (prefers-reduced-motion:no-preference){.cj .pop{animation:cjpop .8s ease-out forwards}}
@keyframes cjpop{0%{opacity:0;transform:translate(-50%,-60%) scale(.7)}20%{opacity:1;transform:translate(-50%,-100%) scale(1.1)}100%{opacity:0;transform:translate(-50%,-260%)}}
@keyframes cjb{40%{transform:scale(1.22)}}
@keyframes cjp{50%{transform:translateY(-3px)}}
@keyframes cjup{from{transform:translate(-50%,100%)}}
@keyframes cjupd{from{opacity:0;transform:translate(-50%,calc(50% + 24px))}}
`;
const HTML = `
<canvas class="cjv" aria-hidden="true" tabindex="-1"></canvas>
<div class="cjpad" aria-hidden="true"><button type="button" data-dir="-1" tabindex="-1"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M15 5v14L6 12z"/></svg></button><button type="button" data-dir="1" tabindex="-1"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M9 5v14l9-7z"/></svg></button></div>
<div class="cjhud ui">
  <p class="cjsc" id="cjsc" hidden aria-hidden="true"><b id="cjs">0</b><span><i id="cjm">0 m</i><i><canvas id="cjti" width="7" height="4"></canvas><i id="cjt">0</i></i></span></p>
  <button class="tbtn" type="button" id="cjpause" aria-label="Pause" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M9 6v12M15 6v12"/></svg></button>
  <button class="tbtn" type="button" id="cjx" aria-label="Close cloud jump"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
</div>
<div class="cjti ui" id="cjready">
  <h2 id="cjh">Cloud jump</h2>
  <p>Steer Stella up the clouds and grab the treats. Grey clouds puff away after one bounce.</p>
  <button class="tap" type="button" id="cjgo">${COARSE ? 'Tap to start' : 'Press Space to start'}</button>
  <p class="sub"><span>${COARSE ? 'steer with the buttons at the bottom' : '← → (or A D) to steer, P to pause'}</span><span id="cjbest"></span></p>
  <button class="btn lk" type="button" id="cjlb1" aria-expanded="false">see the top 10</button>
</div>
<div class="cjtop ui" id="cjtop" hidden role="group" aria-label="Top 10"><div id="cjlbw1"></div><div class="row"><button class="btn" type="button" id="cjtopx">Close</button></div></div>
<div class="cjpz ui" id="cjpaused" hidden><h3>Paused</h3><div class="row"><button class="btn pri" type="button" id="cjres">Resume</button><button class="btn" type="button" id="cjquit">Leave</button></div></div>
<div class="cjsheet ui" id="cjover" hidden role="group" aria-labelledby="cjoh">
  <h3 id="cjoh">Stella floated home</h3>
  <p class="big"><span id="cjfs">0</span><span class="new" id="cjnew" hidden>new best</span></p>
  <ul class="brk" id="cjbreak"></ul>
  <form id="cjform" hidden novalidate><label for="cjin">Top 10! Your name:</label><input id="cjin" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-describedby="cjerr"><button class="btn pri" type="submit">Save</button><p class="err" id="cjerr" aria-live="polite"></p></form>
  <div class="row"><button class="btn" type="button" id="cjagain">Jump again</button><button class="btn" type="button" id="cjback">Back to the site</button></div>
  <div id="cjlbw2"></div>
</div>
<p class="sr" id="cjlive" role="status" aria-live="polite"></p>
`;

let dlg, cv, g, built = false;
const $ = id => dlg.querySelector('#' + id);
function build(){
  if (built) return; built = true;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  dlg = document.createElement('dialog'); dlg.className = 'cj'; dlg.setAttribute('aria-labelledby', 'cjh'); dlg.innerHTML = HTML; document.body.append(dlg);
  cv = dlg.querySelector('canvas'); g = cv.getContext('2d');
  paintTreat($('cjti'));
  $('cjgo').onclick = () => start();
  $('cjagain').onclick = () => start(true);
  $('cjres').onclick = resume; $('cjpause').onclick = pause;
  $('cjx').onclick = $('cjquit').onclick = $('cjback').onclick = close;
  $('cjlb1').onclick = () => toggleTop(true); $('cjtopx').onclick = () => toggleTop(false);
  $('cjform').onsubmit = e => { e.preventDefault(); save(); };
  $('cjin').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').replace(/^ /, '').slice(0, NAME_MAX); $('cjerr').textContent = ''; });
  dlg.addEventListener('cancel', e => { e.preventDefault(); if (!$('cjtop').hidden) toggleTop(false); else if (S.phase === 'play') pause(); else close(); });
  addEventListener('keydown', e => {
    if (!dlg.open) return;
    const k = e.key, tag = e.target.tagName;
    if (k === 'ArrowLeft' || k === 'a') keys.l = 1;
    if (k === 'ArrowRight' || k === 'd') keys.r = 1;
    if (S.phase === 'play' && (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown')){ e.preventDefault(); return; }   // Stella jumps on her own; Space must not pause or press a button
    if (S.phase === 'play' && (k === 'p' || k === 'P')){ e.preventDefault(); pause(); return; }
    if (tag === 'INPUT' || tag === 'BUTTON' && (k === ' ' || k === 'Enter')) return;
    if (k === ' ' || k === 'Enter' || k === 'ArrowUp'){ if (S.phase === 'ready' && $('cjtop').hidden){ e.preventDefault(); start(); } else if (S.phase === 'paused' && k === ' '){ e.preventDefault(); resume(); } }
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && S.phase === 'ready' && $('cjtop').hidden) start();
  });
  addEventListener('keyup', e => { if (e.key === 'ArrowLeft' || e.key === 'a') keys.l = 0; if (e.key === 'ArrowRight' || e.key === 'd') keys.r = 0; });
  cv.addEventListener('pointerdown', () => { if (S.phase === 'ready' && $('cjtop').hidden) start(); });
  // phones: two big buttons at the bottom. Hold one to steer; let go and she stops.
  dlg.querySelectorAll('[data-dir]').forEach(b => {
    const d = +b.dataset.dir, off = () => { if (hold === d) hold = 0; b.classList.remove('on'); };
    b.addEventListener('pointerdown', e => { e.preventDefault(); hold = d; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch (er) {} });
    b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
    b.addEventListener('contextmenu', e => e.preventDefault());
  });
  addEventListener('resize', () => dlg.open && size());
  // phones: when the on-screen keyboard opens, lift the score sheet above it
  const vv = window.visualViewport;
  if (vv){ const kb = () => { const h = Math.max(0, innerHeight - vv.height - vv.offsetTop); dlg.style.setProperty('--kb', h > 80 ? h + 'px' : '0px'); if (h > 80) document.activeElement?.scrollIntoView?.({ block: 'nearest' }); }; vv.addEventListener('resize', kb); vv.addEventListener('scroll', kb); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  addEventListener('blur', () => pause());
}

/* ---------- state ---------- */
let hadLock = false, S = { phase: 'off' }, keys = { l: 0, r: 0 }, hold = 0, acc = 0, running = false, last = 0, opener = null;
let k = 3, VW = 0, VH = 0, ox = 0, stars = [], far = [], cat = null, fade = 0, fadeTo = 0, onFaded = null;
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function size(){
  k = innerWidth < 768 ? 2 : 3; VW = Math.ceil(innerWidth / k); VH = Math.ceil(innerHeight / k);
  cv.width = VW; cv.height = VH; g.imageSmoothingEnabled = false; ox = Math.round((VW - FIELD) / 2);
  stars = []; for (let i = 0; i < VW * VH / 600; i++) stars.push([Math.random() * VW | 0, Math.random() * VH | 0, Math.random()]);
  // a slow back layer of big faint clouds, across the whole screen, for depth
  far = []; for (let i = 0; i < Math.max(4, VW / 60 | 0); i++) far.push(cloud(Math.random() * VH * 2, 'far', Math.random() * VW));
}
// Stella: measure the jump frame once so the bounce lands on her paws, not her canvas box
/* Stella's jump cycle, page-sized (36x26) and drawn 1:1 so her pixels stay square, with the page's own face.
   Four legs in every frame: near legs in the main orange, far legs a shade darker.
   land: front legs straight and planted, hind legs swinging under.  crouch: hips drop, legs bend to absorb and spring.  up: hind legs drive back, front legs reach forward.
   top: all four tucked under, tail curling up.  down: front paws reach for the cloud, tail up for balance.
   Poses follow the usual feline leap breakdown: compressed crouch, full stretch on take-off, tuck at the peak. */
function catInfo(){
  if (typeof Cat === 'undefined') return null;
  const tilt = (c, x0, y0, x1, y1) => {          // a sloped boxy body with stripes and a white chest
    c.line(x0, y0, x1, y1, 7, 'K');
    const n = 4; for (let i = 1; i < n; i++){ const t = i / (n + 1.5), x = Math.round(x0 + (x1 - x0) * t), y = Math.round(y0 + (y1 - y0) * t); c.rect(x, y - 3, 1, 3, 'S'); }
    c.line(x1 - 1, y1 + 1, x1 - 3, y1 + 2, 3, 'W');
  };
  const near = (c, a, b, px, py) => { c.line(a[0], a[1], b[0], b[1], 2, 'K'); c.rect(px, py, 2, 2, 'W'); };
  const far  = (c, a, b, px, py) => { c.line(a[0], a[1], b[0], b[1], 2, 'D'); c.rect(px, py, 2, 2, 'G'); };
  const near2 = (c, a, k, b) => { c.line(a[0], a[1], k[0], k[1], 2, 'K'); c.line(k[0], k[1], b[0], b[1], 2, 'K'); c.rect(b[0] - 1, b[1], 3, 1, 'W'); };
  const far2  = (c, a, k, b) => { c.line(a[0], a[1], k[0], k[1], 2, 'D'); c.line(k[0], k[1], b[0], b[1], 2, 'D'); c.rect(b[0] - 1, b[1], 3, 1, 'G'); };
  const F = {
    // gather: everything folded, head up at the target
    // absorb: hips drop, hind legs fold at the hock, front elbows bend; head stays level
    crouch(){ const c = new Cat();
      far2(c, [12, 18], [15, 21], [13, 24]); far2(c, [24, 18], [23, 21], [25, 24]);
      tail(c, [[7, 16], [4, 18], [2, 20], [1, 22]]);
      body(c, 5, 13, 21, 8);
      near2(c, [8, 18], [11, 21], [9, 24]); near2(c, [21, 18], [20, 21], [22, 24]);
      head(c, 19, 4, {}); return c; },
    // touch-down: front legs straight and planted, hind legs swinging forward to land under the hips
    land(){ const c = new Cat();
      far2(c, [11, 16], [14, 20], [14, 23]); far(c, [23, 17], [24, 23], 24, 23);
      tail(c, [[8, 12], [5, 10], [4, 7], [5, 4]]);
      tilt(c, 8, 13, 19, 16);
      near2(c, [8, 16], [11, 20], [11, 23]); near(c, [20, 17], [21, 23], 21, 23);
      head(c, 19, 6, {}); return c; },
    up(){ const c = new Cat();
      far(c, [11, 19], [6, 23], 5, 23); far(c, [21, 15], [28, 18], 28, 18);
      tail(c, [[9, 16], [5, 16], [2, 15], [1, 13]]);
      tilt(c, 9, 17, 20, 12);
      near(c, [9, 19], [3, 23], 2, 23); near(c, [21, 14], [29, 15], 29, 15);
      head(c, 19, 1, {}); return c; },
    top(){ const c = new Cat();
      far(c, [11, 15], [15, 19], 15, 19); far(c, [24, 15], [21, 19], 20, 19);
      tail(c, [[7, 11], [4, 9], [3, 6], [5, 3]]);
      body(c, 5, 9, 21, 7);
      near(c, [8, 15], [12, 19], 12, 19); near(c, [21, 15], [18, 19], 17, 19);
      head(c, 19, 1, {}); return c; },
    down(){ const c = new Cat();
      far(c, [11, 16], [10, 20], 10, 20); far(c, [23, 17], [27, 22], 27, 22);
      tail(c, [[8, 11], [5, 8], [4, 5], [6, 3]]);
      tilt(c, 8, 11, 19, 15);
      near(c, [8, 16], [6, 20], 6, 20); near(c, [20, 17], [23, 22], 23, 22);
      head(c, 19, 5, {}); return c; }
  };
  const out = {}, page = sprites() && sprites().jump;
  // the same Stella as the page: her 8-frame jump (crouch, gather, push off, rise, tuck, reach down, touch down, settle)
  const PAGE = page && page.length === 8 ? { crouch: 1, push: 2, up: 3, top: 4, down: 5, land: 6 } : null;
  for (const [n, fn] of Object.entries(PAGE || F)){
    let full; if (PAGE) full = page[fn]; else { full = document.createElement('canvas'); full.width = FW; full.height = FH; fn().draw(full); }
    const d = full.getContext('2d').getImageData(0, 0, FW, FH).data; let y1 = 0, x0 = FW, x1 = 0;
    for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) if (d[(y * FW + x) * 4 + 3]){ y1 = Math.max(y1, y); x0 = Math.min(x0, x); x1 = Math.max(x1, x); }
    out[n] = { img: full, foot: y1 + 1, w: x1 - x0 + 1 };
  }
  return out;
}

function cloud(y, kind, x){
  const w = kind === 'far' ? 40 + rnd() * 40 | 0 : kind === 'rain' ? 32 + rnd() * 8 | 0 : 38 + rnd() * 14 | 0;
  const c = { x: x != null ? x : rnd() * (FIELD - w), y, w, kind, vx: kind === 'drift' ? (rnd() < .5 ? -1 : 1) * (10 + rnd() * 12) : 0, gone: 0, sq: 0, puffs: [] };
  for (let bx = 2; bx < w - 5;){ const pw = 6 + rnd() * 6 | 0, mid = 1 - Math.abs((bx + pw / 2) / w - .5) * 2, ph = 2 + Math.round(mid * (kind === 'far' ? 7 : 4) + rnd() * 2); c.puffs.push([bx, -ph, pw, ph + 1]); bx += pw - 2; }
  return c;
}
function grow(){
  // keep the course one screen ahead. Path clouds are always solid; grey ones are extras.
  while (S.top > S.cam - VH * 1.2){
    const h = (S.y0 - S.top) / 10, d = clamp(h / 300, 0, 1);
    const y = S.top - (lerp(22, 38, d) + rnd() * 6);
    const c = cloud(y, rnd() < lerp(.08, .4, d) ? 'drift' : 'still'); S.clouds.push(c); S.top = y;
    if (h > 25 && rnd() < lerp(.15, .45, d)) S.clouds.push(cloud(y + 12 + rnd() * 10, 'rain'));
    if (rnd() < .38){ const gold = rnd() < .07; S.items.push({ x: clamp(c.x + c.w / 2 + (rnd() - .5) * 30, 6, FIELD - 6), y: y - 16 - rnd() * 18, gold, t: rnd() * 6 }); }
  }
  S.clouds = S.clouds.filter(c => c.y < S.cam + VH + 30 && c.gone < 1);
  S.items = S.items.filter(i => i.y < S.cam + VH + 30 && !i.got);
}
function reset(){
  seed = (Date.now() % 100000) + 7;
  cat = cat || catInfo();
  const y0 = VH - Math.max(40, VH * .18);
  S = { phase: 'ready', x: FIELD / 2, y: y0, vy: 0, vx: 0, face: 1, cam: 0, y0, maxH: 0, treats: 0, gold: 0, clouds: [], items: [], fx: [], top: y0, t: 0, run: 0, land: 0, shake: 0, intro: null };
  const base = cloud(y0, 'still'); base.w = 54; base.x = FIELD / 2 - 27; base.puffs = [];
  for (let bx = 2; bx < 49; bx += 6){ const mid = bx > 8 && bx < 42 ? 3 : 0; base.puffs.push([bx, -(3 + mid), 8, 4 + mid]); }
  S.clouds.push(base);
  grow();
}
const score = () => Math.floor(S.maxH / 10) + S.treats * 10 + S.gold * 50;
function burst(x, y, n, cols, sp, up){
  if (REDUCED) return;
  for (let i = 0; i < n; i++){ const a = up ? -Math.PI * (.15 + .7 * Math.random()) : Math.random() * Math.PI * 2, v = sp * (.5 + Math.random() * .7);
    S.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: .35 + Math.random() * .3, c: cols[i % cols.length] }); }
}

/* ---------- loop ---------- */
function bounceOn(c){
  S.y = c.y; S.vy = 0; S.on = c; S.stance = STANCE; c.sq = 1;
  const P = light() ? PAL.day : PAL.night;
  burst(S.x, c.y, 4, [c.kind === 'rain' ? P.R : P.W], 26, true);
  if (c.kind === 'rain'){ c.gone = .001; burst(c.x + c.w / 2, c.y - 3, 10, [P.R, P.RS], 40); }
}
function step(dt){
  S.t += dt; S.run += dt;
  let want = 0;
  if (keys.l || keys.r) want = (keys.r - keys.l) * SPEED;
  else if (hold) want = hold * SPEED;
  S.vx += (want - S.vx) * Math.min(1, dt * 20);
  if (Math.abs(S.vx) > 8) S.face = S.vx > 0 ? 1 : -1;
  S.x = ((S.x + S.vx * dt) % FIELD + FIELD) % FIELD;
  const py = S.y;
  if (S.stance > 0){   // paws on the cloud: ride it, then spring
    if (S.on){ S.x = ((S.x + S.on.vx * dt) % FIELD + FIELD) % FIELD; S.y = S.on.y; }
    S.stance -= dt; if (S.stance <= 0){ S.stance = 0; S.vy = -BOUNCE; S.on = null; }
  } else { S.vy += GRAV * dt; S.y += S.vy * dt; }
  for (const c of S.clouds){
    if (c.vx){ c.x += c.vx * dt; if (c.x < 0 || c.x + c.w > FIELD){ c.vx *= -1; c.x = clamp(c.x, 0, FIELD - c.w); } }
    if (c.gone) c.gone += dt * 3.5;
    if (!S.stance && S.vy > 0 && !c.gone && py <= c.y + 1 && S.y >= c.y){
      const dx = Math.abs(((S.x - (c.x + c.w / 2)) + FIELD * 1.5) % FIELD - FIELD / 2);
      if (dx < c.w / 2 + 5) bounceOn(c);
    }
  }
  for (const i of S.items){
    i.t += dt;
    const dx = Math.abs(((S.x - i.x) + FIELD * 1.5) % FIELD - FIELD / 2), dy = Math.abs(S.y - 11 - i.y);
    if (!i.got && dx < 14 && dy < 13){
      i.got = 1; if (i.gold) S.gold++; else S.treats++;
      popEl(i.x, i.y - S.cam, i.gold ? '+50' : '+10', i.gold);
      burst(i.x, i.y, i.gold ? 14 : 8, i.gold ? ['#ffd23f', '#fff6c8', '#f4b45e'] : ['#f59a4e', '#ffd9a8'], i.gold ? 60 : 44);
      bump();
    }
  }
  const tgt = Math.min(S.cam, S.y - VH * .6); S.cam = lerp(S.cam, tgt, 1 - Math.exp(-dt * 14));
  S.maxH = Math.max(S.maxH, S.y0 - S.y);
  grow();
  if (S.y - 14 > S.cam + VH) over();
}
function tickFx(dt){
  for (const c of S.clouds) if (c.sq) c.sq = Math.max(0, c.sq - dt * 5);
  if (S.land) S.land = Math.max(0, S.land - dt);
  for (const p of S.fx){ p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; }
  S.fx = S.fx.filter(p => p.t < p.life);
  if (S.shake) S.shake = Math.max(0, S.shake - dt * 2.5);
}
function frame(now){
  if (!running) return;
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  // fade the page into sky (and back out when leaving)
  if (fade !== fadeTo){ fade = REDUCED ? fadeTo : clamp(fade + Math.sign(fadeTo - fade) * dt / .45, 0, 1); if (fade === fadeTo && onFaded){ const f = onFaded; onFaded = null; f(); } }
  if (S.phase === 'play'){ acc += dt; while (acc >= STEP && S.phase === 'play'){ step(STEP); acc -= STEP; } }
  else if (S.phase === 'intro'){
    const it = S.intro, t = clamp((now - it.t0) / it.dur, 0, 1), e = ease(t);
    S.x = lerp(it.x0, it.x1, e); S.y = lerp(it.y0, it.y1, t) - it.h * 4 * t * (1 - t); S.face = it.x1 >= it.x0 ? 1 : -1;
    if (t >= 1){ S.phase = 'ready'; bounceOn(S.clouds[0]); dlg.classList.add('in'); }
  } else if (S.phase === 'ready'){ // idle hop on the first cloud
    S.t += dt; if (S.stance > 0){ S.stance -= dt; if (S.stance <= 0){ S.stance = 0; S.vy = -BOUNCE * .55; } } else { S.vy += GRAV * dt; S.y += S.vy * dt; if (S.y >= S.y0){ S.y = S.y0; S.vy = 0; S.stance = STANCE; S.clouds[0].sq = 1; } }
  } else if (S.phase === 'falling'){
    S.t += dt; S.vy = Math.min(S.vy + GRAV * dt, 260); S.y += S.vy * dt;
    if (S.y > S.cam + VH + 60){ S.phase = 'over'; showOver(); }
  }
  if (S.phase !== 'paused') tickFx(dt);
  draw(); hud();
  requestAnimationFrame(frame);
}

/* ---------- drawing ---------- */
const PAL = {
  day:   { top: '#cfe3ec', low: '#f3efe6', hiTop: '#2c4a78', hiLow: '#8fb4d0', W: '#fffdf8', H: '#ffffff', S: '#e2d6c4', S2: '#cfc0aa', R: '#b9bcc4', RS: '#8d919b', F: '#fffdf8', FA: .5, rail: 'rgba(60,80,110,.18)' },
  night: { top: '#07080f', low: '#141726', hiTop: '#04050a', hiLow: '#0c0e1a', W: '#3a3f55', H: '#5b6280', S: '#262a3a', S2: '#1d2030', R: '#2c2f3b', RS: '#1c1e27', F: '#2a2e40', FA: .7, rail: 'rgba(160,170,210,.14)' }
};
function draw(){
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.clearRect(0, 0, VW, VH);
  if (fade <= 0) return;
  g.globalAlpha = fade;
  const L = light(), P = L ? PAL.day : PAL.night, alt = clamp(S.maxH / 3000, 0, 1);
  const top = mix(hex(P.top), hex(P.hiTop), alt * (L ? .9 : 1)), low = mix(hex(P.low), hex(P.hiLow), alt * (L ? .8 : 1));
  for (let y = 0; y < VH; y += 2){ g.fillStyle = rgb(mix(top, low, y / VH)); g.fillRect(0, y, VW, 2); }
  const sa = (L ? clamp((alt - .55) / .45, 0, 1) : 1) * fade;
  if (sa > 0) for (const [x, y, b] of stars){ const yy = ((y - S.cam * .05) % VH + VH) % VH; g.fillStyle = `rgba(236,231,218,${((.2 + b * .6) * sa).toFixed(2)})`; g.fillRect(x, yy | 0, 1, 1); }
  const sh = S.shake && !REDUCED ? S.shake : 0;
  g.translate(Math.round((Math.random() - .5) * 4 * sh), Math.round((Math.random() - .5) * 4 * sh));
  // back layer: big faint clouds moving slower than the camera
  g.globalAlpha = fade * P.FA;
  for (const c of far){ const y = Math.round(((c.y - S.cam * .3) % (VH * 2) + VH * 2) % (VH * 2) - VH * .3), x = Math.round(((c.x + S.t * 3) % (VW + 80)) - 40);
    g.drawImage(farImg(c, P.F), x, y - 12); }
  g.globalAlpha = fade;
  // the play field's edges: a dotted rail, so you can see where Stella wraps round
  if (ox > 4){ g.fillStyle = P.rail; for (let y = ((-S.cam | 0) % 6 + 6) % 6; y < VH; y += 6){ g.fillRect(ox - 1, y, 1, 3); g.fillRect(ox + FIELD, y, 1, 3); } }
  for (const c of S.clouds) drawCloud(c, P, L);
  for (const i of S.items) if (!i.got) drawTreat(ox + i.x, i.y - S.cam + Math.round(Math.sin(i.t * 3) * 1.5), i.gold);
  if (S.phase !== 'off') drawCat();
  for (const p of S.fx){ g.globalAlpha = fade * (1 - p.t / p.life); g.fillStyle = p.c; g.fillRect(Math.round(ox + p.x), Math.round(p.y - S.cam), 1, 1); }
  g.globalAlpha = fade;
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
}
// back-layer clouds are drawn once, opaque, then laid down faint, so overlapping puffs don't stripe
function farImg(c, col){
  if (c.img && c.col === col) return c.img;
  const im = document.createElement('canvas'); im.width = c.w + 2; im.height = 16; const x = im.getContext('2d'); x.fillStyle = col;
  for (const [dx, dy, w, h] of c.puffs){ x.fillRect(dx + 1, 12 + dy, w - 2, h); x.fillRect(dx, 12 + dy + 1, w, h - 1); } x.fillRect(0, 12, c.w, 3);
  c.img = im; c.col = col; return im;
}
function drawCloud(c, P, L){
  const a = c.gone ? 1 - c.gone : 1; if (a <= 0) return;
  const rain = c.kind === 'rain', x = Math.round(ox + c.x), y = Math.round(c.y - S.cam + c.sq * 2.5), sq = Math.round(c.sq * 1.5);
  g.globalAlpha = fade * a;
  const W = rain ? P.R : P.W, Hi = rain ? P.R : P.H, Sh = rain ? P.RS : P.S, Sh2 = rain ? P.RS : P.S2;
  g.fillStyle = L ? 'rgba(80,90,110,.08)' : 'rgba(0,0,0,.25)'; g.fillRect(x + 3, y + 6, c.w - 6, 2);   // soft shadow
  for (const [dx, dy, w, h] of c.puffs){
    const px = x + dx + (sq ? (dx < c.w / 2 ? -sq : sq) : 0), ph = h - sq;
    g.fillStyle = W; g.fillRect(px + 1, y + dy + sq, w - 2, ph); g.fillRect(px, y + dy + sq + 1, w, ph - 1);
    g.fillStyle = Hi; g.fillRect(px + 2, y + dy + sq, w - 4, 1);
  }
  g.fillStyle = W; g.fillRect(x - sq, y, c.w + sq * 2, 3);
  g.fillStyle = Sh; g.fillRect(x + 1 - sq, y + 3, c.w - 2 + sq * 2, 1);
  g.fillStyle = Sh2; g.fillRect(x + 3 - sq, y + 4, c.w - 6 + sq * 2, 1);
  if (rain){ g.fillStyle = L ? '#7f9bb8' : '#4f6a8a'; for (let i = 4; i < c.w - 3; i += 6){ const ph = ((S.t * 20 + i * 3) % 8) | 0; g.fillRect(x + i, y + 6 + ph, 1, 2); } }
  if (c.vx){ g.fillStyle = L ? 'rgba(120,130,150,.55)' : 'rgba(140,150,190,.45)'; const s = c.vx > 0 ? -1 : 1, ex = s < 0 ? x - 4 : x + c.w + 2; g.fillRect(ex, y - 2, 3, 1); g.fillRect(ex + s * 2, y + 1, 3, 1); }
  g.globalAlpha = fade;
}
const TREAT = ['.OOOO.O', 'OaaaaOO', 'OabaaOO', '.OOOO.O'];
const TCOL = gold => ({ O: gold ? '#6b4a06' : '#5a2a10', a: gold ? '#ffd23f' : '#f59a4e', b: gold ? '#fff6c8' : '#ffc58a' });
function paintTreat(c){ const x = c.getContext('2d'), col = TCOL(false); TREAT.forEach((r, j) => [...r].forEach((ch, i) => { if (col[ch]){ x.fillStyle = col[ch]; x.fillRect(i, j, 1, 1); } })); }
function drawTreat(x, y, gold){
  x = Math.round(x - 3); y = Math.round(y - 2);
  const col = TCOL(gold);
  TREAT.forEach((r, j) => [...r].forEach((ch, i) => { if (col[ch]){ g.fillStyle = col[ch]; g.fillRect(x + i, y + j, 1, 1); } }));
  if (gold){ const t = (S.t * 3 | 0) % 4; g.fillStyle = '#fff6c8'; if (t === 0) g.fillRect(x + 8, y - 2, 1, 1); if (t === 2) g.fillRect(x - 2, y + 5, 1, 1); if (t === 1) g.fillRect(x + 3, y - 3, 1, 1); }
}
function drawCat(){
  const fy = Math.round(S.y - S.cam);
  if (!cat){ g.fillStyle = '#f7922f'; g.fillRect(ox + S.x - 8, fy - 12, 16, 12); return; }
  const f = S.stance ? (S.stance > STANCE * .5 ? cat.land : cat.crouch) : S.vy < -200 && cat.push ? cat.push : S.vy < -130 ? cat.up : S.vy < 70 ? cat.top : cat.down;
  const put = x => { g.save(); g.translate(Math.round(x), fy); g.scale(S.face, 1); g.drawImage(f.img, -CX, -f.foot); g.restore(); };
  const x = ox + S.x; put(x);
  if (S.phase !== 'intro'){ if (S.x < 20) put(x + FIELD); else if (S.x > FIELD - 20) put(x - FIELD); }
}
let lastHud = '';
function hud(){
  if (S.phase === 'off') return;
  const s = score(), m = Math.floor(S.maxH / 10), key = s + '|' + m + '|' + (S.treats + S.gold);
  if (key === lastHud) return; lastHud = key;
  $('cjs').textContent = s; $('cjm').textContent = m + ' m'; $('cjt').textContent = S.treats + S.gold;
}
// score pops are real text, so they stay sharp at any size
function popEl(x, y, t, gold){
  const e = document.createElement('span'); e.className = 'pop' + (gold ? ' gold' : ''); e.textContent = t; e.setAttribute('aria-hidden', 'true');
  e.style.left = (ox + x) * k + 'px'; e.style.top = y * k + 'px'; dlg.append(e); setTimeout(() => e.remove(), 800);
}
function bump(){ if (REDUCED) return; const b = $('cjs'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }

/* ---------- flow ---------- */
function show(id){
  ['cjready', 'cjpaused', 'cjover', 'cjtop'].forEach(n => $(n).hidden = n !== id);
  const p = S.phase === 'play' || S.phase === 'paused';
  $('cjsc').hidden = !(p || S.phase === 'falling'); $('cjpause').hidden = !p; dlg.classList.toggle('playing', S.phase === 'play');
}
function open(from){
  build(); opener = from || null;
  if (dlg.open) return;
  hadLock = root.classList.contains('locked'); dlg.showModal(); root.classList.add('locked');
  size(); reset(); dlg.classList.remove('in');
  $('cjbest').textContent = best() ? 'your best: ' + best() : '';
  LB.load();
  // Stella leaps in from wherever she is on the page
  const el = document.getElementById('stella'), r = el && el.getBoundingClientRect(), base = S.clouds[0];
  const onScreen = r && r.width && r.bottom > 0 && r.top < innerHeight && r.left < innerWidth && r.right > 0;
  const x0 = onScreen ? (r.left + r.width / 2) / k - ox : FIELD / 2, y0 = onScreen ? r.bottom / k : VH + 30;
  S.intro = { x0, y0, x1: base.x + base.w / 2, y1: base.y, h: Math.max(30, (y0 - base.y) * .5 + 30), t0: performance.now() + 380, dur: 700 };
  if (REDUCED){ S.phase = 'ready'; S.x = S.intro.x1; S.y = base.y; dlg.classList.add('in'); } else { S.phase = 'intro'; S.x = x0; S.y = y0; }
  if (el) el.style.visibility = 'hidden';
  fade = 0; fadeTo = 1; show('cjready'); lastHud = ''; hud();
  setTimeout(() => $('cjgo').focus({ preventScroll: true }), REDUCED ? 0 : 1100);
  if (!running){ running = true; last = performance.now(); requestAnimationFrame(frame); }
}
function start(quick){
  if (S.phase === 'intro') return;
  if (quick){ size(); reset(); }
  S.phase = 'play'; acc = 0; S.stance = 0; S.vy = -BOUNCE; S.clouds[0].sq = 1; dlg.classList.add('in');
  show(null); lastHud = ''; hud(); cv.focus({ preventScroll: true });
  live('Go. Steer Stella up the clouds.');
}
function pause(){ if (!dlg || S.phase !== 'play') return; S.phase = 'paused'; keys.l = keys.r = 0; hold = 0; show('cjpaused'); $('cjres').focus(); }
function resume(){ if (S.phase !== 'paused') return; S.phase = 'play'; show(null); last = performance.now(); cv.focus({ preventScroll: true }); }
function close(){
  if (!dlg.open || fadeTo === 0) return;
  dlg.classList.remove('in'); if (S.phase === 'play') S.phase = 'paused'; fadeTo = 0;
  onFaded = () => {
    running = false; dlg.close(); S.phase = 'off';
    if (!hadLock) root.classList.remove('locked');
    const el = document.getElementById('stella'); if (el) el.style.visibility = '';
    if (opener && opener.isConnected) opener.focus({ preventScroll: true });
  };
}
function over(){
  if (S.phase !== 'play') return;
  S.phase = 'falling'; S.shake = 1; keys.l = keys.r = 0; S.vy = Math.max(S.vy, 60);
  show(null);
}
function showOver(){
  const s = score(), b = best(), nb = s > b; if (nb) store.set(BESTKEY, s);
  const n = S.treats + S.gold;
  $('cjnew').hidden = !nb || !b;
  $('cjbreak').innerHTML = `<li>${Math.floor(S.maxH / 10)} m up</li><li>${n} treat${n === 1 ? '' : 's'}</li>${S.gold ? `<li>${S.gold} gold fish</li>` : ''}<li>${nb ? (b ? 'beat ' + b : 'first run') : s === b ? 'ties your best' : 'best ' + b}</li>`;
  const fits = LB.fits(s); $('cjform').hidden = !fits; $('cjerr').textContent = '';
  $('cjagain').classList.toggle('pri', !fits);
  S.saved = false; S.final = s; S.runInfo = { h: Math.floor(S.maxH / 10), tr: S.treats, gd: S.gold, ms: Math.round(S.run * 1000) };
  $('cjlbw2').innerHTML = board(fits ? s : null);
  show('cjover');
  countUp($('cjfs'), s);
  if (fits){ $('cjin').value = store.get(INITKEY) || ''; if (!COARSE) $('cjin').focus({ preventScroll: true }); }   // phones: no surprise keyboard over the score else $('cjagain').focus({ preventScroll: true });
  live(`Run over. Score ${s}.${fits ? ' You made the top 10. Type your name to save it.' : ''}`);
}
function countUp(el, to){
  if (REDUCED || to < 10){ el.textContent = to; return; }
  const t0 = performance.now(); (function f(now){ const t = clamp((now - t0) / 700, 0, 1); el.textContent = Math.round(to * ease(t)); if (t < 1) requestAnimationFrame(f); })(t0);
}
async function save(){
  const v = $('cjin').value.toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/ +/g, ' ').trim();
  if (!v || v.length > NAME_MAX || !NAME_RE.test(v)){ $('cjerr').textContent = `Use 1 to ${NAME_MAX} letters or numbers.`; $('cjin').focus(); return; }
  if (rude(v)){ $('cjerr').textContent = 'Try a different name.'; $('cjin').focus(); return; }
  if (S.saved) return; S.saved = true;
  store.set(INITKEY, v);
  const btn = $('cjform').querySelector('.btn'); btn.disabled = true; $('cjerr').textContent = 'Saving…';
  const rank = await LB.add(v, S.runInfo);
  btn.disabled = false;
  if (rank && rank.error){ S.saved = false; $('cjerr').textContent = rank.error; $('cjin').focus(); return; }
  $('cjerr').textContent = '';
  $('cjform').hidden = true; $('cjagain').classList.add('pri');
  $('cjlbw2').innerHTML = board(); $('cjagain').focus({ preventScroll: true });
  live(rank ? `Saved. You're number ${rank}.` : 'Saved.');
}
function toggleTop(on){ $('cjtop').hidden = !on; $('cjready').hidden = on; $('cjlb1').setAttribute('aria-expanded', on); if (on){ $('cjlbw1').innerHTML = board(); $('cjtopx').focus(); } else $('cjlb1').focus(); }
const esc = t => String(t).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
function board(pending){
  const b = LB.rows.slice(), newest = Math.max(0, ...b.map(x => x.me || 0));
  let rows = b.map(e => `<li${e.me && e.me === newest ? ' class="me"' : ''}><b>${esc(e.n)}</b><span>${+e.s || 0}</span></li>`);
  if (pending != null){ const i = b.findIndex(e => pending > e.s), at = i < 0 ? b.length : i; rows.splice(at, 0, `<li class="me"><b>you</b><span>${pending}</span></li>`); rows = rows.slice(0, 10); }
  const empty = rows.length ? '' : '<p class="none">No scores yet. Be the first.</p>';
  return `<div class="lbh"><h4>${LB.live ? 'Top 10' : 'Your top 10'}</h4><small>${LB.live ? 'your best: ' + best() : 'on this device'}</small></div>${empty}<ol aria-label="Top 10 scores">${rows.join('')}</ol>`;
}
function live(t){ const l = $('cjlive'); l.textContent = ''; setTimeout(() => l.textContent = t, 30); }

window.CloudJump = { open };
if (window.__cjDebug) Object.assign(window.CloudJump, { _state: () => S, _geo: () => ({ k, ox, VH }), _over: () => { S.maxH = 1270; S.treats = 7; S.gold = 1; S.run = 60; S.phase = 'play'; over(); } });
})();
