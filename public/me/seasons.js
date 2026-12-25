/* Seasons (Omkar's side, in the private /me app): plan the festive layer on the home page for the year.
   A calendar button in the header opens one sheet: what visitors see now, the next few festivals, and an
   editor per festival (dates, three effects picked from pictures, Stella's greeting). On a laptop the list
   and the editor sit side by side; on a phone the editor takes the whole sheet.
   You save one festival at a time. Each save sends the schedule to the Blob store through
   /api/season-admin, and the site picks it up within about 5 minutes.
   Dates are India time. Effects come from a fixed library (seasons-data.js, seasons.js), never free code. */
(() => {
  const gear = document.getElementById('gear');
  if (!gear) return;
  const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CAL = I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m12 13 1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1L9 15.3l2-.3z"/>');
  const X = I('<path d="M6 6l12 12M18 6 6 18"/>'), CHEV = I('<path d="m9 18 6-6-6-6"/>'), BACK = I('<path d="m15 18-6-6 6-6"/>'), EXT = I('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>');
  const LABEL = {
    sky: { none: 'none', snow: 'snow', fireworks: 'fireworks', kites: 'kites', tricolour: 'tricolour kites', gulal: 'colour clouds', lanterns: 'lanterns', petals: 'petals', crescent: 'gold crescent', moon: 'silver moon', sun: 'low sun' },
    stella: { none: 'none', santa: 'Santa hat', party: 'party hat', garland: 'garland', splash: 'colour spots', rakhi: 'rakhi', feather: 'feather', dandiya: 'dandiya' },
    patio: { none: 'none', snowlights: 'snow, lights', lights: 'lights', trilights: 'tricolour lights', diyas: 'diyas', kandil: 'kandil, diyas', rangoli: 'rangoli', pookalam: 'pookalam', toran: 'toran', gudi: 'gudi', modak: 'modaks', bonfire: 'bonfire', wheat: 'wheat', splash: 'colour', handi: 'dahi handi' }
  };
  const NONE = { sky: 'none', stella: 'none', patio: 'none' };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = iso => +iso.slice(-2) + ' ' + MON[+iso.slice(-5, -3) - 1];
  const dayNo = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
  const copy = v => JSON.parse(JSON.stringify(v));

  document.head.insertAdjacentHTML('beforeend', `<style>
#seasons{width:min(100%,960px);max-width:960px;height:min(94dvh,780px);max-height:none;padding:0;overflow:hidden;container-type:inline-size}
#seasons .ap{height:100%;display:grid;grid-template-columns:minmax(0,1fr)}
#seasons .ls,#seasons .ed{height:100%;overflow:auto;overscroll-behavior:contain;padding:0 var(--space-200) var(--space-300);position:relative}
#seasons .ed,#seasons .editing .ls{display:none}#seasons .editing .ed{display:block}
#seasons .br{position:sticky;top:0;z-index:3;background:var(--bg2);display:flex;align-items:center;gap:var(--space-100);min-height:64px}
#seasons .br h2,#seasons .br h3{font:600 var(--type-h2) var(--pix);font-variant-ligatures:none;flex:1}#seasons :is(h2,h3):focus{outline:none}
#seasons .xw{display:none}#seasons .back{margin-left:calc(-1*var(--space-100))}#seasons .x{margin-right:calc(-1*var(--space-100))}
#seasons .sw{all:unset;box-sizing:border-box;min-height:44px;display:flex;align-items:center;gap:var(--space-150);cursor:pointer;font-size:var(--text-small);line-height:var(--lh-small);border-radius:var(--r)}
#seasons .sw i{width:44px;height:26px;border-radius:999px;background:var(--line);border:1px solid var(--line-ctl);position:relative}
#seasons .sw i::after{content:"";position:absolute;top:4px;left:4px;width:16px;height:16px;border-radius:50%;background:var(--fg);transition:transform var(--fast)}
#seasons .sw[aria-checked=true] i{background:var(--accent);border-color:var(--accent)}#seasons .sw[aria-checked=true] i::after{transform:translateX(18px);background:var(--accent-ink)}
#seasons canvas{display:block;width:100%;image-rendering:pixelated;border-radius:var(--r);background:var(--bg)}
#seasons .nw{margin-bottom:var(--space-300)}#seasons .nw>div{display:flex;align-items:center;justify-content:space-between;gap:var(--space-150);margin-top:var(--space-150)}
#seasons .nw b{display:block;font:600 var(--type-h3) var(--pix)}#seasons .nw span{color:var(--mute);font-size:var(--text-small);line-height:var(--lh-small)}
#seasons .off .nw canvas,#seasons .off .rs{opacity:.55}
#seasons .cap{font:500 var(--type-small) var(--mono);color:var(--mute);margin-bottom:var(--space-050)}
#seasons .srow{all:unset;box-sizing:border-box;width:calc(100% + 16px);margin-left:calc(-1*var(--space-100));display:grid;grid-template-columns:72px minmax(0,1fr) 18px;gap:var(--space-025) var(--space-200);align-items:center;padding:var(--space-100);border-radius:var(--r-card);cursor:pointer;min-height:60px}
#seasons .srow canvas{grid-row:1/3;border-radius:var(--r-chip)}#seasons .srow b{font-weight:500;font-size:var(--text-body);line-height:var(--lh-body);align-self:end}#seasons .srow small{grid-column:2;font-size:var(--text-small);line-height:var(--lh-small);color:var(--mute);align-self:start}
#seasons .srow>svg{grid-row:1/3;grid-column:3;width:18px;height:18px;color:var(--mute)}
#seasons .srow:hover{background:color-mix(in srgb,var(--fg) 6%,transparent)}
#seasons .q{border-color:transparent;background:none;color:var(--mute);padding:0 var(--space-100);margin-left:calc(-1*var(--space-100))}#seasons .q:hover{color:var(--fg)}
#seasons .btn[disabled]{opacity:1;background:none;border-color:var(--line);color:var(--mute)}
#seasons :is(.sw,.srow,.tile,.tab,input):focus-visible{outline:2px solid var(--accent);outline-offset:2px}
#seasons .mr{display:grid;gap:var(--space-100);margin-top:var(--space-100)}
#seasons .top{display:grid;gap:var(--space-200)}#seasons .f{display:grid;gap:var(--space-200);align-content:start}#seasons .says{margin-top:var(--space-300)}
#seasons .f label{display:grid;gap:var(--space-050);font-size:var(--text-small);line-height:var(--lh-small);color:var(--mute)}
#seasons .f input:not([type=checkbox]){box-sizing:border-box;width:100%;min-height:44px;padding:0 var(--space-150);border:1px solid var(--line-ctl);border-radius:var(--r);background:var(--bg);color:var(--fg);font:400 var(--type-body) var(--sans)}
#seasons .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:var(--space-150)}
#seasons .f .ck{display:flex;align-items:center;gap:var(--space-150);min-height:44px;color:var(--fg);font-size:var(--text-small);line-height:var(--lh-small);margin-top:calc(-1*var(--space-100))}#seasons .ck input{width:22px;height:22px;accent-color:var(--accent)}
#seasons .err{color:var(--bad);font-size:var(--text-small);line-height:var(--lh-small)}#seasons .err:empty{display:none}
#seasons .tabs{display:grid;grid-template-columns:repeat(3,1fr);border-bottom:1px solid var(--line);margin:var(--space-200) 0 var(--space-200)}
#seasons .tab{all:unset;box-sizing:border-box;min-height:44px;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--mute);border-bottom:3px solid transparent;margin-bottom:-1px;font-weight:500;font-size:var(--text-body);line-height:var(--lh-body)}
#seasons .tab[aria-selected=true]{color:var(--fg);border-color:var(--accent)}#seasons .tab:hover{color:var(--fg)}
#seasons .tiles{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:var(--space-150) var(--space-150)}
#seasons .tile{all:unset;box-sizing:border-box;align-self:start;cursor:pointer;font-size:var(--text-small);line-height:var(--lh-small);text-align:center;color:var(--mute);border-radius:var(--r-card)}
#seasons .tile canvas{box-sizing:border-box;border:2px solid transparent;margin-bottom:var(--space-050);border-radius:var(--r-card)}#seasons .tile:hover canvas{border-color:var(--line-ctl)}
#seasons .tile[aria-checked=true]{color:var(--fg);font-weight:500}#seasons .tile[aria-checked=true] canvas{border-color:var(--accent)}
#seasons .tile[aria-checked=true]::after{content:"✓ on";display:block;font-size:var(--text-caption);line-height:var(--lh-caption);color:var(--mute);font-weight:400}
#seasons .ft{position:sticky;bottom:-24px;margin:var(--space-200) 0 calc(-1*var(--space-300));padding:var(--space-150) 0 max(var(--space-200),env(safe-area-inset-bottom));background:var(--bg2);border-top:1px solid var(--line);display:flex;flex-wrap:wrap;gap:var(--space-100);align-items:center;z-index:2}
#seasons .ft p{flex:1 1 100%;font-size:var(--text-small);line-height:var(--lh-small)}#seasons .ft .pri{flex:1}
#seasons .toast{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(88px + env(safe-area-inset-bottom));z-index:9;background:var(--fg);color:var(--bg);border-radius:var(--r-card);padding:var(--space-100) var(--space-200);font-size:var(--text-small);line-height:var(--lh-small);display:flex;gap:var(--space-100);align-items:center;width:max-content;max-width:calc(100% - 32px);min-height:44px;box-sizing:border-box}
#seasons .toast button{all:unset;cursor:pointer;min-height:44px;padding:0 var(--space-100);display:flex;align-items:center;font-weight:500;text-decoration:underline}#seasons .toast button:focus-visible{outline:2px solid var(--bg)}
html[data-theme=dark] #seasons{color-scheme:dark}
@container (min-width:768px){
#seasons .ap{grid-template-columns:320px minmax(0,1fr)}#seasons .ap .ls,#seasons .ap .ed{display:block}#seasons .ap .ed{border-left:1px solid var(--line);padding:0 var(--space-400) var(--space-300)}
#seasons .back,#seasons .ls .x,#seasons .ls .hero,#seasons .nw .btn,#seasons .ap:not(.off) .nw.live{display:none}
#seasons .xw{display:flex}
#seasons .srow[aria-current=true]{background:color-mix(in srgb,var(--fg) 10%,transparent)}
#seasons .top{grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:var(--space-300)}#seasons .two{grid-template-columns:minmax(0,1fr)}#seasons .tiles{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:767px){#seasons{height:100dvh;border-radius:0}#seasons .ls,#seasons .ed{padding-top:env(safe-area-inset-top)}}
@media(prefers-reduced-motion:reduce){#seasons .sw i::after{transition:none}}
</style>`);
  gear.insertAdjacentHTML('beforebegin', `<button class="ib" type="button" id="sbtn" aria-label="Seasons" aria-haspopup="dialog">${CAL}</button>`);
  document.body.insertAdjacentHTML('beforeend', '<dialog id="seasons" aria-label="Seasons"><div class="ap"><div class="ls"><p style="padding:24px 0">Loading…</p></div><div class="ed"></div></div></dialog>');
  const sbtn = document.getElementById('sbtn'), dlg = document.getElementById('seasons'), app = dlg.firstChild, [ls, ed] = app.children;
  const D = () => window.SeasonDays, today = () => D().today(), wide = () => dlg.clientWidth >= 640;

  /* ---------- state ---------- */
  let list = null, on = true, live = false, builtIn = true;   // what the site has; builtIn: no schedule of our own saved yet
  let all = false, cur = null, draft = null, tab = 'sky', asking = false, after = null, busy = false, t = 0, timer = 0, toastT = 0;
  const dirty = () => !!draft && JSON.stringify(draft) !== JSON.stringify(list[cur] || null);
  // when a season falls next: the window it is in now, or the next one to start
  function occurrence(s, from){
    if (!s.from) return null;
    if (s.from.length === 10) return s.to < from ? null : { a: s.from, b: s.to };
    const y = +from.slice(0, 4);
    for (const yy of [y - 1, y, y + 1]){ const a = yy + '-' + s.from, b = (s.to < s.from ? yy + 1 : yy) + '-' + s.to; if (b >= from) return { a, b }; }
    return null;
  }
  const when = (s, o) => !o ? (s.from ? 'needs its next date' : 'needs a date') : o.a === o.b ? fmt(o.a) : o.a.slice(0, 7) === o.b.slice(0, 7) ? +o.a.slice(-2) + ' to ' + fmt(o.b) : fmt(o.a) + ' to ' + fmt(o.b);

  /* ---------- the picture: the site's own seasonal pieces on a small stand-in for the patio ---------- */
  const CAT = { x: 18, y: 4, low: false }, cat = new Image();
  cat.src = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACQAAAAaCAYAAADfcP5FAAACJElEQVR4AcyVvUpDQRCF14gQsFAQbURfwsJCCaiFYCNWPoHYKOoLWNjZaJEqCD6FWIh2sRAsFEwjSWVpo0ggjWi+lbMuNz/sbq5g4GRmZ2fOnLt3NimYf/ZJErQwM/YV8hyheT5XtCCaVCvrBusTZX32Q/KyddGCIGg+LZt+zSSGPPJjECVIjWhAM4ki7oM4++Ths4cfgihBELbqj2a4eGqBT8PD+VF7YrLEszmhoqIFIcoHzUulSXN1fm2wrLXfqL1Z14/ZQJ+vgQXBXdx9MEd3TVwHYtuXP4JcMMDJRdDi7HhHq26xjqQugWhBeg3i+mwd2PmpPjdMcevGgTXzRV62hlgvRAm6fXkf4jX4DRhes3Ti+JvlC+cTJ5caan83entRgqCBmAY0Emr7c+a1fm+xWt6zVmtyqaE2BNGCuL68Chr52FjbNICmWCFGDLVRgiSGa4woh/b8aGaIQYwQgB+DIEEIARAjRtb63vwwMzZGQiKsIJoJWR7iPLWQ3c97XbANdeRty1pN8Pk74KkBv8ba+ytrT4gbkW2AGE4lG9fav2GtsxUjaD/VFhg8boRPKDGcSipxap09oW7FElNq/3Fq3/cVy9v2FJR3o1A+J4iZoIi5AfgpEE9KLTVWEHPEry4BbpJeF+tYwANfbJ3yrSAteLrpiRGDBR9Lx8YHMWFqp2IEP0dcqdYJ4ql4Oh/cPh/99pQHT6oY6pwgFpANCngGwTcAAAD//x3F6h4AAAAGSURBVAMAuziYRJ5Ak0YAAAAASUVORK5CYII=';
  function scene(cv, s, tick, kind){   // kind: '' the big picture, 'mini' a thumbnail, 'cat' Stella close up
    const L = document.documentElement.dataset.theme === 'light', FX = window.SeasonFX, still = RM || tick < 0, g = cv.getContext('2d');
    const [W, H, fence, deck, sx] = kind === 'cat' ? [56, 32, 22, 27, 9] : kind === 'mini' ? [78, 44, 31, 38, 22] : [156, 88, 62, 75, 62];
    if (cv.width !== W || cv.height !== H){ cv.width = W; cv.height = H; }
    const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };
    const sky = g.createLinearGradient(0, 0, 0, fence);
    sky.addColorStop(0, L ? '#dbe9ee' : '#0a0a14'); sky.addColorStop(1, L ? '#f5e7d4' : '#25130d');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    if (kind !== 'cat'){
      if (!L) for (let i = 0; i < (kind ? 7 : 26); i++) R(i * 61 % W, i * 37 % (fence - 10), 1, 1, 'rgba(236,231,218,.35)');
      const kite = s.sky === 'kites' || s.sky === 'tricolour';   // kites keep their distance from the patio, so tell them it is far away
      if (FX) FX.sky(g, { piece: s.sky, W, H: kite ? (kind ? 4 : 26) : fence, hy: kite ? 400 : fence, night: !L, t: tick, reduced: still, phone: true });
      [14, 22, 10, 18, 26, 12, 20, 15, 24, 11, 19].forEach((h, i) => { if (kind) h = h * .55 | 0; R(i * 15 - 4, fence - h + 4, 12, h, L ? '#e4d6bf' : '#171412'); if (!L) for (let k = 0; k < h - 6; k += 5) R(i * 15 - 1 + (i + k) % 3 * 3, fence - h + 7 + k, 1, 2, '#c9a64f'); });
    }
    R(0, fence, W, H - fence, L ? '#cda878' : '#221e1a');
    for (let x = 0; x < W; x += 6) R(x, fence, 1, deck - fence, L ? '#b08a5c' : '#171412');
    R(0, fence, W, 1, L ? '#8d6a42' : '#3a322a'); R(0, deck, W, H - deck, L ? '#a98557' : '#191613'); R(0, deck, W, 1, L ? '#c79f6c' : '#2e2822');
    if (kind !== 'cat'){
      const bulbs = FX && FX.bulbs(s.patio, L) || [L ? '#e07b12' : '#ffd98a'];
      for (let x = 0; x < W; x += 3) R(x, fence - 5 + (x % 24 > 8 && x % 24 < 17 ? 1 : 0), 2, 1, L ? '#8d6a42' : '#4a4035');
      for (let i = 0, x = 6; x < W; x += 12, i++) R(x, fence - 4 + i % 2, 2, 2, bulbs[i % bulbs.length]);
    }
    if (FX) FX.patio(R, { piece: s.patio, W, deckTop: deck, fenceTop: fence, light: L, t: Math.max(0, tick / 2 | 0), reduced: still });
    const sp = document.createElement('canvas'); sp.width = 36; sp.height = 26;
    const q = sp.getContext('2d'); q.drawImage(cat, 0, 0); if (FX) FX.stella(q, s.stella, sp, CAT);
    g.drawImage(sp, sx, deck - 22);
  }
  const showing = () => on ? D().pick(list, today()) : null;
  function paint(){
    const a = ls.querySelector('.hero'), b = ed.querySelector('.hero');
    if (a && a.offsetParent) scene(a, showing() || NONE, t, '');
    if (b && b.offsetParent && draft) scene(b, draft, t, '');
  }

  /* ---------- the list ---------- */
  const order = () => list.map((s, i) => [s, i, occurrence(s, today())]).sort((x, y) => (x[2] ? x[2].a : '9') < (y[2] ? y[2].a : '9') ? -1 : 1);
  function drawList(){
    const now = today(), c = D().pick(list, now), nx = D().next(list, now), w = wide();
    const rows = order().filter(o => w || all || o[0] !== c).slice(0, all ? undefined : w ? 7 : 4);
    app.classList.toggle('off', !on);
    const sub = !live ? 'Saving isn\'t working right now, so changes won\'t be kept.' : !on ? 'Turn it on to bring the festivals back.' : c ? 'On the site until ' + fmt(occurrence(c, now).b) : nx ? esc(nx.season.name) + ' starts ' + fmt(nx.from) : 'Nothing planned.';
    ls.innerHTML = `<div class="br"><h2 tabindex="-1">seasons</h2><button class="sw" type="button" role="switch" aria-checked="${on}" aria-label="Show seasons on the site">${on ? 'on' : 'off'}<i></i></button><button class="ib x" type="button" aria-label="Close seasons">${X}</button></div>
      <div class="nw${c && live ? ' live' : ''}"><canvas class="hero" aria-hidden="true"></canvas><div><p><b>${!on ? 'Off for everyone' : c ? esc(c.name) : 'Nothing on today'}</b><span>${sub}</span></p>${c ? `<button class="btn" type="button" data-i="${list.indexOf(c)}" aria-label="Edit ${esc(c.name)}">edit</button>` : ''}</div></div>
      <h3 class="cap">${all ? 'All festivals' : w && c ? 'Now and next' : 'Coming up'}</h3>
      <div class="rs">${rows.map(([s, i, o]) => `<button class="srow" type="button" data-i="${i}" aria-current="${cur === i}"><canvas aria-hidden="true"></canvas><b>${esc(s.name)}</b><small>${when(s, o)}${o && s.check && dayNo(o.a) - dayNo(now) <= 30 ? ' · confirm' : ''}</small>${CHEV}</button>`).join('')}</div>
      <div class="mr">${all ? '<button class="btn" type="button" data-add>add a festival</button><button class="btn" type="button" data-dates>use built-in dates</button><button class="btn q" type="button" data-all>show fewer</button>' : `<button class="btn" type="button" data-all>show all ${list.length}</button>`}</div>`;
    ls.querySelectorAll('.srow').forEach(b => scene(b.firstChild, list[b.dataset.i], -1, 'mini'));
    paint();
  }
  // back to the start: the list, and on a laptop the first festival beside it
  function reset(){ cur = draft = null; asking = false; app.classList.remove('editing'); drawList(); if (wide() && list.length) open(order()[0][1], false); else ed.innerHTML = ''; }

  /* ---------- the editor ---------- */
  function open(i, focus = true){
    cur = i; draft = list[i] ? copy(list[i]) : { id: 'custom-' + Date.now().toString(36), name: 'New festival', from: '', to: '', ...NONE, greet: '' };
    tab = 'sky'; asking = false; app.classList.add('editing'); drawEditor();
    ls.querySelectorAll('.srow').forEach(b => b.setAttribute('aria-current', +b.dataset.i === i));
    ed.scrollTop = 0; if (focus) ed.querySelector('h3').focus({ preventScroll: true });
  }
  function closeEditor(){
    const i = cur; cur = draft = null; asking = false; app.classList.remove('editing'); drawList();
    if (wide() && list.length) open(list[i] ? i : order()[0][1], false);
    (ls.querySelector(`[data-i="${i}"]`) || ls.querySelector('h2')).focus();
  }
  function drawEditor(){
    const s = draft, yearly = s.from.length === 5, y = +today().slice(0, 4);
    const a = !s.from ? '' : yearly ? y + '-' + s.from : s.from, b = !s.to ? '' : yearly ? (s.to < s.from ? y + 1 : y) + '-' + s.to : s.to;
    ed.innerHTML = `<div class="br"><button class="ib back" type="button" aria-label="Back to seasons">${BACK}</button><h3 tabindex="-1">${esc(s.name)}</h3><button class="ib x xw" type="button" aria-label="Close seasons">${X}</button></div>
      <div class="top"><canvas class="hero" aria-hidden="true"></canvas><div class="f">
        ${s.id.startsWith('custom') ? `<label>Name<input name="name" maxlength="40" value="${esc(s.name)}"></label>` : ''}
        <div class="two"><label>First day<input type="date" name="from" value="${a}"></label><label>Last day<input type="date" name="to" value="${b}"></label></div>
        <label class="ck"><input type="checkbox" name="yearly"${yearly ? ' checked' : ''}>Same dates every year</label><p class="err" role="alert"></p></div></div>
      <div class="tabs" role="tablist" aria-label="Effects">${['sky', 'stella', 'patio'].map(k => `<button class="tab" type="button" role="tab" id="st-${k}" data-t="${k}" aria-controls="stiles" aria-selected="${tab === k}" tabindex="${tab === k ? 0 : -1}">${k === 'stella' ? 'Stella' : k}</button>`).join('')}</div>
      <div id="stiles" role="tabpanel" aria-labelledby="st-${tab}"><div class="tiles" role="radiogroup"></div></div>
      <div class="f says"><label>Stella says, once a visit<input name="greet" maxlength="40" value="${esc(s.greet)}" placeholder="nothing"></label>${list[cur] ? '<div><button class="btn q" type="button" data-rm>remove this festival</button></div>' : ''}</div><div class="ft"></div>`;
    drawTiles(); drawFoot(); paint();
  }
  function drawTiles(){
    const b = ed.querySelector('.tiles'), old = D().PIECES[tab];
    ed.querySelector('#stiles').setAttribute('aria-labelledby', 'st-' + tab); b.setAttribute('aria-label', tab === 'stella' ? 'Stella wears' : tab);
    b.innerHTML = old.map(p => `<button class="tile" type="button" role="radio" data-p="${p}" aria-checked="${draft[tab] === p}" tabindex="${draft[tab] === p ? 0 : -1}"><canvas aria-hidden="true"></canvas>${esc(LABEL[tab][p] || p)}</button>`).join('');
    b.querySelectorAll('.tile').forEach(x => scene(x.firstChild, { ...NONE, [tab]: x.dataset.p }, -1, tab === 'stella' ? 'cat' : 'mini'));
  }
  const siteURL = s => '/?' + new URLSearchParams({ season: 'preview', name: s.name, sky: s.sky, stella: s.stella, patio: s.patio, greet: s.greet || '' });
  function drawFoot(){
    const n = dirty();
    ed.querySelector('.ft').innerHTML = asking ? `<p role="alert">You changed ${esc(draft.name || 'this festival')}. Save it?</p><button class="btn pri" type="button" data-save>save</button><button class="btn" type="button" data-drop>discard</button>`
      : `<a class="btn" href="${esc(siteURL(draft))}" target="_blank" rel="noopener">${EXT}see it on the site</a><button class="btn pri" type="button" data-save${n && !busy ? '' : ' disabled'}>${busy ? 'saving' : n ? 'save' : 'saved'}</button>`;
  }
  function leave(then){ if (!dirty()) return then(); asking = true; after = then; drawFoot(); ed.querySelector('[data-save]').focus(); }

  /* ---------- saving ---------- */
  function toast(text, undo){
    dlg.querySelector('.toast')?.remove(); clearTimeout(toastT);
    const el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status');
    el.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button">undo</button>' : ''}`; dlg.append(el);
    if (undo) el.querySelector('button').addEventListener('click', () => { el.remove(); undo(); });
    toastT = setTimeout(() => el.remove(), undo ? 8000 : 4000);
  }
  // send a schedule; the page's own copy changes only once the site has it
  async function send(next){
    if (!live){ toast('Couldn\'t read your saved dates. Close this and open it again.'); return false; }   // never save over a schedule we haven't seen
    const v = { on, list, builtIn, ...next };
    try {
      const r = await fetch('/api/season-admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on: v.on, seasons: v.builtIn ? null : v.list }) });
      if (r.status === 401){ location.reload(); return false; }
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.saved) throw new Error(j.error);
      ({ on, list, builtIn } = v);
      try { localStorage.setItem(LAST, JSON.stringify({ at: j.at, on, seasons: builtIn ? null : list })); } catch (e) {}
      return true;
    } catch (e) { toast(e.message === 'too many saves' ? 'Too many saves this hour. Try again later.' : 'Couldn\'t save. Nothing changed on the site.'); return false; }
  }
  const change = async next => { if (busy) return false; busy = true; const ok = await send(next); busy = false; return ok; };
  async function save(){
    const s = draft, from = ed.querySelector('[name=from]').value, to = ed.querySelector('[name=to]').value || from;
    const err = !s.name.trim() ? 'Give it a name.' : !from && to ? 'Pick the first day.' : from && to < from ? 'The last day is before the first day.' : from && dayNo(to) - dayNo(from) > 31 ? 'Keep it to a month or less.' : '';
    ed.querySelector('.err').textContent = err; if (err){ asking = false; drawFoot(); ed.querySelector('.err').scrollIntoView({ block: 'nearest' }); return; }
    if (busy) return;
    const i = cur, was = list[i], next = copy(list), v = { ...copy(s), name: s.name.trim(), greet: s.greet.trim() };
    if (was && (was.from !== v.from || was.to !== v.to)) delete v.check;
    next[i] = v; const go = asking && after;
    busy = true; asking = false; drawFoot();
    const ok = await send({ list: next, builtIn: false });
    busy = false;
    if (!ok){ drawFoot(); ed.querySelector('[data-save]').focus(); return; }
    draft = copy(v); drawList(); if (was) drawFoot(); else drawEditor(); toast('Saved. On the site in about 5 minutes.');
    if (go) go(); else ed.querySelector('h3').focus({ preventScroll: true });
  }

  /* ---------- events ---------- */
  dlg.addEventListener('click', async e => {
    const q = s => e.target.closest(s); let b;
    if (e.target === dlg || q('.x')) leave(() => dlg.close());
    else if (busy || !list) return;
    else if (q('.sw')){ if (await change({ on: !on })){ drawList(); toast(on ? 'Seasons are on. The site shows it in about 5 minutes.' : 'Seasons are off for everyone in about 5 minutes.'); } ls.querySelector('.sw').focus(); }
    else if (q('.back')) leave(closeEditor);
    else if (b = q('.tab')) pickTab(b);
    else if (b = q('.tile')) pickTile(b);
    else if (q('[data-all]')){ all = !all; drawList(); (all ? ls.querySelectorAll('.srow')[wide() ? 7 : 4] : ls.querySelector('[data-all]'))?.focus(); }
    else if (q('[data-add]')) leave(() => open(list.length));
    else if (q('[data-dates]')) leave(() => swap({ list: copy(D().DEFAULTS), builtIn: true }, 'Built-in dates are back.'));
    else if (q('[data-rm]')){ const i = cur; swap({ list: list.filter((_, k) => k !== i), builtIn: false }, list[i].name + ' removed.'); }
    else if (q('[data-save]')) save();
    else if (q('[data-drop]')){ const go = after; draft = list[cur] ? copy(list[cur]) : null; asking = false; go(); }
    else if (b = q('[data-i]')) leave(() => open(+b.dataset.i));
  });
  // replace the whole schedule, with a way back
  async function swap(next, text){
    const was = { list, builtIn };
    if (!await change(next)) return;
    reset(); ls.querySelector('h2').focus();
    toast(text, async () => { if (await change(was)){ reset(); ls.querySelector('h2').focus(); toast('Undone.'); } });
  }
  function pickTab(b){ tab = b.dataset.t; ed.querySelectorAll('.tab').forEach(x => { const me = x === b; x.setAttribute('aria-selected', me); x.tabIndex = me ? 0 : -1; }); drawTiles(); b.focus({ preventScroll: true }); }
  function pickTile(b){ draft[tab] = b.dataset.p; asking = false; ed.querySelectorAll('.tile').forEach(x => { const me = x === b; x.setAttribute('aria-checked', me); x.tabIndex = me ? 0 : -1; }); b.focus({ preventScroll: true }); drawFoot(); paint(); }
  dlg.addEventListener('input', e => {
    if (!draft || !e.target.name) return;
    const f = n => ed.querySelector(`[name=${n}]`), yearly = f('yearly').checked, a = f('from').value, b = f('to').value || a;
    draft.from = yearly ? a.slice(5) : a; draft.to = yearly ? b.slice(5) : b; draft.greet = f('greet').value;
    if (f('name')){ draft.name = f('name').value; ed.querySelector('h3').textContent = draft.name || 'New festival'; }
    ed.querySelector('.err').textContent = ''; asking = false; drawFoot();
  });
  dlg.addEventListener('keydown', e => {
    const el = e.target.closest('.tab,.tile');
    if (!el || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const sib = [...el.parentNode.children], n = sib.length, i = sib.indexOf(el), to = sib[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (/Right|Down/.test(e.key) ? 1 : n - 1)) % n];
    if (el.classList.contains('tab')) pickTab(to); else pickTile(to);
    to.scrollIntoView({ block: 'nearest' });
  });
  // Esc steps back one level: editor to list on a phone, then closes. With changes it asks first
  function back(){
    if (asking){ asking = false; drawFoot(); ed.querySelector('h3').focus({ preventScroll: true }); return; }
    leave(!wide() && draft ? closeEditor : () => dlg.close());
  }
  // browsers let a page hold a dialog open for one Esc only, so the key is handled here; cancel covers Android's back gesture
  dlg.addEventListener('keydown', e => { if (e.key === 'Escape' && list){ e.preventDefault(); back(); } });
  dlg.addEventListener('cancel', e => { if (e.target === dlg && list){ e.preventDefault(); back(); } });
  dlg.addEventListener('close', () => { clearInterval(timer); draft = null; asking = false; sbtn.focus(); });
  let was = null;
  new ResizeObserver(() => { const w = wide(); if (!dlg.open || !list || w === was) return; was = w; if (!dirty()){ const i = cur, editing = app.classList.contains('editing'); drawList(); if (w && !draft) reset(); else if (editing && draft) open(i, false); } }).observe(dlg);

  const script = (ready, src) => new Promise(ok => { if (ready()) return ok(); const el = document.createElement('script'); el.src = src; el.onload = el.onerror = ok; document.head.append(el); });
  // The store can hand back the old copy for up to a minute after a save, and saving on top of that would
  // undo the save. So this device keeps its last save and trusts it over an older copy for five minutes.
  const LAST = 'seasons-saved';
  function newest(j){
    try { const mine = JSON.parse(localStorage.getItem(LAST)); if (mine && mine.at > (j.at || 0) && Date.now() - mine.at < 3e5) return { ...j, ...mine }; } catch (e) {}
    return j;
  }
  async function load(){
    try {
      const r = await fetch('/api/season-admin', { cache: 'no-store' }); if (r.status === 401){ location.reload(); return; }
      const j = newest(await r.json()); live = !!j.live; on = j.on !== false; builtIn = !Array.isArray(j.seasons); list = builtIn ? copy(D().DEFAULTS) : j.seasons;
    } catch (e) { live = false; on = true; builtIn = true; list = copy(D().DEFAULTS); }
  }
  sbtn.addEventListener('click', async () => {
    dlg.showModal();
    await Promise.all([script(() => window.SeasonDays, '/stella/seasons-data.js'), script(() => window.SeasonFX, '/stella/seasons.js'), cat.decode().catch(() => {})]);
    if (!D()){ ls.innerHTML = `<div class="br"><h2 tabindex="-1">seasons</h2><button class="ib x" type="button" aria-label="Close seasons">${X}</button></div><p>Couldn't load. Check your connection and open this again.</p>`; return; }
    if (!list || !live) await load();
    if (!dlg.open || !list) return;
    all = false; was = wide(); reset(); ls.querySelector('h2').focus();
    clearInterval(timer); if (!RM) timer = setInterval(() => { if (!document.hidden){ t++; paint(); } }, 100);
  });
  if (location.hash === '#seasons') setTimeout(() => sbtn.click(), 0);
})();
