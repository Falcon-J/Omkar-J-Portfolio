/* Seasonal pieces, drawn in the page's own pixel style. Loaded only while a season is showing.
   Three places, and nowhere else, so nothing ever covers the page:
   - sky:    the low-res sky canvas fixed behind everything (z-index -2), stopping at the patio
   - stella: a few pixels on Stella's own sprite (hats, garland, rakhi), so they move and turn with her
   - patio:  her patio canvas (lights, diyas, rangoli, toran)
   Under reduced motion everything is drawn once, still. Piece names match seasons-data.js. */
(() => {
  const GULAL = ['#ff4fa3', '#ffc93c', '#3ecf6e', '#4f8cff', '#ff8a3d'];
  const FW = ['#f4b45e', '#ff6fa8', '#5fd4c8', '#ffe28a'];
  const TRI = ['#ff9933', '#ffffff', '#138808'];
  const PETAL = ['#ff9f1c', '#ffc93c', '#ff7b00', '#e8455a'];
  const mk = s => () => (s = (s * 16807) % 2147483647) / 2147483647;

  /* ---------- sky ---------- */
  let key = '', P = [], bursts = [], rnd = mk(7);
  function seed(o){
    const k = o.piece + o.W + 'x' + o.H; if (k === key) return; key = k; rnd = mk(7); P = []; bursts = [];
    const { W, H } = o, dens = o.phone ? .55 : 1;
    if (o.piece === 'snow') for (let i = 0; i < W * H / 230 * dens; i++) P.push({ x: rnd() * W, y: rnd() * H, v: .25 + rnd() * .45, ph: rnd() * 6.3, big: rnd() < .06, a: .35 + rnd() * .45 });
    if (o.piece === 'fireworks' || o.piece === 'petals') for (let i = 0; i < (o.piece === 'petals' ? 120 : 70) * dens; i++) P.push({ x: rnd() * W, y: rnd() * H, v: .3 + rnd() * .35, ph: rnd() * 6.3, c: (o.piece === 'petals' ? PETAL : FW)[i % 4] });
    if (o.piece === 'kites' || o.piece === 'tricolour'){ const n = o.phone ? 3 : 5; for (let i = 0; i < n; i++) P.push({ x: (i + .5) / n * W + (rnd() - .5) * 24, y: 12 + rnd() * H * .3, ph: rnd() * 6.3, c: [GULAL[i % 5], GULAL[(i + 2) % 5]] }); }
    if (o.piece === 'gulal') for (let i = 0; i < (o.phone ? 7 : 12); i++) P.push(puff(W, H, true));
    if (o.piece === 'lanterns') for (let i = 0; i < (o.phone ? 6 : 11); i++) P.push({ x: rnd() * W, y: rnd() * H, v: .08 + rnd() * .09, ph: rnd() * 6.3 });
    if (o.piece === 'crescent') for (let i = 0; i < (o.phone ? 5 : 9); i++) P.push({ x: 8 + rnd() * (W - 16), y: 6 + rnd() * H * .45, ph: rnd() * 6.3 });
  }
  function puff(W, H, any){ const c = GULAL[rnd() * 5 | 0], pts = []; for (let i = 0; i < 18; i++){ const a = rnd() * 6.3, m = rnd() * rnd() * 5; pts.push([Math.round(Math.cos(a) * m * 1.4), Math.round(Math.sin(a) * m)]); } return { x: rnd() * W, y: any ? rnd() * H : H + 6, v: .08 + rnd() * .08, c, pts, life: any ? rnd() : 0 }; }
  const px = (g, x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };

  function sky(g, o){
    if (!o.piece || o.piece === 'none') return;
    seed(o);
    const clear = o.clear || (() => true);
    const { W, H, hy, night, phone } = o, T = o.reduced ? 0 : o.t, p0 = o.piece;
    if (p0 === 'snow') for (const p of P){
      const y = Math.round((p.y + p.v * T) % (H + 4)) - 2, x = Math.round(((p.x + Math.sin(T * .06 + p.ph) * 2) % W + W) % W);
      if (y > hy - 2 || !clear(x, y)) continue;
      if (night){ const c = `rgba(240,244,250,${p.a.toFixed(2)})`; px(g, x, y, c); if (p.big){ px(g, x - 1, y, c); px(g, x + 1, y, c); px(g, x, y - 1, c); px(g, x, y + 1, c); } }
      else { const s = 'rgba(120,145,160,.5)'; px(g, x, y + 1, s); if (p.big){ px(g, x - 1, y + 1, s); px(g, x + 1, y + 1, s); } px(g, x, y, '#fff'); if (p.big){ px(g, x - 1, y, '#fff'); px(g, x + 1, y, '#fff'); px(g, x, y - 1, '#fff'); } }
    }
    if (p0 === 'petals') for (const p of P){
      const y = Math.round((p.y + p.v * .7 * T) % (H + 4)) - 2, x = Math.round(((p.x + Math.sin(T * .07 + p.ph) * 3) % W + W) % W);
      if (y > hy - 2 || !clear(x, y)) continue;
      const flip = Math.sin(T * .25 + p.ph) > 0; px(g, x, y, p.c, 2, flip ? 1 : 2); if (!flip) px(g, x + 1, y + 1, 'rgba(0,0,0,.18)');
    }
    if (p0 === 'fireworks'){
      if (!night) for (const p of P){ const y = Math.round((p.y + p.v * T) % (H + 4)) - 2, x = Math.round(((p.x + Math.sin(T * .07 + p.ph) * 3) % W + W) % W); if (y > hy - 2 || !clear(x, y)) continue; const flip = Math.sin(T * .3 + p.ph) > 0; px(g, x, y, p.c, flip ? 2 : 1, flip ? 1 : 2); }
      else if (o.reduced){ const r2 = mk(9); for (let i = 0; i < (phone ? 4 : 7); i++){ const x = 10 + r2() * (W - 20), y = 10 + r2() * Math.max(10, hy * .5), c = FW[i % 4]; for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) px(g, x + dx, y + dy, c); } }
      else {
        if (o.t % (phone ? 16 : 10) === 0 && !bursts.some(b => b.b === o.t)) bursts.push({ x: 12 + rnd() * (W - 24), y: 10 + rnd() * Math.max(10, hy * .5), c: FW[rnd() * 4 | 0], b: o.t });
        bursts = bursts.filter(b => o.t - b.b < 22 && o.t >= b.b);
        for (const b of bursts){ const age = o.t - b.b, rad = Math.min(11, age * 1.3), a = Math.max(0, 1 - age / 22);
          if (age < 3){ px(g, b.x, b.y + (3 - age) * 5, b.c); continue; }
          g.globalAlpha = a; for (let i = 0; i < 14; i++){ const an = i / 14 * 6.283; px(g, b.x + Math.cos(an) * rad, b.y + Math.sin(an) * rad + age * .12, b.c); if (age < 13) px(g, b.x + Math.cos(an) * rad * .6, b.y + Math.sin(an) * rad * .6, '#fff6e0'); } g.globalAlpha = 1; }
      }
    }
    if (p0 === 'kites' || p0 === 'tricolour') for (const p of P){
      // they fly just above the patio when it's in view, otherwise high in the sky
      const x = Math.round(p.x + Math.sin(T * .045 + p.ph) * 3), y = Math.round(Math.min(hy - 92 - p.ph * 5, p.y + H * .4) + Math.sin(T * .075 + p.ph) * 2);
      if (y < -12) continue;
      for (let s = 1; s < 16; s += 2){ g.fillStyle = night ? `rgba(236,231,218,${(.3 - s * .017).toFixed(2)})` : `rgba(60,50,40,${(.35 - s * .02).toFixed(2)})`; g.fillRect(x + Math.round(s * .9), y + 9 + s, 1, 1); }
      [1, 3, 5, 7, 9, 7, 5, 3, 1].forEach((w, i) => { for (let j = 0; j < w; j++){ const xx = x - (w >> 1) + j; px(g, xx, y + i, p0 === 'tricolour' ? TRI[i < 3 ? 0 : i < 6 ? 1 : 2] : xx < x ? p.c[0] : p.c[1]); } });
      if (p0 === 'tricolour') px(g, x, y + 4, '#1d3f9a');   // a navy dot in the white band
      else for (let i = 0; i < 9; i++) px(g, x, y + i, night ? 'rgba(255,250,240,.5)' : 'rgba(40,30,20,.5)');
      for (let k = 0; k < 3; k++){ const ty = y + 10 + k * 3, tx = x + Math.round(Math.sin(T * .18 + p.ph + k) * (k + 1)), c = p0 === 'tricolour' ? TRI[k] : p.c[k % 2]; px(g, tx - 1, ty, c); px(g, tx + 1, ty, c); px(g, tx, ty + 1, night ? 'rgba(255,250,240,.4)' : 'rgba(40,30,20,.4)'); }
    }
    if (p0 === 'gulal') for (const p of P){
      if (!o.reduced && o.t !== p.lt){ p.lt = o.t; p.y -= p.v; p.life += .006; if (p.life > 1 || p.y < -8) Object.assign(p, puff(W, H, false)); }
      const a = Math.sin(Math.min(1, p.life) * Math.PI) * (night ? .55 : .7); if (a <= 0 || p.y > hy - 2) continue;
      g.globalAlpha = a; for (const [dx, dy] of p.pts) px(g, p.x + dx, p.y + dy, p.c, 2, 2); g.globalAlpha = 1;
    }
    if (p0 === 'lanterns') for (const p of P){
      const y = Math.round(((p.y - p.v * T) % (H + 12) + H + 12) % (H + 12)) - 8, x = Math.round(p.x + Math.sin(T * .045 + p.ph) * 2);
      if (y > hy - 10) continue;
      const fl = o.reduced ? 1 : .85 + .15 * Math.sin(T * .6 + p.ph);
      if (night){ g.fillStyle = `rgba(255,170,80,${(.14 * fl).toFixed(2)})`; g.fillRect(x - 2, y - 1, 7, 9); g.fillRect(x - 3, y + 1, 9, 5); g.fillRect(x, y - 2, 3, 11); }
      const body = night ? '#ff9a3c' : '#e0782a', core = night ? '#ffd66b' : '#f6b04a';
      px(g, x, y, body, 3, 1); px(g, x - 1, y + 1, body, 5, 5); px(g, x, y + 6, body, 3, 1);
      g.globalAlpha = fl; px(g, x, y + 2, core, 3, 3); g.globalAlpha = 1;
      px(g, x + 1, y + 7, night ? '#ffe9b0' : '#8a3c12');
    }
    if (p0 === 'crescent'){
      const cx = Math.round(W * (phone ? .78 : .82)), cy = Math.max(10, Math.round(Math.min(H * .16, hy * .3)));
      const moon = night ? '#ffe9a8' : 'rgba(255,255,255,.95)', cut = (x, y) => (x - 3) ** 2 + (y + 1) ** 2 < 30;
      if (night) for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++){ const d = x * x + y * y; if (d <= 121 && d > 49) px(g, cx + x, cy + y, `rgba(255,233,168,${(.14 * (1 - d / 121)).toFixed(3)})`); }
      for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= 49 && !cut(x, y)) px(g, cx + x, cy + y, moon);
      if (!night) for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= 49 && x * x + y * y > 36 && !cut(x, y) && x < 0) px(g, cx + x, cy + y, 'rgba(150,165,175,.6)');
      for (const p of P){ const a = o.reduced ? .8 : .45 + .45 * Math.sin(T * .2 + p.ph), c = night ? `rgba(255,226,138,${a.toFixed(2)})` : `rgba(201,122,31,${(a * .8).toFixed(2)})`;
        if (p.y > hy - 6) continue; px(g, p.x, p.y, c); px(g, p.x - 1, p.y, c); px(g, p.x + 1, p.y, c); px(g, p.x, p.y - 1, c); px(g, p.x, p.y + 1, c); }
    }
  }

  /* ---------- Stella: drawn in her sprite's own pixels; h = { x: centre of the skull, y: its top row } ---------- */
  const ALPHA = new WeakMap();
  const mask = f => { let m = ALPHA.get(f); if (!m){ m = f.getContext('2d').getImageData(0, 0, f.width, f.height).data; ALPHA.set(f, m); } return m; };
  const on = (f, x, y) => x >= 0 && y >= 0 && x < f.width && y < f.height && mask(f)[(y * f.width + x) * 4 + 3] > 0;
  const stamp = (ctx, x0, y0, rows, pal) => rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]){ ctx.fillStyle = pal[k]; ctx.fillRect(x0 + i, y0 + j, 1, 1); } }));
  const HATS = {
    santa: [['.WW.RR....', '.WWRRRRr..', '...RRRRRr.', '..HHHHHHHH', '..GGGGGGGG'], { R: '#d8433b', r: '#a8302b', W: '#fbf7f0', H: '#fbf7f0', G: '#d9d2c4' }, 5.5],
    party: [['..P..', '..T..', '.AAA.', '.TTT.', 'AAAAA'], { P: '#ff6fa8', T: '#5fd4c8', A: '#f4b45e' }, 2],
    feather: [['.TT..', 'TBBT.', 'TBBT.', '.TG..', '..S..'], { T: '#1fb5a8', B: '#2b55d6', G: '#2fa34f', S: '#8a6d3b' }, 7]
  };
  function stella(ctx, piece, f, h){
    if (!h || !piece || piece === 'none') return;
    const sx = Math.round(h.x), sy = h.y;
    if (HATS[piece]){ const [rows, pal, dx] = HATS[piece]; stamp(ctx, Math.round(h.x - dx), sy - rows.length + 1, rows, pal); return; }
    if (piece === 'garland' && h.low){   // head down: it shows as a collar where neck meets body
      for (let i = 0; i < 7; i++){ const x = sx - 8 - (i % 2), y = sy + 1 + i; if (on(f, x, y)){ ctx.fillStyle = ['#ffd24a', '#d6361f', '#ff8a1c', '#2f8a43'][i % 4]; ctx.fillRect(x, y, 2, 1); } }
      return;
    }
    if (piece === 'garland'){
      for (let i = -6; i <= 5; i++){ const x = sx + i, y = sy + 8 + (Math.abs(i + .5) < 3 ? 2 : Math.abs(i + .5) < 5 ? 1 : 0);
        const c = ['#ffd24a', '#d6361f', '#ffd24a', '#2f8a43'][(i + 6) % 4];
        ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); ctx.fillStyle = c === '#2f8a43' ? '#ffd24a' : '#ff8a1c'; ctx.fillRect(x, y - 1, 1, 1); }
      ctx.fillStyle = '#d6361f'; ctx.fillRect(sx - 1, sy + 11, 2, 1);
      return;
    }
    if (piece === 'splash'){
      for (const [dx, dy, c] of [[-3, 2, '#ff4fa3'], [-2, 2, '#ff4fa3'], [-2, 3, '#ff4fa3'], [4, 5, '#3ecf6e'], [5, 5, '#3ecf6e'], [-9, 10, '#4f8cff'], [-8, 10, '#4f8cff'], [-8, 11, '#4f8cff'], [-2, 15, '#ffc93c'], [-1, 15, '#ffc93c'], [-14, 13, '#ff4fa3'], [-13, 14, '#ff4fa3']])
        if (on(f, sx + dx, sy + dy)){ ctx.fillStyle = c; ctx.fillRect(sx + dx, sy + dy, 1, 1); }
      return;
    }
    if (piece === 'rakhi'){   // tied on her front paw: find the front-most paw near the ground
      let fx = -1, fy = -1;
      for (let y = f.height - 2; y > f.height - 6 && fx < 0; y--) for (let x = f.width - 1; x >= 0; x--) if (on(f, x, y)){ fx = x; fy = y; break; }
      if (fx < 0) return;
      const y = fy - 3;
      for (let x = fx - 4; x <= fx - 1; x++) if (on(f, x, y)){ ctx.fillStyle = '#d8233b'; ctx.fillRect(x, y, 1, 1); }
      stamp(ctx, fx - 4, y - 1, ['.R.', 'RYR', '.R.'], { R: '#e8455a', Y: '#ffd24a' });
    }
  }

  /* ---------- patio, in patio pixels ---------- */
  const BULBS = { snowlights: ['#ff5b4f', '#5fcf8a', '#ffd98a', '#7fb2ff'], lights: ['#ff6fa8', '#ffd98a', '#5fcf8a', '#7fb2ff', '#f4b45e'] };
  function patio(R, o){
    const { W, deckTop, fenceTop, light } = o, T = o.reduced ? 0 : o.t, p0 = o.piece;
    if (!p0 || p0 === 'none') return;
    if (p0 === 'snowlights'){
      const SN = light ? '#ffffff' : '#dfe6ea', SN2 = light ? '#e3e8ea' : '#b9c3c9';
      for (let x = 0; x < W; x++){ if ((x * 7) % 13 > 3) R(x, fenceTop - 1, 1, 1, SN); R(x, fenceTop, 1, 1, (x * 5) % 11 > 6 ? SN2 : SN); }
      for (let x = 4; x < W; x += 84) R(x - 1, fenceTop - 4, 5, 1, SN);
      for (let x = 0; x < W; x++) if ((x * 3) % 7 > 1) R(x, deckTop, 1, 1, SN);
    }
    if (p0 === 'diyas'){
      const n = Math.max(4, Math.floor(W / 30));
      for (let i = 0; i < n; i++){ const x = Math.round((i + .5) / n * W), y = deckTop + 3;
        R(x - 3, y + 1, 7, 2, '#8a3a1c'); R(x - 2, y + 3, 5, 1, '#6e2c14'); R(x - 3, y, 7, 1, '#c0582a');
        const fl = Math.floor(T / 2 + i * 1.7) % 3;
        R(x - 2, y - 5, 5, 5, light ? 'rgba(255,170,60,.18)' : 'rgba(255,179,71,.28)');
        R(x, y - 1, 1, 1, '#ff8a2a'); R(x + (fl === 1 ? 1 : 0), y - 2, 1, 1, '#ffd66b'); if (fl !== 2) R(x, y - 3, 1, 1, '#fff1b8'); }
    }
    if (p0 === 'rangoli' || p0 === 'pookalam'){
      const C = p0 === 'rangoli' ? ['#ff4fa3', '#ffc93c', '#fff6e0', '#3ecf6e', '#4f8cff'] : ['#ffd24a', '#ff8a1c', '#e8455a', '#fff6e0', '#3e9a4f'];
      const cx = Math.round(W * .2), cy = deckTop + 3;
      for (let y = -2; y <= 2; y++) for (let x = -10; x <= 10; x++){ const d = p0 === 'rangoli' ? Math.abs(x) / 3.6 + Math.abs(y) : Math.sqrt((x / 3.6) ** 2 + y * y); if (d <= 2.8) R(cx + x, cy + y, 1, 1, C[Math.floor(d) % C.length]); }
    }
    if (p0 === 'toran') for (let x = 1; x < W; x += 4){
      const leaf = ((x - 1) / 4) % 2 === 0, y = fenceTop + 2;
      if (leaf){ R(x, y, 3, 1, '#3f8f47'); R(x, y + 1, 3, 1, '#4fae58'); R(x + 1, y + 2, 1, 1, '#3f8f47'); }
      else { R(x, y, 2, 2, '#ff9f1c'); R(x, y + 2, 2, 1, '#ffc93c'); }
    }
    if (p0 === 'splash'){ const r = mk(21); for (let i = 0; i < Math.floor(W / 18); i++){ const x = r() * W | 0, y = fenceTop + 3 + r() * (deckTop - fenceTop + 2) | 0, c = GULAL[i % 5]; R(x, y, 3, 1, c); R(x + 1, y - 1, 1, 1, c); R(x + 2, y + 1, 1, 1, c); } }
    if (p0 === 'handi'){
      const x = Math.round(W * .8), y = fenceTop - 24, sw = o.reduced ? 0 : Math.round(Math.sin(T * .15));
      for (let j = 0; j < y; j += 2) R(x + (j > y - 8 ? sw : 0), j, 1, 1, light ? '#8a6d3b' : '#6b5a44');
      [5, 7, 9, 9, 9, 7, 5].forEach((w, j) => R(x + sw - (w >> 1), y + j, w, 1, j === 0 ? '#6e2c14' : j === 3 ? '#f4e3c3' : '#b5562b'));
      R(x + sw - 1, y - 1, 3, 1, '#fff8e8');
    }
  }
  const animated = p => p === 'diyas' || p === 'handi';
  window.SeasonFX = { sky, stella, patio, bulbs: p => BULBS[p] || null, animated };
})();
