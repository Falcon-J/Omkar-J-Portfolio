/* Live chat after a gift (Omkar's side, in the private /me app): the part that talks to the site. It keeps
   the open chats fresh, sends replies and says which chat Omkar has on screen; index.html draws them.
   Replies leave one at a time, in order; a failed or empty answer never clears a live chat; and the reader
   sees "here" only while their conversation is on screen. API: /api/chat-admin (see lib/chat.ts). */
(() => {
  const ls = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  let chats = [], off = 0, cur = null, pollT = 0, reqN = 0, doneN = 0, sending = false, lastTyping = 0;
  const pending = {}, savedCopies = {};
  const readMap = ls.get('me_chat_read', {});
  const now = () => Date.now() + off;
  const left = c => Math.max(0, c.end - now());
  const live = c => !!c && c.live && left(c) > 0;
  const byRid = rid => chats.find(c => c.rid === rid);
  const rk = c => c.rid + '/' + c.start;
  const rn = c => c.lines.reduce((a, l) => (l.w === 'v' ? Math.max(a, l.n) : a), 0);
  const cid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  const post = (b, keepalive) => fetch('/api/chat-admin', { method: 'POST', keepalive, headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) });
  const changed = () => { if (api.onchange) api.onchange(); };
  const note = t => { if (api.onnote) api.onnote(t); };
  const watching = () => (cur && !document.hidden ? cur : null); // the conversation Omkar is looking at
  const markRead = c => { const n = rn(c); if (n > (readMap[rk(c)] || 0)) { readMap[rk(c)] = n; ls.set('me_chat_read', readMap); } };

  async function poll() {
    clearTimeout(pollT); pollT = 0;
    const q = new URLSearchParams(), at = watching(), my = ++reqN;
    if (cur) q.append('rid', cur);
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
      // the store can miss a read: a chat that should still be live stays until it's gone three times running.
      // An ended one stays as it was, so its conversation doesn't change under Omkar.
      chats = [...got, ...chats.filter(c => !got.some(g => g.rid === c.rid) && (!live(c) || (c.miss = (c.miss || 0) + 1) < 3))];
      for (const c of got) {
        const known = new Set(c.lines.map(l => l.c));
        pending[c.rid] = (pending[c.rid] || []).filter(x => !known.has(x.c));
        for (const x of pending[c.rid]) if (x.st === 's' && ++x.miss > 2) { x.st = 'p'; x.miss = 0; } // said sent but never arrived: send it again
        if (c.rid === watching()) markRead(c);
      }
      flush();
      changed();
    } catch (e) {}
    schedule();
  }
  function schedule() {
    clearTimeout(pollT);
    if (document.hidden) return;
    if (live(byRid(cur))) pollT = setTimeout(poll, 2500);
    else if (chats.some(live)) pollT = setTimeout(poll, chats.some(c => live(c) && !c.wait) ? 6000 : 15_000);
  }
  setInterval(() => {
    let out = false;
    for (const c of chats) if (c.live && !left(c) && !c.out) c.out = out = true; // the clock just ran out
    if (out) { changed(); poll(); }
    if (api.ontick && !document.hidden) api.ontick();
  }, 1000);

  // One reply at a time, oldest first, so fast typing can't swap or lose any.
  async function flush() {
    if (sending) return;
    sending = true;
    const next = () => { for (const rid in pending) { const x = pending[rid].find(y => y.st === 'p'); if (x) return [rid, x]; } };
    for (let n; (n = next());) { await deliver(...n); changed(); }
    sending = false;
  }
  async function deliver(rid, x) {
    for (let tries = 0; tries < 4; tries++) {
      try {
        const r = await post({ action: 'send', rid, t: x.t, c: x.c }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { x.st = 's'; x.miss = 0; poll(); return; }
        if (j.why === 'ended' || j.why === 'none') { x.st = 'x'; note('That chat has ended.'); poll(); return; }
        if (j.why === 'full' || j.why === 'bad') { x.st = 'x'; note(j.why === 'full' ? 'Message limit reached.' : "That message couldn't be sent."); return; }
      } catch (e) {}
      if (tries < 3) await wait(1000 * 2 ** tries); // a hiccup; the client id makes a repeat safe
    }
    x.st = 'f';
  }
  // "away" for the reader right away, and their next message pings instead of being missed for 20 s
  const leave = () => { if (live(byRid(cur))) post({ action: 'leave', rid: cur }, true).catch(() => {}); };

  const api = window.MeChat = {
    onchange: null, ontick: null, onnote: null,
    /** The newest chat with this reader that the live store still has: live, or ended within a day. */
    get: byRid,
    /** It ended less than a day ago, so opening it again carries on with the same messages. */
    canResume: rid => { const c = byRid(rid); return !!c && !live(c) && now() - c.end < 864e5; },
    all: () => chats,
    /** Open, but the reader hasn't come yet: their 10 minutes start when they open it. */
    isWaiting: rid => { const c = byRid(rid); return live(c) && !!c.wait; },
    isLive: rid => live(byRid(rid)),
    left: rid => { const c = byRid(rid); return c ? left(c) : 0; },
    isUnread: rid => { const c = byRid(rid); return !!c && live(c) && rn(c) > (readMap[rk(c)] || 0); },
    /** Its messages in order, the ones still on their way last. st: p sending, s sent, f failed, x not sent. */
    lines(rid) {
      const c = byRid(rid); if (!c) return [];
      const known = new Set(c.lines.map(l => l.c)), on = live(c);
      return [...c.lines, ...(pending[rid] || []).filter(x => x.start === c.start && !known.has(x.c)).map(x => ({ w: 'o', t: x.t, at: x.at, c: x.c, st: x.st === 'f' && !on ? 'x' : x.st }))];
    },
    send(rid, t) {
      const c = byRid(rid); if (!live(c)) return false;
      (pending[rid] = pending[rid] || []).push({ c: cid(), t, at: now(), st: 'p', start: c.start });
      lastTyping = 0; changed(); flush();
      return true;
    },
    retry(rid, c) { const x = (pending[rid] || []).find(y => y.c === c); if (x) { x.st = 'p'; changed(); flush(); } },
    typing(rid) { if (live(byRid(rid)) && Date.now() - lastTyping > 4000) { lastTyping = Date.now(); post({ action: 'typing', rid }).catch(() => {}); } },
    /** Which conversation is on screen (null for none). */
    watch(rid) { if (rid === cur) return; leave(); cur = rid; if (rid) poll(); else schedule(); },
    /** Opens a 10-minute chat (the clock waits for the reader), or gives a running one a fresh 10 minutes. */
    async open(rid) {
      try {
        const r = await post({ action: 'open', rid }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { await poll(); return 'ok'; }
        return j.why === 'full' ? 'full' : 'failed';
      } catch (e) { return 'failed'; }
    },
    async end(rid) {
      const r = await post({ action: 'end', rid }).catch(() => null);
      await poll();
      return !!(r && r.ok);
    },
    /** A saved chat, read once and kept: { start, end, lines }, or null when it can't be loaded. */
    async saved(rid, start) {
      const k = rid + '/' + start;
      if (savedCopies[k]) return savedCopies[k];
      try {
        const r = await fetch('/api/chat-admin?saved=' + rid + '&start=' + start, { cache: 'no-store' }), j = await r.json();
        if (r.ok && j.saved && Array.isArray(j.saved.lines)) return (savedCopies[k] = { ...j.saved, got: now() });
      } catch (e) {}
      return null;
    },
    /** Drops kept copies saved again since (a chat that was restarted). */
    stale(rid, start, at) { const k = rid + '/' + start; if (savedCopies[k] && savedCopies[k].got < at) delete savedCopies[k]; },
    savedNow: (rid, start) => savedCopies[rid + '/' + start] || null,
    refresh: poll,
  };

  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); else { clearTimeout(pollT); leave(); } });
  addEventListener('pagehide', leave);
  poll();
})();
