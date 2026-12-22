/* Live chat after a gift (Omkar's side, in the private /me app). Sending a gift can also open a
   10-minute text chat with that reader. Live chats show in a "live now" strip at the top of the inbox;
   each opens in a sheet with quick replies and "end chat". Saved transcripts of ended chats open from
   the reader's row. Replies leave one at a time, in order; a failed answer never clears a live chat; and
   the reader sees "here" only while their chat is open on screen. API: /api/chat-admin (see lib/chat.ts). */
(() => {
  const $ = id => document.getElementById(id);
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const rich = s => esc(s).replace(/\bhttps:\/\/[^\s<]+[^\s<.,;:!?)'"]/g, u => `<a href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`)
    .replace(/(^|[\s(])([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi, (m, p, e) => `${p}<a href="mailto:${e}">${e}</a>`);
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const X = I('<path d="M6 6l12 12M18 6 6 18"/>'), SEND = I('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>'), CHAT = I('<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>');
  const TICK = I('<path d="M4 12.5 9 17 20 6"/>'), TICK2 = I('<path d="M2 12.5 6.5 17 17 6"/><path d="m12 15.5 1.5 1.5L24 6"/>'), CLOCK = I('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>');
  const MAX = 200;
  const QUICK = [
    ['email', 'Mail me at omkarjawalikar04@gmail.com'],
    ['LinkedIn', 'https://www.linkedin.com/in/omkar-jawalikar'],
    ['tip', 'Tip: most project cards hide a small game.'],
  ];

  document.head.insertAdjacentHTML('beforeend', `<style>
#livechats{border:1px solid var(--gift);border-radius:8px;background:color-mix(in srgb,var(--gift) 12%,var(--bg));padding:8px 12px 4px;margin:0 0 14px}
#livechats[hidden]{display:none}
#livechats h2{font:500 12px var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--gift);display:flex;align-items:center;gap:8px;margin:2px 0 2px}
#livechats h2 i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.lrow{all:unset;box-sizing:border-box;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 10px;width:100%;min-height:56px;padding:8px 4px;cursor:pointer;border-top:1px solid color-mix(in srgb,var(--gift) 30%,transparent);border-radius:4px}
.lrow:first-of-type{border-top:0}
.lrow:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.lrow b{font-weight:500;font-size:14px}
.lrow small{grid-column:1;color:var(--mute);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lrow .clk{grid-row:1/3;grid-column:2;align-self:center;font:600 14px var(--mono);font-variant-numeric:tabular-nums;color:var(--gift)}
.lrow .ud{display:inline-block;width:8px;height:8px;border-radius:50%;background:var(--accent);margin-left:6px}
.chtg{display:flex;align-items:center;gap:10px;min-height:44px;margin-top:6px;font-size:13px;cursor:pointer}
.chtg input{width:20px;height:20px;accent-color:#6b3fb8;flex:none}
.pane .chsv{margin-top:6px;color:var(--gift)}
dialog.chd{display:none;flex-direction:column;height:min(86dvh,640px);padding:0;overflow:hidden}
dialog.chd[open]{display:flex}
.chd .grab{display:block;width:40px;height:4px;border-radius:2px;background:var(--line-ctl);margin:8px auto 0;flex:none}
@media(min-width:600px){.chd .grab{display:none}}
.chd .hd2{display:flex;align-items:center;gap:6px;padding:8px 8px 8px 16px;border-bottom:1px solid var(--line);flex:none}
.chd .hd2>div{flex:1;min-width:0}
.chd h2{font:600 18px/1.2 var(--pix)}.chd h2:focus{outline:none}
.chd .sub{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;font-size:12.5px;color:var(--mute);margin:2px 0 0}
.chd .clk{display:inline-flex;padding:2px 8px;border-radius:4px;background:color-mix(in srgb,var(--gift) 16%,transparent);color:var(--gift);font:600 13.5px var(--mono);font-variant-numeric:tabular-nums}
.chd .clk.low{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.chd .pres{display:inline-flex;align-items:center;gap:6px}
.chd .pres i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.chd .pres.away i{background:var(--line-ctl)}
.chd .endb{all:unset;box-sizing:border-box;min-height:44px;padding:0 12px;border-radius:var(--r);font-size:13px;color:var(--bad);cursor:pointer}
.chd .endb:hover{background:color-mix(in srgb,var(--bad) 10%,transparent)}
.chd .endb:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.chd .endb[hidden]{display:none}
.chd .ls{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:14px;display:flex;flex-direction:column;gap:8px}
.chd .m{max-width:84%;padding:8px 12px;border-radius:12px;font-size:14px;line-height:1.45;overflow-wrap:anywhere;white-space:pre-wrap}
.chd .m.v{align-self:flex-start;background:color-mix(in srgb,var(--gift) 16%,var(--bg2));border:1px solid color-mix(in srgb,var(--gift) 55%,transparent);border-bottom-left-radius:4px}
.chd .m.o{align-self:flex-end;background:var(--surface-2);border:1px solid var(--line);border-bottom-right-radius:4px}
.chd .m.v+.m.v,.chd .m.o+.m.o{margin-top:-4px}
.chd .m a{color:inherit;text-underline-offset:3px}
.chd .w{display:flex;align-items:center;justify-content:flex-end;gap:4px;font-size:11.5px;color:var(--mute);margin-top:2px;white-space:normal}
.chd .m.v .w{justify-content:flex-start}
.chd .w svg{width:15px;height:15px}
.chd .rd{display:inline-flex;color:var(--gift)}
.chd .m.fail{border-color:var(--bad)}.chd .m.fail .w{color:var(--bad)}
.chd .rt{all:unset;cursor:pointer;color:var(--bad);text-decoration:underline;text-underline-offset:3px}
.chd .sys{align-self:center;font-size:12.5px;color:var(--mute)}
.chd .typ{align-self:flex-start;font-size:12.5px;color:var(--gift)}
.chd .typ[hidden]{display:none}
.chd .qr{display:flex;gap:6px;overflow-x:auto;padding:8px 12px;border-top:1px solid var(--line);flex:none}
.chd .qr button{all:unset;box-sizing:border-box;flex:none;min-height:40px;padding:0 12px;border:1px dashed var(--line-ctl);border-radius:20px;font-size:13px;cursor:pointer;display:inline-flex;align-items:center}
.chd .qr button:hover{border-style:solid;border-color:var(--accent)}
.chd .qr button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.chd .ft{padding:8px 10px max(10px,env(safe-area-inset-bottom)) 12px;flex:none}
.chd form{display:flex;gap:8px;align-items:flex-end}
.chd textarea{flex:1;min-height:44px;max-height:96px;margin:0;resize:none;padding:10px 12px;font:16px/1.4 var(--mono);border-radius:8px}
.chd .sd{all:unset;box-sizing:border-box;display:grid;place-items:center;width:44px;height:44px;flex:none;border-radius:var(--r);background:var(--accent);color:var(--accent-ink);cursor:pointer}
.chd .sd[aria-disabled=true]{opacity:.45;cursor:default}
.chd .sd:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
.chd .sd svg{width:18px;height:18px}
.chd .cnt{font-size:12px;color:var(--mute);text-align:right;min-height:16px;margin-top:4px}
.chd .cnt.over{color:var(--bad)}
.chd .ft[hidden],.chd .qr[hidden]{display:none}
/* pixel motion: hard steps like sprite frames; off for reduced motion */
.chd .sd{box-shadow:2px 2px 0 var(--fg)}
.chd .sd:not([aria-disabled=true]):active{transform:translate(2px,2px);box-shadow:none}
.chd .typ .dots{display:inline-flex;gap:3px;vertical-align:middle}.chd .typ .dots b{width:4px;height:4px;background:currentColor;opacity:.45}
@media (prefers-reduced-motion:no-preference){
dialog.chd[open]{animation:chdup .26s steps(5) both}
dialog.chd.closing{animation:chddn .16s steps(4) both}
dialog.chd::backdrop{transition:opacity .16s steps(2)}dialog.chd.closing::backdrop{opacity:0}
.chd .m.new{animation:chdmsg .21s steps(3) both}
.chd .m.v.new{transform-origin:0 100%}.chd .m.o.new{transform-origin:100% 100%}
.chd .typ .dots b{animation:chdhop .9s steps(1) infinite}.chd .typ .dots b:nth-child(2){animation-delay:.15s}.chd .typ .dots b:nth-child(3){animation-delay:.3s}
.chd .qr button:active{transform:translateY(2px)}
.chd .sd.go svg{animation:chdfly .32s steps(4)}
}
@media (prefers-reduced-motion:no-preference) and (min-width:600px){dialog.chd[open]{animation:chdpix .26s steps(6) both}dialog.chd.closing{animation:chdpixout .16s steps(4) both}}
@keyframes chdup{0%{transform:translateY(100%)}100%{transform:none}}
@keyframes chddn{100%{transform:translateY(100%)}}
@keyframes chdpix{0%{clip-path:inset(50% 50% 50% 50%)}100%{clip-path:inset(0)}}
@keyframes chdpixout{0%{clip-path:inset(0)}100%{clip-path:inset(50% 50% 50% 50%)}}
@keyframes chdmsg{0%{opacity:0;transform:scale(.5) translateY(8px)}100%{opacity:1;transform:none}}
@keyframes chdhop{0%{transform:translateY(-3px);opacity:1}34%{transform:none;opacity:.45}}
@keyframes chdfly{0%{transform:none}50%{transform:translate(6px,-6px);opacity:0}51%{transform:translate(-6px,6px);opacity:0}100%{transform:none;opacity:1}}
</style>`);

  // ---- places on the page ----
  const strip = document.createElement('section');
  strip.id = 'livechats'; strip.hidden = true; strip.setAttribute('aria-labelledby', 'lch');
  ($('stale') || $('list')).before(strip);
  const dlg = document.createElement('dialog');
  dlg.className = 'chd'; dlg.setAttribute('aria-labelledby', 'chdh');
  dlg.innerHTML = `<span class="grab" aria-hidden="true"></span><div class="hd2"><div><h2 id="chdh" tabindex="-1"></h2><p class="sub"></p></div><button class="endb" type="button"></button><button class="ib" type="button" data-x aria-label="Close chat">${X}</button></div>`
    + `<div class="ls" role="log" aria-live="polite" aria-label="Messages"></div>`
    + `<div class="qr" role="group" aria-label="Quick replies">${QUICK.map((q, i) => `<button type="button" data-q="${i}">${q[0]}</button>`).join('')}</div>`
    + `<div class="ft"><form><label class="sr" for="chr">Reply</label><textarea id="chr" rows="1" maxlength="${MAX}" placeholder="Reply" enterkeyhint="send"></textarea><button class="sd" type="submit" aria-label="Send" aria-disabled="true">${SEND}</button></form><p class="cnt" aria-live="polite"></p></div>`;
  document.body.append(dlg);

  // ---- state ----
  let chats = [], off = 0, cur = null, saved = null, pending = {}, pollT = 0, lastTyping = 0, endArm = 0, opener = null, wantHash = null, reqN = 0, doneN = 0, sending = false, animNew = false;
  const seen = new Set(); // lines drawn once already; only new ones pop in
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const now = () => Date.now() + off;
  const left = c => Math.max(0, c.end - now());
  const fmt = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const live = c => c && c.live && left(c) > 0;
  const rn = c => c.lines.filter(l => l.w === 'v').reduce((a, l) => Math.max(a, l.n), 0);
  const readMap = ls.get('me_chat_read', {});
  const rk = c => c.rid + '/' + c.start;
  const unread = c => rn(c) > (readMap[rk(c)] || 0);
  const watching = () => (cur && dlg.open && !dlg.classList.contains('closing') && !document.hidden ? cur : null); // the chat Omkar is looking at
  const markRead = c => { const n = rn(c); if (n > (readMap[rk(c)] || 0)) { readMap[rk(c)] = n; ls.set('me_chat_read', readMap); } };
  const cid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
  const byRid = rid => chats.find(c => c.rid === rid);
  const toast = t => { const m = $('msg'); if (m) { m.textContent = t; setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 6000); } };

  function paintStrip() {
    const L = chats.filter(live);
    strip.hidden = !L.length;
    if (!L.length) { strip.innerHTML = ''; return; }
    strip.innerHTML = `<h2 id="lch"><i aria-hidden="true"></i>live</h2>` + L.map(c => {
      const last = c.lines[c.lines.length - 1], un = unread(c);
      const sub = c.typing && c.typing.v ? 'typing…' : last ? (last.w === 'o' ? 'you: ' : '') + last.t : 'waiting';
      return `<button class="lrow" type="button" data-chat="${c.rid}"><b>reader ${esc(c.rid.slice(0, 3))}${un ? '<span class="ud"></span><span class="sr">, new message</span>' : ''}</b><small>${esc(sub)}</small><span class="clk"><span class="sr">time left </span>${fmt(left(c))}</span></button>`;
    }).join('');
  }

  function lines(c) {
    const server = c.lines, known = new Set(server.filter(l => l.c).map(l => l.c));
    const mine = (pending[c.rid] || []).filter(x => !known.has(x.c));
    pending[c.rid] = mine;
    return [...server, ...mine.map(x => ({ w: 'o', t: x.t, at: x.at, c: x.c, st: x.st }))];
  }

  function paintSheet(stick) {
    if (!dlg.open) return;
    const box = dlg.querySelector('.ls'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    let h = '', head = '', sub = '';
    if (saved) {
      head = 'reader ' + saved.rid.slice(0, 3);
      sub = esc(new Date(saved.start).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }));
      h = saved.lines.map(l => `<p class="m ${l.w}">${rich(l.t)}<span class="w">${clock(l.at)}</span></p>`).join('') || '<p class="sys">No messages.</p>';
    } else if (cur) {
      const c = byRid(cur);
      if (!c) return;
      if (watching()) markRead(c);
      const on = live(c), low = on && left(c) <= 120_000;
      head = 'reader ' + c.rid.slice(0, 3);
      sub = `${on ? `<span class="clk${low ? ' low' : ''}">${fmt(left(c))}</span>` : ''}<span class="pres${on ? '' : ' away'}"><i aria-hidden="true"></i>${on ? (c.typing && c.typing.v ? 'typing…' : 'live') : 'ended'}</span>`;
      const readV = c.read ? c.read.v : 0;
      for (const l of lines(c)) {
        const k = rk(c) + (l.c || l.w + l.n), isNew = !seen.has(k);
        if (isNew) seen.add(k);
        let w;
        if (l.w === 'v') w = `<span class="w"><span class="sr">reader, </span>${clock(l.at)}</span>`;
        else if (l.st === 'x' || (l.st === 'f' && !on)) w = `<span class="w">not sent</span>`;
        else if (l.st === 'f') w = `<span class="w"><button class="rt" type="button" data-retry="${l.c}">retry</button></span>`;
        else if (l.st === 'p') w = `<span class="w">${CLOCK}<span class="sr">sending</span></span>`;
        else w = `<span class="w">${clock(l.at)}${l.n && l.n <= readV ? `<span class="rd">${TICK2}</span><span class="sr">read</span>` : `${TICK}<span class="sr">sent</span>`}</span>`;
        h += `<p class="m ${l.w}${l.st === 'f' || l.st === 'x' ? ' fail' : ''}${isNew && animNew ? ' new' : ''}">${rich(l.t)}${w}</p>`;
      }
      if (!on) h += `<p class="sys">${c.lines.length ? 'ended, saved' : 'ended'}</p>`;
      h += `<p class="typ" aria-hidden="true" ${on && c.typing && c.typing.v ? '' : 'hidden'}><span class="dots"><b></b><b></b><b></b></span></p>`;
      dlg.querySelector('.ft').hidden = dlg.querySelector('.qr').hidden = !on;
      const eb = dlg.querySelector('.endb'); eb.hidden = !on; eb.textContent = Date.now() < endArm ? 'sure?' : 'end';
    }
    if (saved) { dlg.querySelector('.ft').hidden = dlg.querySelector('.qr').hidden = dlg.querySelector('.endb').hidden = true; }
    $('chdh').textContent = head;
    const sp = dlg.querySelector('.sub'); if (sp.innerHTML !== sub) sp.innerHTML = sub;
    const plain = h.replace(/ new"/g, '"');
    if (box.dataset.h !== plain) { box.innerHTML = h; box.dataset.h = plain; if (stick || atEnd) box.scrollTop = box.scrollHeight; }
    animNew = true;
  }

  // ---- talking to the site ----
  const post = b => fetch('/api/chat-admin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  async function poll() {
    clearTimeout(pollT); pollT = 0;
    const q = new URLSearchParams(), at = watching(), my = ++reqN;
    if (cur) q.append('rid', cur);
    if (wantHash) q.append('rid', wantHash);
    if (at) q.append('at', at);
    for (const c of chats) { if (c.rid === at) markRead(c); const n = readMap[rk(c)] || 0; if (n && (!c.read || c.read.o < n)) q.append('read', c.rid + ':' + n); }
    try {
      const r = await fetch('/api/chat-admin?' + q, { cache: 'no-store' });
      if (r.status === 401) { location.reload(); return; }
      if (!r.ok) throw 0;
      const j = await r.json();
      if (my < doneN) return; // a newer answer is already on screen
      doneN = my;
      if (typeof j.now === 'number') off = j.now - Date.now();
      const got = Array.isArray(j.chats) ? j.chats : [];
      // the store can miss a read: a chat that should still be live stays until it's gone three times running
      chats = [...got, ...chats.filter(c => live(c) && !got.some(g => g.rid === c.rid) && (c.miss = (c.miss || 0) + 1) < 3)];
      for (const c of got) { const known = new Set(c.lines.map(l => l.c)); for (const x of pending[c.rid] || []) if (x.st === 's' && !known.has(x.c) && ++x.miss > 2) { x.st = 'p'; x.miss = 0; flush(); } }
      if (wantHash) { const id = wantHash; wantHash = null; if (byRid(id)) openSheet(id); else openLast(id); }
    } catch (e) {}
    paintStrip(); paintSheet();
    schedule();
  }
  function schedule() {
    clearTimeout(pollT);
    if (document.hidden) return;
    const any = chats.some(live);
    if (dlg.open && cur && live(byRid(cur))) pollT = setTimeout(poll, 2500);
    else if (any) pollT = setTimeout(poll, 6000);
  }
  setInterval(() => { if (!document.hidden && chats.some(live)) { paintStrip(); if (dlg.open && cur) { const sub = dlg.querySelector('.sub .clk'), c = byRid(cur); if (sub && c) sub.textContent = live(c) ? fmt(left(c)) : '0:00'; } } }, 1000);

  // One reply at a time, oldest first, so fast typing can't swap or lose any.
  async function flush() {
    if (sending) return;
    sending = true;
    const next = () => { for (const rid in pending) { const x = pending[rid].find(y => y.st === 'p'); if (x) return [rid, x]; } };
    for (let n; (n = next());) { await deliver(...n); paintSheet(true); }
    sending = false;
  }
  async function deliver(rid, x) {
    for (let tries = 0; tries < 4; tries++) {
      try {
        const r = await post({ action: 'send', rid, t: x.t, c: x.c }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { x.st = 's'; x.miss = 0; poll(); return; }
        if (j.why === 'ended' || j.why === 'none') { x.st = 'x'; toast('That chat has ended.'); poll(); return; }
        if (j.why === 'full' || j.why === 'bad') { x.st = 'x'; toast(j.why === 'full' ? 'Message limit reached.' : "That message couldn't be sent."); return; }
      } catch (e) {}
      if (tries < 3) await new Promise(ok => setTimeout(ok, 1000 * 2 ** tries)); // a hiccup; the client id makes a repeat safe
    }
    x.st = 'f';
  }
  function submit() {
    const ta = $('chr'), c = cur && byRid(cur); if (!c || !live(c)) return;
    const t = ta.value.trim(); if (!t || [...t].length > MAX) return;
    const x = { c: cid(), t, at: now(), st: 'p' };
    (pending[c.rid] = pending[c.rid] || []).push(x);
    const sd = dlg.querySelector('.sd'); if (!REDUCED) { sd.classList.remove('go'); void sd.offsetWidth; sd.classList.add('go'); }
    ta.value = ''; ls.set('me_chat_draft_' + c.rid, ''); lastTyping = 0; count(); grow(); paintSheet(true); flush();
  }
  const grow = () => { const ta = $('chr'); ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight + 2) + 'px'; };
  function count() {
    const ta = $('chr'), n = [...ta.value].length, c = dlg.querySelector('.cnt');
    dlg.querySelector('.sd').setAttribute('aria-disabled', !ta.value.trim() || n > MAX);
    c.textContent = n >= 150 ? n + ' / ' + MAX : ''; c.classList.toggle('over', n >= 195);
  }

  // ---- sheet ----
  // "away" for the reader right away, and their next message pings instead of being missed for 20 s
  const leave = () => { if (cur && live(byRid(cur))) fetch('/api/chat-admin', { method: 'POST', keepalive: true, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'leave', rid: cur }) }).catch(() => {}); };
  function openSheet(rid, from) {
    if (cur && cur !== rid) leave();
    saved = null; cur = rid; endArm = 0; opener = from || document.activeElement;
    if (!dlg.open) { animNew = false; dlg.classList.remove('closing'); dlg.showModal(); }
    $('chr').value = ls.get('me_chat_draft_' + rid, ''); count(); grow();
    paintSheet(true); $('chdh').focus();
    if (location.hash !== '#chat-' + rid) history.replaceState(null, '', '#chat-' + rid);
    poll();
  }
  // a ping tapped after the chat is gone from the live store: show the saved copy instead of nothing
  async function openLast(rid) {
    const s = await fetch('/api/thought-admin', { cache: 'no-store' }).then(r => r.json()).then(j => j.chats && j.chats[rid]).catch(() => null);
    if (s && s.length) openSaved(rid, s[0]); else toast('That chat has ended.');
  }
  async function openSaved(rid, start, from) {
    toast('Loading the saved chat…');
    try {
      const r = await fetch('/api/chat-admin?saved=' + rid + '&start=' + (start || 0), { cache: 'no-store' }), j = await r.json();
      if (!r.ok || !j.saved) { toast("Couldn't load that chat."); return; }
      leave(); cur = null; saved = j.saved; opener = from; toast('');
      if (!dlg.open) { dlg.classList.remove('closing'); dlg.showModal(); }
      paintSheet(true); $('chdh').focus();
    } catch (e) { toast("Couldn't load that chat."); }
  }
  // close with a short stepped slide-out; Esc too
  function shut() {
    if (!dlg.open || dlg.classList.contains('closing')) return;
    leave();
    if (REDUCED) { dlg.close(); return; }
    dlg.classList.add('closing');
    setTimeout(() => { dlg.classList.remove('closing'); if (dlg.open) dlg.close(); }, 170);
  }
  dlg.addEventListener('cancel', e => { e.preventDefault(); shut(); });
  dlg.addEventListener('close', () => { cur = null; saved = null; if (location.hash.startsWith('#chat-')) history.replaceState(null, '', '#inbox'); if (opener && opener.isConnected) opener.focus(); paintStrip(); schedule(); });
  dlg.addEventListener('click', async e => {
    if (e.target === dlg || e.target.closest('[data-x]')) { shut(); return; }
    const q = e.target.closest('[data-q]');
    if (q) { const ta = $('chr'); ta.value = (ta.value.trim() ? ta.value.trim() + ' ' : '') + QUICK[+q.dataset.q][1]; ta.value = [...ta.value].slice(0, MAX).join(''); count(); grow(); if (cur) ls.set('me_chat_draft_' + cur, ta.value); ta.focus(); return; }
    const rt = e.target.closest('[data-retry]');
    if (rt && cur) { const x = (pending[cur] || []).find(y => y.c === rt.dataset.retry); if (x) { x.st = 'p'; paintSheet(true); flush(); } return; }
    if (e.target.closest('.endb') && cur) {
      if (Date.now() > endArm) { endArm = Date.now() + 3000; paintSheet(); setTimeout(paintSheet, 3100); return; }
      endArm = 0;
      const r = await post({ action: 'end', rid: cur }).catch(() => null);
      toast(r && r.ok ? 'Chat ended.' : "Couldn't end the chat.");
      poll();
    }
  });
  $('chr').addEventListener('input', () => {
    count(); grow(); if (cur) ls.set('me_chat_draft_' + cur, $('chr').value);
    if (cur && $('chr').value.trim() && Date.now() - lastTyping > 4000) { lastTyping = Date.now(); post({ action: 'typing', rid: cur }).catch(() => {}); }
  });
  $('chr').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !matchMedia('(pointer: coarse)').matches && !e.isComposing) { e.preventDefault(); submit(); } });
  dlg.querySelector('form').addEventListener('submit', e => { e.preventDefault(); submit(); });
  strip.addEventListener('click', e => { const b = e.target.closest('[data-chat]'); if (b) openSheet(b.dataset.chat, b); });
  document.addEventListener('click', e => { const b = e.target.closest('[data-chatsaved]'); if (b) openSaved(b.dataset.chatsaved, +b.dataset.start, b); });
  document.addEventListener('change', e => { if (e.target.id === 'chtg' || e.target.matches('.chtg input')) ls.set('me_chat_on', e.target.checked); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); else { clearTimeout(pollT); if (dlg.open) leave(); } });
  addEventListener('pagehide', () => { if (dlg.open) leave(); });

  // ---- hooks for the inbox ----
  window.MeChat = {
    /** Extra bits in a reader's gift pane: the "also open a chat" switch and the saved chats. */
    pane(rid, starts) {
      const on = ls.get('me_chat_on', true), c = byRid(rid);
      let h = live(c) ? `<button class="ib chsv" type="button" data-chatopen="${esc(rid)}">${CHAT}<span>open live chat</span></button>`
        : `<label class="chtg"><input type="checkbox" ${on ? 'checked' : ''}> + 10 min chat</label>`;
      for (const s of (starts || []).slice(0, 5)) h += `<button class="ib chsv" type="button" data-chatsaved="${esc(rid)}" data-start="${+s}">${CHAT}<span>${s ? 'chat, ' + esc(new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })) : 'last chat'}</span></button>`;
      return h;
    },
    /** Called after a gift was sent. Opens the chat when the switch is on. */
    async afterGift(rid) {
      if (!ls.get('me_chat_on', true)) return '';
      try {
        const r = await post({ action: 'open', rid }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { await poll(); openSheet(rid); return 'chat'; }
        if (j.why === 'full') toast('Gift sent. Three chats are already live, so no chat this time.');
        else toast('Gift sent, but the chat could not open.');
      } catch (e) { toast('Gift sent, but the chat could not open.'); }
      return '';
    },
  };
  document.addEventListener('click', e => { const b = e.target.closest('[data-chatopen]'); if (b) openSheet(b.dataset.chatopen, b); });

  // a ping opens /me#chat-<rid>
  const fromHash = () => { const m = location.hash.match(/^#chat-([a-f0-9]{8})$/); if (m) { wantHash = m[1]; poll(); } };
  addEventListener('hashchange', fromHash);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'ping') { poll(); return; } const u = e.data && e.data.url; if (typeof u === 'string' && /^\/me#chat-[a-f0-9]{8}$/.test(u)) { wantHash = u.slice(9); poll(); } });
  fromHash();
  poll();
})();
