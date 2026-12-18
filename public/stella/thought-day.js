/* Thought of the day: which thought belongs to which day. Shared by the home page and /me.

   thoughts.json is one list with two kinds of entry:
   - dated   { "date": "2026-12-25", "text": "..." }  shows on that day only (in the reader's time zone)
   - pooled  { "text": "..." }                         no date: the pool fills every day without a dated one

   The pool plays in file order, one a day from POOL_START, and loops when it runs out. Add new pool
   thoughts at the end: until the pool loops, that leaves every past day's thought where it was, so
   reactions in /me keep pointing at the thought the reader actually saw. No server, no cron: every
   visitor works out the same thought from the date, so it can't go stale. */
(() => {
  const POOL_START = '2026-12-18';
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const iso = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in the reader's zone
  const dayNo = s => Math.round(Date.parse(s + 'T00:00:00Z') / 864e5);
  const shift = (s, n) => new Date((dayNo(s) + n) * 864e5).toISOString().slice(0, 10);
  const clean = list => Array.isArray(list) ? list.filter(x => x && typeof x.text === 'string' && x.text.trim()) : [];

  /** The thought for one date, as { date, text, more?, link? }, or null. */
  function forDate(list, date){
    list = clean(list);
    const dated = list.filter(x => DATE.test(x.date || ''));
    const own = dated.find(x => x.date === date);
    if (own) return own;
    const pool = list.filter(x => !x.date);
    const k = dayNo(date) - dayNo(POOL_START);
    if (pool.length && k >= 0) return { ...pool[k % pool.length], date };
    // no pool (or a day before it started): the newest dated thought up to that day, as before
    const prev = dated.filter(x => x.date <= date).sort((a, b) => b.date.localeCompare(a.date))[0];
    return prev || null;
  }

  /** Thoughts for today and the days before it, newest first, one per date. */
  function recent(list, date = iso(), days = 30){
    const out = [], seen = new Set();
    for (let i = 0; i < days; i++){
      const t = forDate(list, shift(date, -i));
      if (t && !seen.has(t.date)){ seen.add(t.date); out.push(t); }
    }
    return out;
  }

  window.ThoughtDay = { iso, forDate, recent, POOL_START };
})();
