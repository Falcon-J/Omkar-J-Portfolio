/* Seasons (Omkar's side, in the private /me app): plan the festive layer on the home page for the year.
   A calendar button in the header opens a sheet with one switch for the whole site, what shows now and
   next, a 12-month strip, and a row per festival. A row opens to change its dates, its three pieces and
   its greeting, and to preview it on the real page before saving. Save writes one small file to the Blob
   store through /api/season-admin; the site picks it up within about 5 minutes.
   Dates are India time. Pieces come from a fixed library (seasons-data.js), never free code. */
(() => {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const CAL = I('<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/><path d="m12 13 1 2 2 .3-1.5 1.4.4 2.1-1.9-1-1.9 1 .4-2.1L9 15.3l2-.3z"/>');
  const X = I('<path d="M6 6l12 12M18 6 6 18"/>'), CHEV = I('<path d="m9 18 6-6-6-6"/>'), EXT = I('<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>');
  const LABEL = {
    sky: { none: 'nothing', snow: 'snow', fireworks: 'fireworks (confetti by day)', kites: 'kites', tricolour: 'tricolour kites', gulal: 'Holi colour clouds', lanterns: 'floating lanterns', petals: 'marigold petals', crescent: 'crescent moon and stars' },
    stella: { none: 'nothing', santa: 'Santa hat', party: 'party hat', garland: 'marigold garland', splash: 'Holi colour spots', rakhi: 'rakhi on her paw', feather: 'peacock feather' },
    patio: { none: 'nothing', snowlights: 'snow and lights', lights: 'coloured lights', diyas: 'row of diyas', rangoli: 'rangoli', pookalam: 'pookalam (flower carpet)', toran: 'toran of leaves and marigolds', splash: 'colour splashes', handi: 'dahi handi' }
  };
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = iso => iso ? `${+iso.slice(-2)} ${MON[+iso.slice(-5, -3) - 1]}` : '';

  document.head.insertAdjacentHTML('beforeend', `<style>
#seasons .sw{all:unset;box-sizing:border-box;flex:none;width:56px;height:44px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;border-radius:22px}
#seasons .sw i{width:42px;height:24px;border-radius:12px;background:var(--line);border:1px solid var(--line-ctl);position:relative;transition:background var(--fast)}
#seasons .sw i::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:var(--fg);transition:transform var(--fast)}
#seasons .sw[aria-checked=true] i{background:var(--accent);border-color:var(--accent)}
#seasons .sw[aria-checked=true] i::after{transform:translateX(18px);background:var(--accent-ink)}
#seasons .sw:focus-visible,#seasons .srow:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.smaster{display:flex;align-items:center;gap:12px;justify-content:space-between}.smaster b{font:600 15px var(--pix)}
.snow{border:1px solid var(--line);border-left:4px solid var(--accent);border-radius:8px;padding:10px 12px;margin:10px 0 12px;background:var(--bg)}
.snow.idle{border-left-color:var(--line-ctl)}.snow b{display:block;font:600 15px var(--pix)}.snow span{font-size:12.5px;color:var(--mute)}
.syr{position:relative;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:2px;height:34px}
.syr div{border:1px solid var(--line);border-radius:3px;background:var(--bg)}
.syr i{position:absolute;top:6px;height:20px;min-width:3px;border-radius:2px;background:var(--fg);opacity:.75}.syr i.on{background:var(--accent);opacity:1}
.syl{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:2px;font-size:11px;color:var(--mute);text-align:center;margin:2px 0 8px}
.srow{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:minmax(0,1fr) auto auto;gap:2px 10px;align-items:center;min-height:56px;padding:8px 4px;border-top:1px solid var(--line);cursor:pointer;border-radius:4px}
.srow:hover{background:color-mix(in srgb,var(--fg) 5%,transparent)}
.srow b{font-weight:500;font-size:14px}.srow small{grid-column:1;font-size:12px;color:var(--mute)}
.srow .d{grid-row:1/3;grid-column:2;font-size:12.5px;color:var(--mute);white-space:nowrap}
.srow .chev{grid-row:1/3;grid-column:3;display:flex;color:var(--mute);transition:transform var(--fast)}.srow .chev svg{width:18px;height:18px}
.sopen>.srow .chev{transform:rotate(90deg)}
.stag{display:inline-block;font-size:11.5px;padding:0 7px;border-radius:9px;border:1px solid var(--line-ctl);color:var(--mute);margin-left:6px;white-space:nowrap}
.stag.live{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}.stag.chk{border-style:dashed}
.sform{display:grid;gap:10px;padding:6px 4px 16px}
.sform label{display:grid;gap:4px;font-size:12.5px;color:var(--mute)}
.sform input,.sform select{box-sizing:border-box;width:100%;min-height:44px;padding:0 10px;border:1px solid var(--line-ctl);border-radius:var(--r);background:var(--bg);color:var(--fg);font:16px var(--mono)}
.sform input:focus-visible,.sform select:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
.sform .two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px}
.sform .every{display:flex;align-items:center;gap:8px;min-height:44px;color:var(--fg);font-size:13px}
.sform .every input{width:20px;min-height:20px;accent-color:var(--accent)}
.sform .err{font-size:12.5px;color:var(--bad)}.sform .err:empty{display:none}
.sform .acts .btn svg{width:16px;height:16px}
.sbar{position:sticky;bottom:calc(-1 * max(24px,env(safe-area-inset-bottom)));background:var(--bg2);padding:10px 0 max(14px,env(safe-area-inset-bottom));margin-bottom:calc(-1 * max(24px,env(safe-area-inset-bottom)));display:flex;gap:10px;align-items:center;border-top:1px solid var(--line)}
.sbar .st{font-size:12.5px;color:var(--mute);flex:1;min-width:0}
.sbar .btn{flex:none}
.smore{display:flex;gap:8px;flex-wrap:wrap;padding:14px 0 16px;border-top:1px solid var(--line)}
#seasons{scroll-padding-bottom:90px}
@media(prefers-reduced-motion:reduce){#seasons .sw i,#seasons .sw i::after,.srow .chev{transition:none}}
</style>`);

  const gear = $('gear');
  if (!gear) return;
  gear.insertAdjacentHTML('beforebegin', `<button class="ib" type="button" id="sbtn" aria-label="Seasons" aria-haspopup="dialog">${CAL}</button>`);
  document.body.insertAdjacentHTML('beforeend', `<dialog id="seasons" aria-labelledby="ssH">
  <div class="sh"><h2 id="ssH" tabindex="-1">seasons</h2><button class="ib" type="button" id="ssX" aria-label="Close seasons">${X}</button></div>
  <div id="ssBody"><p class="sec">Loading…</p></div>
</dialog>`);
  const dlg = $('seasons');
  const D = () => window.SeasonDays;
  let list = null, on = true, live = false, savedJSON = '', open = null, status = '', builtIn = true;

  const dirty = () => JSON.stringify({ on, seasons: list }) !== savedJSON;
  const todayISO = () => D().today();
  // where a season falls in the next 12 months: its next start (or the current one) and end
  function occurrence(s, from){
    const sd = D();
    if (!s.from) return null;
    if (s.from.length === 10){ if (s.to < from) return null; return { a: s.from, b: s.to }; }
    const y = +from.slice(0, 4);
    for (const yy of [y - 1, y, y + 1]){ const a = yy + '-' + s.from, b = (s.to < s.from ? yy + 1 : yy) + '-' + s.to; if (b >= from) return { a, b }; }
    return null;
  }
  const dayNo = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);

  function rowHTML(s, i, cur){
    const o = occurrence(s, todayISO()), past = s.from && !o;
    const tags = (s === cur ? '<span class="stag live">live</span>' : '') + (!s.from ? '<span class="stag chk">needs a date</span>' : past ? '<span class="stag chk">set next date</span>' : s.check ? '<span class="stag chk">check date</span>' : '');
    const bits = ['sky', 'stella', 'patio'].filter(k => s[k] !== 'none').map(k => LABEL[k][s[k]]).join(', ') || 'no pieces';
    const when = o ? (o.a === o.b ? fmt(o.a) : `${fmt(o.a)}–${fmt(o.b)}`) + (s.from.length === 5 ? ' yearly' : '') : 'no date';
    return `<div class="${open === i ? 'sopen' : ''}"><button class="srow" type="button" data-i="${i}" aria-expanded="${open === i}" aria-controls="sf${i}"><b>${esc(s.name)}${tags}</b><small>${esc(bits)}</small><span class="d">${esc(when)}</span><span class="chev">${CHEV}</span></button>${open === i ? formHTML(s, i) : ''}</div>`;
  }
  const opts = (k, v) => D().PIECES[k].map(p => `<option value="${p}"${p === v ? ' selected' : ''}>${esc(LABEL[k][p])}</option>`).join('');
  function formHTML(s, i){
    const yearly = s.from.length === 5, y = todayISO().slice(0, 4);
    const dv = v => !v ? '' : v.length === 10 ? v : y + '-' + v;
    return `<form class="sform" id="sf${i}" data-i="${i}" novalidate>
      <label>Name<input name="name" maxlength="40" value="${esc(s.name)}" required></label>
      <div class="two"><label>From (India time)<input name="from" type="date" value="${dv(s.from)}"></label><label>To<input name="to" type="date" value="${dv(s.to)}"></label></div>
      <label class="every"><input name="yearly" type="checkbox"${yearly ? ' checked' : ''}> same dates every year</label>
      <label>Sky, behind the page<select name="sky">${opts('sky', s.sky)}</select></label>
      <label>Stella wears<select name="stella">${opts('stella', s.stella)}</select></label>
      <label>Patio<select name="patio">${opts('patio', s.patio)}</select></label>
      <label>Stella says, once a visit (optional)<input name="greet" maxlength="40" value="${esc(s.greet)}"></label>
      <p class="err" role="alert"></p>
      <div class="acts"><a class="btn" id="sPrev${i}" href="${previewURL(s)}" target="_blank" rel="noopener">${EXT}preview on the site</a><button class="btn" type="button" data-del="${i}">remove</button></div>
    </form>`;
  }
  const previewURL = s => '/?' + new URLSearchParams({ season: 'preview', name: s.name, sky: s.sky, stella: s.stella, patio: s.patio, greet: s.greet || '' }).toString();

  function draw(focusSel){
    const sd = D(), t = todayISO(), cur = on ? sd.pick(list, t) : null, nx = on ? sd.next(list, t) : null;
    const now = !on ? ['Effects are off for everyone', 'Turn the switch on to show the schedule.'] : cur ? [`Live now: ${cur.name}`, `Until ${fmt(occurrence(cur, t).b)}.` + (nx ? ` Next: ${nx.season.name}, ${fmt(nx.from)}.` : '')] : ['Nothing showing today', nx ? `Next: ${nx.season.name}, ${fmt(nx.from)}.` : 'Nothing scheduled.'];
    const start = t.slice(0, 8) + '01', d0 = dayNo(start), span = 365;
    const months = Array.from({ length: 12 }, (_, k) => MON[(+t.slice(5, 7) - 1 + k) % 12][0]);
    const bars = list.map(s => { const o = occurrence(s, start); if (!o) return ''; const a = dayNo(o.a) - d0, b = dayNo(o.b) - d0 + 1; if (a >= span) return ''; return `<i class="${s === cur ? 'on' : ''}" style="left:${(Math.max(0, a) / span * 100).toFixed(2)}%;width:${(Math.max(1, Math.min(span, b) - Math.max(0, a)) / span * 100).toFixed(2)}%" title="${esc(s.name)}"></i>`; }).join('');
    const order = list.map((s, i) => [s, i]).sort((x, y) => { const a = occurrence(x[0], t), b = occurrence(y[0], t); return (a ? a.a : '9') < (b ? b.a : '9') ? -1 : 1; });
    $('ssBody').innerHTML = `<section class="sec" style="border-top:0;padding-top:0">
      <div class="smaster"><span><b>Festive effects on the site</b><br><span style="font-size:12.5px;color:var(--mute)">Sky, Stella and patio. Visitors can still turn them off.</span></span><button class="sw" type="button" role="switch" id="ssOn" aria-checked="${on}" aria-label="Festive effects on the site"><i></i></button></div>
      <div class="snow${cur ? '' : ' idle'}" role="status"><b>${esc(now[0])}</b><span>${esc(now[1])}</span></div>
      <div class="syr" aria-hidden="true">${months.map(() => '<div></div>').join('')}${bars}</div><div class="syl" aria-hidden="true">${months.map(m => `<span>${m}</span>`).join('')}</div>
      ${builtIn ? '<p>Using the built-in 2027 calendar. Dashed tags move with the moon: check them before the day.</p>' : ''}
    </section>
    <div role="list">${order.map(([s, i]) => `<div role="listitem">${rowHTML(s, i, cur)}</div>`).join('')}</div>
    <div class="smore"><button class="btn" type="button" id="ssAdd">add a festival</button><button class="btn" type="button" id="ssReset">use built-in dates</button></div>
    <div class="sbar"><p class="st" role="status" aria-live="polite">${esc(status || (!live ? 'The Blob store isn\'t reachable, so changes can\'t be saved right now.' : dirty() ? 'Unsaved changes.' : 'All saved.'))}</p><button class="btn pri" type="button" id="ssSave"${dirty() && live ? '' : ' disabled'}>save</button></div>`;
    if (focusSel){ const el = $('ssBody').querySelector(focusSel); if (el) el.focus({ preventScroll: false }); }
  }

  function readForm(f){
    const i = +f.dataset.i, s = list[i], v = n => f.elements[n].value;
    const yearly = f.elements.yearly.checked, a = v('from'), b = v('to') || v('from');
    const err = !v('name').trim() ? 'Give it a name.' : a && b < a ? 'The end date is before the start.' : a && !yearly && dayNo(b) - dayNo(a) > 31 ? 'Keep a window to a month or less.' : '';
    f.querySelector('.err').textContent = err;
    if (err) return;
    const from = !a ? '' : yearly ? a.slice(5) : a, to = !a ? '' : yearly ? b.slice(5) : b;
    const n = { ...s, name: v('name').trim().slice(0, 40), from, to, sky: v('sky'), stella: v('stella'), patio: v('patio'), greet: v('greet').trim().slice(0, 40) };
    if (n.from !== s.from || n.to !== s.to) delete n.check;
    list[i] = n; builtIn = false; status = '';
    const p = $('sPrev' + i); if (p) p.href = previewURL(n);
    const bar = $('ssBody').querySelector('.sbar'); if (bar){ $('ssSave').disabled = !(dirty() && live); bar.querySelector('.st').textContent = live ? (dirty() ? 'Unsaved changes.' : 'All saved.') : bar.querySelector('.st').textContent; }
  }

  async function load(){
    try { const r = await fetch('/api/season-admin', { cache: 'no-store' }); if (r.status === 401){ location.reload(); return; } const j = await r.json(); live = !!j.live; on = j.on !== false; builtIn = !Array.isArray(j.seasons); list = builtIn ? JSON.parse(JSON.stringify(D().DEFAULTS)) : j.seasons; }
    catch (e) { live = false; on = true; builtIn = true; list = JSON.parse(JSON.stringify(D().DEFAULTS)); }
    savedJSON = JSON.stringify({ on, seasons: list }); draw();
  }
  async function save(){
    const b = $('ssSave'); b.disabled = true; status = 'Saving…'; $('ssBody').querySelector('.sbar .st').textContent = status;
    try {
      const r = await fetch('/api/season-admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ on, seasons: list }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.saved) throw new Error(j.error || r.status);
      savedJSON = JSON.stringify({ on, seasons: list }); builtIn = false; status = 'Saved. The site shows it within about 5 minutes.';
    } catch (e) { status = `Couldn't save (${e.message}). Nothing changed on the site.`; }
    draw('#ssSave');
  }
  const ensureData = () => new Promise(ok => { if (window.SeasonDays) return ok(); const el = document.createElement('script'); el.src = '/stella/seasons-data.js'; el.onload = ok; el.onerror = ok; document.head.append(el); });

  $('sbtn').addEventListener('click', async () => { dlg.showModal(); $('ssH').focus(); await ensureData(); if (!list) await load(); else draw(); });
  $('ssX').addEventListener('click', () => dlg.close());
  dlg.addEventListener('close', () => $('sbtn').focus());
  dlg.addEventListener('click', e => {
    if (e.target === dlg){ dlg.close(); return; }
    const r = e.target.closest('.srow');
    if (r){ const i = +r.dataset.i; open = open === i ? null : i; draw(`.srow[data-i="${i}"]`); return; }
    if (e.target.closest('#ssOn')){ on = !on; status = ''; draw('#ssOn'); return; }
    if (e.target.closest('#ssAdd')){ const id = 'custom-' + Date.now().toString(36); list.push({ id, name: 'New festival', from: '', to: '', sky: 'none', stella: 'none', patio: 'none', greet: '' }); open = list.length - 1; builtIn = false; draw(`#sf${open} input[name=name]`); return; }
    if (e.target.closest('#ssReset')){ list = JSON.parse(JSON.stringify(D().DEFAULTS)); open = null; builtIn = true; status = 'Built-in dates restored. Save to use them on the site.'; draw('#ssReset'); return; }
    if (e.target.closest('#ssSave')){ save(); return; }
    const del = e.target.closest('[data-del]');
    if (del){ list.splice(+del.dataset.del, 1); open = null; builtIn = false; status = ''; draw('#ssAdd'); }
  });
  dlg.addEventListener('input', e => { const f = e.target.closest('.sform'); if (f) readForm(f); });
  dlg.addEventListener('change', e => { const f = e.target.closest('.sform'); if (f) readForm(f); });
  dlg.addEventListener('submit', e => e.preventDefault());
  dlg.addEventListener('cancel', e => { if (list && dirty() && !confirmClose()) e.preventDefault(); });
  const confirmClose = () => { status = 'You have unsaved changes. Save them, or press Esc again to close without saving.'; const st = $('ssBody').querySelector('.sbar .st'); if (st) st.textContent = status; if (confirmClose.armed){ confirmClose.armed = false; return true; } confirmClose.armed = true; return false; };
  if (location.hash === '#seasons') setTimeout(() => $('sbtn').click(), 0);
})();
