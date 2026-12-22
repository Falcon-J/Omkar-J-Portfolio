/* Stella's thank-you card: a small paper postcard with her paw print and the thought it answers.
   One drawing for every place it shows (the visitor's messages, the thought sheet, the preview and the
   conversation in /me), so the picture the visitor keeps is the one Omkar saw before sending.
   PawCard.src(card) gives the picture's address, or '' while it's being drawn (then calls back);
   PawCard.keep(card) hands it over: the share sheet on phones, a download elsewhere.
   card: { text: the thought, at: when it was sent, to: the reader's short id } */
window.PawCard = (() => {
  const W = 960, H = 640, U = 16, PAPER = '#fffaf0', INK = '#1f1e1b', MUTE = '#6b6555', AMBER = '#c97a1f', AMBER2 = '#f4b45e', LINE = '#ddd4c2';
  // the site's paw, 12 x 10 pixels
  const PAW = ['...XX..XX...', '...XX..XX...', 'XX.XX..XX.XX', 'XX........XX', 'XX..XXXX..XX', '...XXXXXX...', '..XXXXXXXX..', '..XXXXXXXX..', '..XXXXXXXX..', '...XX..XX...'];
  const paw = (c, x, y, u, a, b) => PAW.forEach((r, j) => [...r].forEach((p, i) => { if (p === 'X') { c.fillStyle = j < 4 || (j === 4 && (i < 2 || i > 9)) ? b : a; c.fillRect(x + i * u, y + j * u, u, u); } }));
  const made = new Map(), jobs = new Map();
  const key = d => [d.text, d.at && new Date(d.at).toDateString(), d.to].join('|');
  const day = t => new Date(t || Date.now()).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  function wrap(c, text, w) {
    const out = ['']; for (const x of text.split(/\s+/)) { const l = out[out.length - 1], t = l ? l + ' ' + x : x; if (l && c.measureText(t).width > w) out.push(x); else out[out.length - 1] = t; }
    return out;
  }
  async function draw(d) {
    try { await Promise.all([document.fonts.load('600 60px "Pixelify Sans"'), document.fonts.load('400 28px "Geist Mono"')]); } catch (e) {}
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
    // a stepped frame; one corner piece has dropped to the bottom edge, like the site's mark
    c.fillStyle = INK; const m = 24, b = 8;
    c.fillRect(m, m, W - 2 * m - 3 * U, b); c.fillRect(m, m, b, H - 2 * m); c.fillRect(m, H - m - b, W - 2 * m, b); c.fillRect(W - m - b, m + 3 * U, b, H - 2 * m - 3 * U);
    c.fillRect(W - m - 3 * U - b, m, b, 3 * U); c.fillRect(W - m - 3 * U - b, m + 3 * U, 3 * U + b, b);
    c.fillStyle = AMBER; c.fillRect(W - m - b - 40, H - m - b - 32, 32, 32);
    // the stamp
    c.strokeStyle = LINE; c.lineWidth = 4; c.setLineDash([12, 8]); c.strokeRect(72, 88, 272, 272); c.setLineDash([]);
    paw(c, 72 + 40, 88 + 56, 16, AMBER, AMBER2);
    paw(c, 96, 408, 4, LINE, LINE); paw(c, 176, 440, 4, LINE, LINE); paw(c, 256, 404, 4, LINE, LINE);
    c.textBaseline = 'alphabetic'; c.fillStyle = INK; c.font = '600 60px "Pixelify Sans","Geist Mono",monospace';
    c.fillText('thanks for', 392, 136); c.fillText('reading.', 392, 200);
    if (d.text) {
      let size = 28, l; do { c.font = `400 ${size}px "Geist Mono",monospace`; l = wrap(c, d.text, W - 392 - 80); size -= 2; } while (l.length * size * 1.55 > 250 && size > 16);
      size += 2; const h = size * 1.5; c.fillStyle = LINE; c.fillRect(392, 240, 4, l.length * h + 4); c.fillStyle = MUTE; l.forEach((t, i) => c.fillText(t, 412, 240 + size + i * h));
    }
    c.fillStyle = INK; c.font = '500 26px "Geist Mono",monospace'; c.fillText('Stella and Omkar', 72, 540);
    c.fillStyle = MUTE; c.font = '400 22px "Geist Mono",monospace'; c.fillText(day(d.at) + (d.to ? ', for reader ' + d.to : ''), 72, 574);
    return cv;
  }
  function make(d) {
    const k = key(d);
    if (!jobs.has(k)) jobs.set(k, draw(d).then(cv => { made.set(k, cv.toDataURL('image/png')); return cv; }));
    return jobs.get(k);
  }
  return {
    src(d, ready) { const u = made.get(key(d)); if (!u) make(d).then(ready, () => {}); return u || ''; },
    alt: d => "Stella's thank-you card with her paw print." + (d.text ? ' It quotes the thought: ' + d.text : ''),
    async keep(d) {
      const cv = await make(d), blob = await new Promise(ok => cv.toBlob(ok, 'image/png')), file = new File([blob], 'stella-card.png', { type: 'image/png' });
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file] }); return 'shared'; } catch (e) { if (e && e.name === 'AbortError') return ''; }
      }
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      return 'saved';
    },
  };
})();
