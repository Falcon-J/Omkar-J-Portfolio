/* Seasonal pieces, drawn in the page's own pixel style. Loaded only while a season is showing.
   Three places, and nowhere else, so nothing ever covers the page:
   - sky:    the low-res sky canvas fixed behind everything (z-index -2), stopping at the patio
   - stella: a few pixels on Stella's own sprite (hats, garland, rakhi), so they move and turn with her
   - patio:  her patio canvas (lights, diyas, rangoli, toran, a bonfire)
   Under reduced motion everything is drawn once, still. Piece names match seasons-data.js. */
(() => {
  const GULAL = ['#ff4fa3', '#ffc93c', '#3ecf6e', '#4f8cff', '#ff8a3d'];
  const FW = ['#f4b45e', '#ff6fa8', '#5fd4c8', '#ffe28a'], FW_DAY = ['#d9791a', '#d8347a', '#158f86', '#7a4fd0'];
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
    if (o.piece === 'gulal') for (let i = 0; i < (o.phone ? 10 : 20); i++) P.push(puff(W, H, true));
    if (o.piece === 'lanterns') for (let i = 0; i < (o.phone ? 6 : 11); i++) P.push({ x: rnd() * W, y: rnd() * H, v: .08 + rnd() * .09, ph: rnd() * 6.3 });
    if (o.piece === 'crescent' || o.piece === 'moon') for (let i = 0; i < (o.phone ? 5 : 9); i++) P.push({ x: 8 + rnd() * (W - 16), y: 6 + rnd() * H * .45, ph: rnd() * 6.3 });
  }
  function puff(W, H, any){ const c = GULAL[rnd() * 5 | 0], pts = []; for (let i = 0; i < 26; i++){ const a = rnd() * 6.3, m = rnd() * rnd() * 6; pts.push([Math.round(Math.cos(a) * m * 1.4), Math.round(Math.sin(a) * m)]); } return { x: rnd() * W, y: any ? rnd() * H : H + 6, v: .08 + rnd() * .08, c, pts, life: any ? rnd() : 0 }; }
  /* Bigger pieces (kites, clouds of colour, lanterns, the moon and sun) fade out whole while the page's words are over them. */
  function show(p, clear, x0, y0, x1, y1, now){
    let ok = true;
    for (let i = 0; ok && i <= 4; i++) for (let j = 0; ok && j <= 4; j++) ok = clear(x0 + (x1 - x0) * i / 4, y0 + (y1 - y0) * j / 4);
    const to = ok ? 1 : 0; p.a = p.a === undefined || now ? to : Math.abs(to - p.a) < .2 ? to : p.a + (to > p.a ? .2 : -.2);
    return p.a;
  }
  const px = (g, x, y, c, w = 1, h = 1) => { g.fillStyle = c; g.fillRect(x | 0, y | 0, w, h); };

  function sky(g, o){
    if (!o.piece || o.piece === 'none') return;
    seed(o);
    const clear = o.clear || (() => true);
    const { W, H, hy, night, phone } = o, top = Math.min(hy * .5, H * .45),   // fireworks stay in the part of the sky you can see
       T = o.reduced ? 0 : o.t, p0 = o.piece;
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
      if (!night) for (const p of P){ const y = Math.round((p.y + p.v * T) % (H + 4)) - 2, x = Math.round(((p.x + Math.sin(T * .07 + p.ph) * 3) % W + W) % W); if (y > hy - 2 || !clear(x, y)) continue; const flip = Math.sin(T * .3 + p.ph) > 0; px(g, x, y, FW_DAY[FW.indexOf(p.c)], flip ? 2 : 1, flip ? 1 : 2); }
      else if (o.reduced){ const r2 = mk(9); for (let i = 0; i < (phone ? 4 : 7); i++){ const x = 10 + r2() * (W - 20), y = 10 + r2() * Math.max(10, top), c = FW[i % 4]; if (clear(x, y)) for (const [dx, dy] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [1, 1], [-1, -1], [1, -1], [-1, 1]]) px(g, x + dx, y + dy, c); } }
      else {
        if (o.t % (phone ? 12 : 8) === 0 && !bursts.some(b => b.b === o.t)) bursts.push({ x: 12 + rnd() * (W - 24), y: 10 + rnd() * Math.max(10, top), c: FW[rnd() * 4 | 0], b: o.t });
        bursts = bursts.filter(b => o.t - b.b < 22 && o.t >= b.b);
        for (const b of bursts){ const age = o.t - b.b, rad = Math.min(phone ? 13 : 16, age * 1.8), a = Math.max(0, 1 - age / 22);
          if (age < 3){ if (clear(b.x, b.y + (3 - age) * 5)) px(g, b.x, b.y + (3 - age) * 5, b.c); continue; }
          g.globalAlpha = a; for (let i = 0; i < 18; i++){ const an = i / 18 * 6.283; if (!clear(b.x + Math.cos(an) * rad, b.y + Math.sin(an) * rad)) continue; px(g, b.x + Math.cos(an) * rad, b.y + Math.sin(an) * rad + age * .12, b.c); if (age < 15) px(g, b.x + Math.cos(an) * rad * .82, b.y + Math.sin(an) * rad * .82, b.c); if (age < 13 && i % 2) px(g, b.x + Math.cos(an) * rad * .5, b.y + Math.sin(an) * rad * .5, '#fff6e0'); } g.globalAlpha = 1; }
      }
    }
    if (p0 === 'kites' || p0 === 'tricolour') for (const p of P){
      // they fly just above the patio when it's in view, otherwise high in the sky
      const x = Math.round(p.x + Math.sin(T * .045 + p.ph) * 3), y = Math.round(Math.min(hy - 92 - p.ph * 5, p.y + H * .4) + Math.sin(T * .075 + p.ph) * 2);
      if (y < -12) continue;
      const a = show(p, clear, x - 5, y, x + 5, y + 18, o.reduced); if (!a) continue; g.globalAlpha = a;
      for (let s = 1; s < 16; s += 2){ g.fillStyle = night ? `rgba(236,231,218,${(.3 - s * .017).toFixed(2)})` : `rgba(60,50,40,${(.35 - s * .02).toFixed(2)})`; g.fillRect(x + Math.round(s * .9), y + 9 + s, 1, 1); }
      [1, 3, 5, 7, 9, 7, 5, 3, 1].forEach((w, i) => { for (let j = 0; j < w; j++){ const xx = x - (w >> 1) + j; px(g, xx, y + i, p0 === 'tricolour' ? TRI[i < 3 ? 0 : i < 6 ? 1 : 2] : xx < x ? p.c[0] : p.c[1]); } });
      if (p0 === 'tricolour') px(g, x, y + 4, '#1d3f9a');   // a navy dot in the white band
      else for (let i = 0; i < 9; i++) px(g, x, y + i, night ? 'rgba(255,250,240,.5)' : 'rgba(40,30,20,.5)');
      for (let k = 0; k < 3; k++){ const ty = y + 10 + k * 3, tx = x + Math.round(Math.sin(T * .18 + p.ph + k) * (k + 1)), c = p0 === 'tricolour' ? TRI[k] : p.c[k % 2]; px(g, tx - 1, ty, c); px(g, tx + 1, ty, c); px(g, tx, ty + 1, night ? 'rgba(255,250,240,.4)' : 'rgba(40,30,20,.4)'); }
      g.globalAlpha = 1;
    }
    if (p0 === 'gulal') for (const p of P){
      if (!o.reduced && o.t !== p.lt){ p.lt = o.t; p.y -= p.v; p.life += .006; if (p.life > 1 || p.y < -8) Object.assign(p, puff(W, H, false)); }
      const a = Math.sin(Math.min(1, p.life) * Math.PI) * (night ? .6 : .75) * show(p, clear, p.x - 9, p.y - 7, p.x + 10, p.y + 8, o.reduced); if (a <= 0 || p.y > hy - 2) continue;
      g.globalAlpha = a; for (const [dx, dy] of p.pts) px(g, p.x + dx, p.y + dy, p.c, 2, 2); g.globalAlpha = 1;
    }
    if (p0 === 'lanterns') for (const p of P){
      const y = Math.round(((p.y - p.v * T) % (H + 12) + H + 12) % (H + 12)) - 8, x = Math.round(p.x + Math.sin(T * .045 + p.ph) * 2);
      if (y > hy - 10) continue;
      const vis = show(p, clear, x - 3, y - 2, x + 6, y + 9, o.reduced), fl = vis * (o.reduced ? 1 : .85 + .15 * Math.sin(T * .6 + p.ph)); if (!vis) continue; g.globalAlpha = vis;
      if (night){ g.fillStyle = `rgba(255,170,80,${(.14 * fl).toFixed(2)})`; g.fillRect(x - 2, y - 1, 7, 9); g.fillRect(x - 3, y + 1, 9, 5); g.fillRect(x, y - 2, 3, 11); }
      const body = night ? '#ff9a3c' : '#e0782a', core = night ? '#ffd66b' : '#f6b04a';
      px(g, x, y, body, 3, 1); px(g, x - 1, y + 1, body, 5, 5); px(g, x, y + 6, body, 3, 1);
      g.globalAlpha = fl; px(g, x, y + 2, core, 3, 3); g.globalAlpha = vis;
      px(g, x + 1, y + 7, night ? '#ffe9b0' : '#8a3c12'); g.globalAlpha = 1;
    }
    if (p0 === 'crescent' || p0 === 'moon'){
      // Eid's crescent stands up and is gold; Shivratri's is thin, silver and lies back
      const eid = p0 === 'crescent', cx = Math.round(W * (phone ? .78 : .82)), cy = Math.max(10, Math.round(Math.min(H * .16, hy * .3)));
      const moon = eid ? (night ? '#ffe9a8' : '#f0b23c') : night ? '#eef1f7' : '#ffffff', rim = eid ? '#b87a12' : '#8fa3b0';
      const cut = eid ? (x, y) => (x - 3) ** 2 + (y + 1) ** 2 < 30 : (x, y) => (x - 1) ** 2 + (y + 3) ** 2 < 46;
      const a = show(seed.moon ||= {}, clear, cx - 8, cy - 8, cx + 8, cy + 8, o.reduced);
      if (a){ g.globalAlpha = a;
        if (night) for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++){ const d = x * x + y * y; if (d <= 121 && d > 49) px(g, cx + x, cy + y, `rgba(${eid ? '255,233,168' : '214,224,245'},${(.14 * (1 - d / 121)).toFixed(3)})`); }
        for (let y = -8; y <= 8; y++) for (let x = -8; x <= 8; x++){ const d = x * x + y * y; if (cut(x, y)) continue; if (d <= 49) px(g, cx + x, cy + y, moon); else if (!night && d <= 64) px(g, cx + x, cy + y, rim); }
        g.globalAlpha = 1; }
      for (const p of P){ if (p.y > hy - 6 || !clear(p.x, p.y)) continue;
        const a = o.reduced ? .8 : .45 + .45 * Math.sin(T * .2 + p.ph), c = night ? `rgba(${eid ? '255,226,138' : '226,234,250'},${a.toFixed(2)})` : eid ? `rgba(184,106,20,${(.35 + a * .6).toFixed(2)})` : `rgba(96,120,140,${(.3 + a * .5).toFixed(2)})`;
        px(g, p.x, p.y, c); px(g, p.x - 1, p.y, c); px(g, p.x + 1, p.y, c); px(g, p.x, p.y - 1, c); px(g, p.x, p.y + 1, c); }
    }
    if (p0 === 'sun'){   // Chhath: a low orange sun with a slow glow
      const cx = Math.round(W * (phone ? .8 : .86)), cy = Math.round(Math.min(H * (phone ? .14 : .2), hy * .3)), r = phone ? 8 : 11, gl = o.reduced ? 1 : .85 + .15 * Math.sin(T * .08);
      const a = show(seed.sun ||= {}, clear, cx - r, cy - r, cx + r, cy + r, o.reduced); if (!a) return;
      for (let y = -r * 2; y <= r * 2; y++) for (let x = -r * 2; x <= r * 2; x++){ const d = Math.hypot(x, y); if (d > r && d < r * 2){ g.globalAlpha = a * gl * (night ? .3 : .34) * (1 - (d - r) / r); px(g, cx + x, cy + y, '#ff8a2a'); } }
      g.globalAlpha = a;
      for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) if (x * x + y * y <= r * r + 2) px(g, cx + x, cy + y, y < -r * .35 ? '#ffc247' : y < r * .3 ? '#ff9a2e' : '#f0642a');
      g.globalAlpha = 1;
    }
  }

  /* ---------- Stella: drawn in her sprite's own pixels; h = { x: centre of the skull, y: its top row } ---------- */
  const ALPHA = new WeakMap();
  const mask = f => { let m = ALPHA.get(f); if (!m){ m = f.getContext('2d').getImageData(0, 0, f.width, f.height).data; ALPHA.set(f, m); } return m; };
  const on = (f, x, y) => x >= 0 && y >= 0 && x < f.width && y < f.height && mask(f)[(y * f.width + x) * 4 + 3] > 0;
  const stamp = (ctx, x0, y0, rows, pal) => rows.forEach((r, j) => [...r].forEach((k, i) => { if (pal[k]){ ctx.fillStyle = pal[k]; ctx.fillRect(x0 + i, y0 + j, 1, 1); } }));
  const HATS = {
    santa: [['.WW.RR....', '.WWRRRRr..', '...RRRRRr.', '..HHHHHHHH', '..GGGGGGGG'], { R: '#d8433b', r: '#a8302b', W: '#fbf7f0', H: '#fbf7f0', G: '#d9d2c4' }, 5.5],
    party: [['...W...', '..KPK..', '..PPP..', '.KTTTK.', '.PPPPP.', 'KTTTTTK'], { W: '#fff6e0', P: '#ff4f98', T: '#5fe0d3', K: '#3a1d10' }, 3, 1],
    feather: [['..GGG....', '.GYYYG...', 'GYBBTYG..', 'GYBBTYG..', '.GYYYGG..', '..GGGG.S.', '....G..SS'], { G: '#2fa34f', Y: '#ffd24a', T: '#1fc7b8', B: '#2b55d6', S: '#1d6b36' }, 11, 2]
  };
  function stella(ctx, piece, f, h){
    if (!h || !piece || piece === 'none') return;
    const sx = Math.round(h.x), sy = h.y;
    if (HATS[piece]){ const [rows, pal, dx, dy = 0] = HATS[piece]; stamp(ctx, Math.round(h.x - dx), sy - rows.length + 1 + dy, rows, pal); return; }
    if (piece === 'dandiya'){   // two striped sticks crossed in front of her chest
      if (h.low) return;
      for (let i = 0; i < 11; i++){ const c = i % 4 < 2 ? '#e0318c' : '#ffd24a', d = i % 4 < 2 ? '#2f9e5b' : '#fff1c9'; ctx.fillStyle = c; ctx.fillRect(sx + 9 - i, sy + 9 + i, 2, 1); ctx.fillStyle = d; ctx.fillRect(sx - 2 + i, sy + 9 + i, 2, 1); }
      return;
    }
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
    if (piece === 'rakhi' && !h.low){   // tied on her front paw: find the front-most paw near the ground
      let fx = -1, fy = -1;
      for (let y = f.height - 2; y > f.height - 6 && fx < 0; y--) for (let x = f.width - 1; x >= 0; x--) if (on(f, x, y)){ fx = x; fy = y; break; }
      if (fx < 0) return;
      const y = fy - 4;
      for (let x = fx - 7; x <= fx; x++) if (on(f, x, y)){ ctx.fillStyle = '#d8233b'; ctx.fillRect(x, y, 1, 1); }
      stamp(ctx, fx - 6, y - 2, ['.RRR.', 'RYYYR', 'RYWYR', 'RYYYR', '.RRR.'], { R: '#e0203f', Y: '#ffd24a', W: '#ffffff' });
    }
  }

  /* ---------- patio, in patio pixels ---------- */
  const BULBS = { snowlights: ['#ff5b4f', '#5fcf8a', '#ffd98a', '#7fb2ff'], lights: ['#ff6fa8', '#ffd98a', '#5fcf8a', '#7fb2ff', '#f4b45e'], trilights: ['#ff9933', '#ffffff', '#2fbf4a'] };
  const BULBS_DAY = { snowlights: ['#d8281c', '#17803f', '#c97a00', '#2563c9'], lights: ['#d8226e', '#c97a00', '#17803f', '#2563c9', '#b5410f'], trilights: ['#e87400', '#ffffff', '#138808'] };
  const nook = W => W < 200 ? Math.round(W * .775) : Math.round(W * .2);   // open deck: between desk and bed on a phone, left of the desk otherwise
  function patio(R, o){
    const { W, deckTop, fenceTop, light } = o, T = o.reduced ? 0 : o.t, p0 = o.piece;
    if (!p0 || p0 === 'none') return;
    if (p0 === 'snowlights'){
      const SN = light ? '#ffffff' : '#dfe6ea', SN2 = light ? '#e3e8ea' : '#b9c3c9';
      for (let x = 0; x < W; x++){ if ((x * 7) % 13 > 3) R(x, fenceTop - 1, 1, 1, SN); R(x, fenceTop, 1, 1, (x * 5) % 11 > 6 ? SN2 : SN); }
      for (let x = 4; x < W; x += 84) R(x - 1, fenceTop - 4, 5, 1, SN);
      for (let x = 0; x < W; x++) if ((x * 3) % 7 > 1) R(x, deckTop, 1, 1, SN);
    }
    if (p0 === 'diyas' || p0 === 'kandil'){
      const n = Math.max(4, Math.floor(W / 30));
      for (let i = 0; i < n; i++){ const x = Math.round((i + .5) / n * W), y = deckTop + 3;
        R(x - 3, y + 1, 7, 2, '#8a3a1c'); R(x - 2, y + 3, 5, 1, '#6e2c14'); R(x - 3, y, 7, 1, '#c0582a');
        const fl = Math.floor(T / 2 + i * 1.7) % 3;
        R(x - 2, y - 5, 5, 5, light ? 'rgba(255,170,60,.18)' : 'rgba(255,179,71,.28)');
        R(x, y - 1, 1, 1, '#ff8a2a'); R(x + (fl === 1 ? 1 : 0), y - 2, 1, 1, '#ffd66b'); if (fl !== 2) R(x, y - 3, 1, 1, '#fff1b8'); }
    }
    if (p0 === 'rangoli' || p0 === 'pookalam'){   // a round floor pattern seen from above, squashed a little by the angle
      const flower = p0 === 'pookalam', C = flower ? ['#fff6e0', '#ff8a1c', '#ffd24a', '#e8455a', '#3e9a4f'] : ['#ffc93c', '#ff4fa3', '#fff6e0', '#4f8cff', '#3ecf6e'];
      const cx = Math.round(W * .2), cy = deckTop + 3;
      for (let y = -4; y <= 4; y++) for (let x = -17; x <= 17; x++){ const u = x / 17, v = y / 4.4, d = Math.hypot(u, v), an = Math.atan2(v, u), edge = flower ? .97 : .86 + .14 * Math.cos(an * 8); if (d > edge) continue;
        const ring = Math.min(4, Math.floor(d / edge * 5)); R(cx + x, cy + y, 1, 1, ring === 2 && Math.cos(an * 8) > 0 ? C[(ring + 2) % 5] : C[ring]); }
    }
    if (p0 === 'bonfire'){   // Lohri
      const x = nook(W), y = deckTop + 3, k = Math.floor(T / 1) % 4, w = [0, 1, 0, -1][k];
      R(x - 9, y - 9, 19, 12, light ? 'rgba(255,150,40,.16)' : 'rgba(255,140,40,.16)'); R(x - 6, y - 14, 13, 18, light ? 'rgba(255,150,40,.16)' : 'rgba(255,140,40,.18)');
      [[1, 0], [3, 1], [3, 1], [5, 0], [5, 0], [7, 0], [7, 0], [7, 0], [5, 0]].forEach(([n, s], j) => R(x - (n >> 1) + (j < 5 ? w * (j % 2 ? 1 : s) : 0), y - 10 + j, n, 1, j < 3 ? '#ff7a1c' : '#ff9a2e'));
      [[1], [3], [3], [5], [3]].forEach(([n], j) => R(x - (n >> 1) - (j < 2 ? w : 0), y - 6 + j, n, 1, j < 2 ? '#ffd24a' : '#fff1b8'));
      if (k % 2) R(x + 4, y - 12, 1, 1, '#ffb84a'); else R(x - 4, y - 13, 1, 1, '#ffb84a');
      R(x - 5, y, 11, 2, '#6b3f22'); R(x - 6, y + 1, 3, 2, '#8a5730'); R(x + 4, y + 1, 3, 2, '#8a5730'); R(x - 2, y, 5, 1, '#c0582a');
    }
    if (p0 === 'wheat') for (let x = 2, i = 0; x < W; x += 5, i++){   // Baisakhi
      const h = 11 + (i * 7) % 5, y = deckTop - h, G = light ? '#c98a12' : '#e8b440', G2 = light ? '#a86c08' : '#c08a24';
      R(x, y + 5, 1, h - 4, light ? '#7d8a2e' : '#8f8a3a');
      R(x, y - 1, 1, 1, G); for (let j = 0; j < 6; j++){ R(x, y + j, 1, 1, G2); if (j % 2 === 0){ R(x - 1, y + j, 1, 1, G); R(x + 1, y + j, 1, 1, G); } }
    }
    if (p0 === 'kandil') for (let i = 0, n = Math.max(2, Math.round(W / 110)); i < n; i++){   // Diwali: paper lanterns hung over the fence, above the diyas
      const x = Math.round((i + .5) / n * W + (W < 200 ? (i ? 14 : -20) : 26)), y = fenceTop - 22, sw = o.reduced ? 0 : Math.round(Math.sin(T * .15 + i * 2)), A = ['#ff4f98', '#ff8a1c', '#8a4fe0'][i % 3];
      for (let j = Math.max(0, y - 10); j < y; j += 2) R(x + (j > y - 6 ? sw : 0), j, 1, 1, light ? '#8a6d3b' : '#6b5a44');
      if (!light) R(x + sw - 6, y - 1, 13, 12, 'rgba(255,190,90,.14)');
      [1, 5, 9, 9, 9, 5, 1].forEach((w, j) => R(x + sw - (w >> 1), y + j, w, 1, j === 3 ? '#ffd24a' : A)); R(x + sw - 1, y + 2, 3, 3, '#fff1b8');
      for (const d of [-3, 0, 3]) for (let j = 0; j < 4 - Math.abs(d) / 3; j++) R(x + sw + d, y + 6 + j + (d ? 0 : 1), 1, 1, j % 2 ? '#ffd24a' : A);
    }
    if (p0 === 'gudi'){   // a pole with a silk cloth, neem leaves and an upturned pot
      const x = nook(W), y = fenceTop - 22;
      R(x, y, 1, deckTop + 3 - y, light ? '#7d5a34' : '#a5794a');
      R(x - 1, y - 5, 3, 1, '#ffe08a'); R(x - 2, y - 4, 5, 3, '#e0a030'); R(x - 3, y - 1, 7, 1, '#c47f18');
      for (let j = 0; j < 15; j++){ const f = 2 + Math.round(j * .28); for (let k = -f; k <= f; k++) R(x + k, y + j, 1, 1, j > 12 ? (j === 13 ? '#ffd24a' : '#c01f66') : Math.abs(k) % 3 === 2 ? '#b81c60' : '#ea3d8c'); }
      for (const [dx, dy] of [[-4, -1], [-5, 1], [3, -1], [4, 1]]) R(x + dx, y + dy, 2, 2, '#4fae58');
      for (let j = 0; j < 7; j++) for (const k of j < 6 ? [-1, 1] : [0]) R(x + k, y + j, 1, 1, j % 2 ? '#ff9f1c' : '#ffd24a');
    }
    if (p0 === 'modak'){   // a brass plate of modaks
      const x = W < 200 ? nook(W) - 2 : nook(W), y = deckTop + 3, m = (mx, my) => { R(mx, my, 1, 1, '#d9b98a'); R(mx - 1, my + 1, 3, 1, '#fff6e0'); R(mx - 2, my + 2, 5, 2, '#fffaf0'); R(mx - 1, my + 2, 1, 2, '#e2cfa8'); R(mx + 1, my + 2, 1, 2, '#e2cfa8'); };
      m(x - 3, y - 7); m(x + 3, y - 7); m(x, y - 10); m(x - 6, y - 4); m(x, y - 4); m(x + 6, y - 4);
      R(x - 10, y, 21, 1, '#ffd98a'); R(x - 9, y + 1, 19, 1, '#d99a2b'); R(x - 6, y + 2, 13, 1, '#a86c08');
    }
    if (p0 === 'toran' || p0 === 'gudi' || p0 === 'modak') for (let x = 1; x < W; x += 4){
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
  const animated = p => ['diyas', 'handi', 'bonfire', 'kandil'].includes(p);
  window.SeasonFX = { sky, stella, patio, bulbs: (p, light) => (light ? BULBS_DAY : BULBS)[p] || null, animated };
})();
