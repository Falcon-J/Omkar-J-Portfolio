/* Stella's paw card: a trading card you can pick up, turn over and sign.
   PawCard.make({ at, sig, done, onsign }) gives the element; onsign(sig) returns true, or what went wrong. Tap or Enter turns it; the back holds her paw print
   and a signature box. A signature is a 72 x 24 grid of on/off pixels, kept as 432 hex characters, never a picture file. */
window.PawCard = (() => {
  const SIT = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAACQAAAAaCAYAAADfcP5FAAACJElEQVR4AcyVvUpDQRCF14gQsFAQbURfwsJCCaiFYCNWPoHYKOoLWNjZaJEqCD6FWIh2sRAsFEwjSWVpo0ggjWi+lbMuNz/sbq5g4GRmZ2fOnLt3NimYf/ZJErQwM/YV8hyheT5XtCCaVCvrBusTZX32Q/KyddGCIGg+LZt+zSSGPPJjECVIjWhAM4ki7oM4++Ths4cfgihBELbqj2a4eGqBT8PD+VF7YrLEszmhoqIFIcoHzUulSXN1fm2wrLXfqL1Z14/ZQJ+vgQXBXdx9MEd3TVwHYtuXP4JcMMDJRdDi7HhHq26xjqQugWhBeg3i+mwd2PmpPjdMcevGgTXzRV62hlgvRAm6fXkf4jX4DRhes3Ti+JvlC+cTJ5caan83entRgqCBmAY0Emr7c+a1fm+xWt6zVmtyqaE2BNGCuL68Chr52FjbNICmWCFGDLVRgiSGa4woh/b8aGaIQYwQgB+DIEEIARAjRtb63vwwMzZGQiKsIJoJWR7iPLWQ3c97XbANdeRty1pN8Pk74KkBv8ba+ytrT4gbkW2AGE4lG9fav2GtsxUjaD/VFhg8boRPKDGcSipxap09oW7FElNq/3Fq3/cVy9v2FJR3o1A+J4iZoIi5AfgpEE9KLTVWEHPEry4BbpJeF+tYwANfbJ3yrSAteLrpiRGDBR9Lx8YHMWFqp2IEP0dcqdYJ4ql4Oh/cPh/99pQHT6oY6pwgFpANCngGwTcAAAD//x3F6h4AAAAGSURBVAMAuziYRJ5Ak0YAAAAASUVORK5CYII=';
  const W = 72, H = 24, INK = '#1f1e1b';
  const PAW = ['...XX..XX...', '...XX..XX...', 'XX.XX..XX.XX', 'XX........XX', 'XX..XXXX..XX', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..', '..XXXXXXXX..', '...XX..XX...'];
  const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const day = t => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  const esc = s => String(s).replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

  // the picture on the front: Stella on the desk at dusk, in the site's own pixels
  let art = '';
  const drawArt = new Promise(ok => { const im = new Image(); im.onload = () => {
    const c = cv(54, 36), x = c.getContext('2d'), r = (f, a, b, w, h) => { x.fillStyle = f; x.fillRect(a, b, w, h); };
    ['#3b2c5e', '#5a3d78', '#8a5488', '#c9756f', '#eda35f'].forEach((f, i) => r(f, 0, i * 6, 54, 6 + (i === 4 ? 12 : 0)));
    [[6, 4], [17, 8], [40, 3], [48, 11], [29, 2], [11, 13]].forEach(p => r('#fff3d6', p[0], p[1], 1, 1));
    r('#ffe9b8', 43, 6, 5, 7); r('#ffe9b8', 42, 7, 7, 5);
    [[1, 19, 4, 11], [5, 15, 5, 15], [10, 21, 4, 9], [41, 20, 5, 10], [46, 16, 4, 14], [50, 22, 4, 8]].forEach(b => { r('#2c2244', ...b); for (let j = b[1] + 2; j < 28; j += 3) if ((j + b[0]) % 2) r('#ffc978', b[0] + 1, j, 1, 1); });
    r('#7a4a24', 0, 30, 54, 2); r('#5a3418', 0, 32, 54, 4); r('#9a6233', 0, 30, 54, 1);
    x.drawImage(im, 9, 5); art = c.toDataURL(); ok(); };
    im.src = SIT; });
  const paw = (() => { const c = cv(12, 10), x = c.getContext('2d'); PAW.forEach((l, j) => [...l].forEach((p, i) => { if (p === 'X') { x.fillStyle = j < 4 || (j === 4 && (i < 2 || i > 9)) ? '#e39a3a' : '#c97a1f'; x.fillRect(i, j, 1, 1); } })); return c.toDataURL(); })();

  const pack = g => { let s = ''; for (let i = 0; i < W * H; i += 4) s += (g[i] * 8 + g[i + 1] * 4 + g[i + 2] * 2 + g[i + 3]).toString(16); return s; };
  const unpack = s => { const g = new Uint8Array(W * H); if (/^[0-9a-f]{432}$/.test(s || '')) [...s].forEach((h, i) => { const n = parseInt(h, 16); for (let b = 0; b < 4; b++) g[i * 4 + b] = n >> (3 - b) & 1; }); return g; };

  function make(d) {
    const el = document.createElement('div'); el.className = 'pc'; el.tabIndex = 0; el.setAttribute('role', 'group');
    el.innerHTML = `<div class="pcin">
<div class="pcf"><div class="pch"><b>Stella</b><span>9 lives</span></div><div class="pca" role="img" aria-label="Stella sitting on a desk at dusk"></div>
<dl><div><dt>Backflip</dt><dd>lands every time</dd></div><div><dt>Desk swipe</dt><dd>your cup, gone</dd></div></dl>
<div class="pcb"><span>from Omkar</span><span>${day(d.at)}</span></div><i class="pcs"></i></div>
<div class="pcr"><div class="pcp" role="img" aria-label="Stella's paw print"></div><p class="pct">Stella was here. You too?</p>
<div class="pcx"><canvas width="${W}" height="${H}"></canvas><span class="pcg">sign here</span><input maxlength="12" aria-label="Type your name" placeholder="your name" autocomplete="off" hidden></div>
<div class="pck"></div></div></div>`;
    const q = s => el.querySelector(s), c = q('canvas'), x = c.getContext('2d'), inp = q('input');
    let g = unpack(d.sig), sent = !!d.sig, turned = false, typing = false, busy = false;
    const any = () => g.some(Boolean);
    const paint = () => { x.clearRect(0, 0, W, H); x.fillStyle = INK; g.forEach((v, i) => { if (v) x.fillRect(i % W, i / W | 0, 1, 1); }); q('.pcg').hidden = any() || sent || typing; };
    const keys = () => {
      q('.pck').innerHTML = sent ? `<p>${esc(d.done || 'Signed. Omkar has it.')}</p>`
        : `<button type="button" data-k="${any() ? 'clear' : 'type'}">${any() ? 'clear' : typing ? 'draw' : 'type it'}</button><button type="button" class="go" data-k="send"${any() ? '' : ' aria-disabled="true"'}>send to Omkar</button>`;
    };
    const name = () => el.setAttribute('aria-label', `Stella's paw card, ${turned ? 'back, with her paw print' + (sent ? ' and a signature' : '') : 'front'}. Press Enter to turn it over.`);
    const faces = () => { q('.pcf').inert = turned; q('.pcr').inert = !turned; name(); };
    const flip = to => { turned = to === undefined ? !turned : to; el.classList.toggle('pc-turned', turned); faces(); };
    // a name typed instead of drawn becomes pixels too
    const fromText = t => { const k = cv(W, H), y = k.getContext('2d', { willReadFrequently: true }); let s = 20; do { y.font = `600 ${s}px "Pixelify Sans",monospace`; s--; } while (y.measureText(t).width > W - 4 && s > 7); y.textBaseline = 'middle'; y.textAlign = 'center'; y.fillText(t, W / 2, H / 2 + 1); const p = y.getImageData(0, 0, W, H).data; for (let i = 0; i < W * H; i++) g[i] = p[i * 4 + 3] > 110 ? 1 : 0; };
    let last = null;
    const at = e => { const r = c.getBoundingClientRect(); return [Math.floor((e.clientX - r.left) / r.width * W), Math.floor((e.clientY - r.top) / r.height * H)]; };
    const dot = (a, b) => { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const u = a + i, v = b + j; if (u >= 0 && v >= 0 && u < W && v < H) g[v * W + u] = 1; } };
    const line = (p, n) => { const k = Math.max(Math.abs(n[0] - p[0]), Math.abs(n[1] - p[1]), 1); for (let i = 0; i <= k; i++) dot(Math.round(p[0] + (n[0] - p[0]) * i / k), Math.round(p[1] + (n[1] - p[1]) * i / k)); };
    c.addEventListener('pointerdown', e => { if (sent || typing) return; e.preventDefault(); c.setPointerCapture(e.pointerId); last = at(e); line(last, last); paint(); });
    c.addEventListener('pointermove', e => { if (!last) return; for (const m of e.getCoalescedEvents ? e.getCoalescedEvents().concat(e) : [e]) { const n = at(m); line(last, n); last = n; } paint(); });
    for (const n of ['pointerup', 'pointercancel']) c.addEventListener(n, () => { if (last) { last = null; keys(); } });
    inp.addEventListener('input', () => { g.fill(0); const t = inp.value.trim(); if (t) fromText(t); const b = q('[data-k=send]'); if (any()) b.removeAttribute('aria-disabled'); else b.setAttribute('aria-disabled', 'true'); });
    const send = async () => {
      if (sent || busy || !any()) return; busy = true;
      const ok = await (d.onsign ? d.onsign(pack(g)) : true); busy = false;
      if (ok !== true) { q('.pct').textContent = ok || "Couldn't send. Try again."; return; }
      sent = true; typing = false; inp.hidden = true; c.hidden = false; paint(); keys(); el.classList.add('pc-signed'); q('.pct').textContent = 'Stella was here. You too.'; el.focus(); name();
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') send(); });
    el.addEventListener('click', e => {
      const k = e.target.closest('[data-k]');
      if (k) { const a = k.dataset.k;
        if (a === 'send') return void send();
        if (a === 'clear') { g.fill(0); inp.value = ''; } else typing = !typing;
        inp.hidden = !typing; c.hidden = typing; paint(); keys(); if (typing) inp.focus(); else q('[data-k]').focus(); return; }
      if (e.target.closest('.pcx') && !sent) return;
      if (!el.dragged) flip();
    });
    el.addEventListener('keydown', e => { if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(); } });
    // the shine follows the pointer
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); el.style.setProperty('--sx', Math.round((e.clientX - r.left) / r.width * 100) + '%'); });
    q('.pcp').style.backgroundImage = `url(${paw})`; drawArt.then(() => { q('.pca').style.backgroundImage = `url(${art})`; });
    if (sent) { el.classList.add('pc-signed'); q('.pct').textContent = 'Stella was here. You too.'; }
    paint(); keys(); faces();
    el.flip = flip; el.sig = () => sent ? pack(g) : '';
    return el;
  }

  /* Pick a card up and put it down anywhere inside `area`. A copy follows the pointer, so nothing in the panel moves
     until it is let go. drop(x, y, r) gets the card's new top left corner in area
     pixels, and where it was picked up from. Scrolling while holding it carries it along. */
  function drag(el, area, { lift, drop }) {
    el.addEventListener('pointerdown', e => {
      if (e.button || e.target.closest('button,input,canvas') && !(e.target.closest('canvas') && el.classList.contains('pc-signed'))) return;
      const sx = e.clientX, sy = e.clientY, r = el.getBoundingClientRect(); let ghost = null, x = 0, y = 0, last = e;
      const move = m => {
        if (m.pointerId !== e.pointerId) return; last = m;
        const dx = m.clientX - sx, dy = m.clientY - sy;
        if (!ghost) { if (Math.hypot(dx, dy) < 6) return;
          ghost = el.cloneNode(true); const a = el.querySelector('canvas'), b = ghost.querySelector('canvas'); b.getContext('2d').drawImage(a, 0, 0);
          ghost.classList.add('pc-held'); ghost.removeAttribute('tabindex'); ghost.setAttribute('aria-hidden', 'true'); ghost.inert = true;
          area.append(ghost); el.style.visibility = 'hidden'; el.dragged = true; if (lift) lift(); }
        const b = area.getBoundingClientRect();
        x = Math.max(4, Math.min(b.width - r.width - 4, r.left - b.left + dx)); y = Math.max(4, Math.min(b.height - r.height - 4, r.top - b.top + dy));
        ghost.style.cssText = `position:absolute;left:${Math.round(x)}px;top:${Math.round(y)}px;--tilt:${Math.max(-8, Math.min(8, Math.round((m.movementX || 0) / 2) * 2))}deg`;
      };
      const scroll = () => { if (ghost) move(last); };
      const up = m => {
        if (m.pointerId !== e.pointerId) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); removeEventListener('scroll', scroll);
        if (!ghost) return;
        ghost.remove(); el.style.visibility = ''; drop(Math.round(x), Math.round(y), r); setTimeout(() => { el.dragged = false; }, 0);
      };
      addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); addEventListener('scroll', scroll, { passive: true });
    });
  }
  const css = `
.pc{white-space:normal;text-align:left;width:240px;height:336px;position:relative;perspective:900px;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;font:400 13px/1.4 var(--mono);color:#1f1e1b;border-radius:10px;flex:none}
.pc *{box-sizing:border-box;margin:0}.pc [hidden]{display:none!important}
.pc:focus-visible{outline:2px solid var(--accent);outline-offset:4px}
.pcin{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .42s steps(7);transform:rotate(var(--tilt,0deg))}
.pc.pc-turned .pcin{transform:rotate(var(--tilt,0deg)) rotateY(180deg)}
.pcf,.pcr{position:absolute;inset:0;padding:12px;border-radius:10px;overflow:hidden;backface-visibility:hidden;-webkit-backface-visibility:hidden;border:4px solid #1f1e1b;background:#ffdb94;display:flex;flex-direction:column;box-shadow:4px 4px 0 var(--card-sh,#5f2f08)}
.pcr{transform:rotateY(180deg);background:#fffaf0;align-items:center}
.pc.pc-held{cursor:grabbing;z-index:60}.pc.pc-held .pcf,.pc.pc-held .pcr{box-shadow:12px 12px 0 rgba(0,0,0,.28)}
.pch{display:flex;justify-content:space-between;align-items:baseline;margin:-2px 0 6px}.pch b{font:600 22px/1.1 var(--pix)}.pch span{font-weight:500}
.pca{width:216px;height:144px;margin:0 -4px;align-self:center;background-size:216px 144px;image-rendering:pixelated;box-shadow:0 0 0 3px #1f1e1b;flex:none}
.pcf dl{margin-top:12px;display:grid;gap:4px;flex:1;align-content:center}.pcf dl div{display:flex;justify-content:space-between;gap:8px;white-space:nowrap}.pcf dt{font-weight:600}.pcf dd{color:#4a4638}
.pcb{display:flex;justify-content:space-between;font-size:12px;color:#4a4638;border-top:2px solid #1f1e1b;padding-top:6px}
.pcs{position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(115deg,transparent 0 34px,rgba(255,255,255,.34) 34px 42px,rgba(201,162,255,.22) 42px 50px,rgba(143,220,216,.2) 50px 58px,transparent 58px 110px);background-position:var(--sx,30%) 0;background-size:220px 100%;mix-blend-mode:soft-light}
.pcp{width:120px;height:100px;margin:6px 0 6px;background-size:120px 100px;image-rendering:pixelated;flex:none}
.pct{font-size:13px;text-align:center}
.pcx{position:relative;width:208px;height:72px;margin-top:auto;border:2px dashed #857e6b;border-radius:4px;background:#fff;flex:none}
.pc.pc-signed .pcx{border-style:solid;border-color:#ddd4c2}
.pcx canvas{width:100%;height:100%;display:block;image-rendering:pixelated;touch-action:none;cursor:crosshair}.pc.pc-signed canvas{cursor:inherit}
.pcg{position:absolute;inset:0;display:grid;place-items:center;color:#6b6555;pointer-events:none}
.pcx input{width:100%;height:100%;border:0;background:none;text-align:center;font:600 24px var(--pix);color:#1f1e1b}.pcx input::placeholder{color:#6b6555}
.pck{display:flex;gap:6px;width:208px;margin-top:8px;height:44px}.pck p{margin:auto;font-size:12px;color:#4a4638}
.pck button{all:unset;box-sizing:border-box;height:44px;padding:0 10px;border:1px solid #857e6b;border-radius:6px;cursor:pointer;font:500 13px var(--mono);text-align:center;white-space:nowrap}
.pck .go{flex:1;background:#a04d08;border-color:#a04d08;color:#fff}.pck .go:hover{background:#82400a}.pck .go[aria-disabled]{background:#ece7da;border-color:#ddd4c2;color:#6b6555;cursor:default}
.pck button:not(.go):hover{background:#ece7da}.pck button:focus-visible,.pcx input:focus-visible{outline:2px solid #a04d08;outline-offset:2px}
@media (prefers-reduced-motion:reduce){.pcin{transition:none}}`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  return { make, drag };
})();
