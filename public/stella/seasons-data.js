/* Seasons: which festival layer shows on which day. Shared by the home page, the /me app and the tests.

   A season is { id, name, from, to, sky, stella, patio, greet, check? }.
   - from/to are "YYYY-MM-DD" for one year, or "MM-DD" for a date that repeats every year
     (an every-year window may wrap the new year, like 12-31 to 01-01).
   - sky, stella and patio each name one piece from PIECES ("none" for nothing).
   - check: 1 marks a date that moves with the moon and should be confirmed for that year.
   Days are counted in India time. When two windows cover the same day, the one that started later wins.
   The /me app can save its own list to the Blob store; without one, DEFAULTS is the schedule. */
(() => {
  const PIECES = {
    sky: ['none', 'snow', 'fireworks', 'kites', 'tricolour', 'gulal', 'lanterns', 'petals', 'crescent', 'moon', 'sun'],
    stella: ['none', 'santa', 'party', 'garland', 'splash', 'rakhi', 'feather', 'dandiya'],
    patio: ['none', 'snowlights', 'lights', 'trilights', 'diyas', 'kandil', 'rangoli', 'pookalam', 'toran', 'gudi', 'modak', 'bonfire', 'wheat', 'splash', 'handi']
  };
  const S = (id, name, from, to, sky, stella, patio, greet, check) => ({ id, name, from, to, sky, stella, patio, greet, ...(check ? { check: 1 } : {}) });
  // 2027 dates from published Indian holiday calendars; lunar ones flagged to confirm each year
  const DEFAULTS = [
    S('harvest', 'Lohri, Sankranti and Pongal', '2027-01-13', '2027-01-15', 'kites', 'none', 'bonfire', 'Happy Sankranti and Pongal', 1),
    S('republic', 'Republic Day', '01-26', '01-26', 'tricolour', 'none', 'trilights', 'Happy Republic Day'),
    S('shivratri', 'Maha Shivratri', '2027-03-06', '2027-03-06', 'moon', 'none', 'diyas', 'Happy Maha Shivratri', 1),
    S('eid-fitr', 'Eid al-Fitr', '2027-03-10', '2027-03-11', 'crescent', 'none', 'lights', 'Eid Mubarak', 1),
    S('holi', 'Holi', '2027-03-21', '2027-03-23', 'gulal', 'splash', 'splash', 'Happy Holi', 1),
    S('padwa', 'Gudi Padwa and Ugadi', '2027-04-07', '2027-04-07', 'petals', 'garland', 'gudi', 'Happy Gudi Padwa and Ugadi', 1),
    S('baisakhi', 'Baisakhi', '2027-04-13', '2027-04-14', 'kites', 'none', 'wheat', 'Happy Baisakhi', 1),
    S('ram-navami', 'Ram Navami', '2027-04-15', '2027-04-15', 'petals', 'garland', 'diyas', 'Happy Ram Navami', 1),
    S('eid-adha', 'Eid al-Adha', '2027-05-17', '2027-05-17', 'crescent', 'none', 'lights', 'Eid Mubarak', 1),
    S('independence', 'Independence Day', '08-15', '08-15', 'tricolour', 'none', 'trilights', 'Happy Independence Day'),
    S('rakhi', 'Raksha Bandhan', '2027-08-17', '2027-08-17', 'petals', 'rakhi', 'lights', 'Happy Raksha Bandhan', 1),
    S('janmashtami', 'Janmashtami', '2027-08-24', '2027-08-25', 'none', 'feather', 'handi', 'Happy Janmashtami', 1),
    S('ganesh', 'Ganesh Chaturthi', '2027-09-04', '2027-09-10', 'petals', 'garland', 'modak', 'Ganpati Bappa Morya', 1),
    S('onam', 'Onam', '2027-09-11', '2027-09-14', 'petals', 'none', 'pookalam', 'Happy Onam', 1),
    S('navratri', 'Navratri and Durga Puja', '2027-09-30', '2027-10-08', 'petals', 'dandiya', 'lights', 'Happy Navratri', 1),
    S('dussehra', 'Dussehra', '2027-10-09', '2027-10-10', 'fireworks', 'none', 'toran', 'Happy Dussehra', 1),
    S('diwali', 'Diwali', '2027-10-26', '2027-10-31', 'fireworks', 'garland', 'kandil', 'Happy Diwali', 1),
    S('chhath', 'Chhath Puja', '2027-11-04', '2027-11-05', 'sun', 'none', 'diyas', 'Happy Chhath Puja', 1),
    S('gurpurab', 'Guru Nanak Jayanti', '2027-11-14', '2027-11-14', 'lanterns', 'none', 'lights', 'Happy Gurpurab', 1),
    S('christmas', 'Christmas', '12-20', '12-26', 'snow', 'santa', 'snowlights', 'Merry Christmas'),
    S('newyear', "New Year's Eve", '12-31', '01-01', 'fireworks', 'party', 'lights', 'Happy new year')
  ];
  const FULL = /^\d{4}-\d{2}-\d{2}$/, ANNUAL = /^\d{2}-\d{2}$/;
  /** Today in India time, as YYYY-MM-DD. */
  const today = (now = Date.now()) => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10);
  const shift = (iso, n) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
  /** The day a window started, if it covers `iso`, else null. Every-year windows can wrap the new year. */
  function startOn(s, iso){
    if (FULL.test(s.from) && FULL.test(s.to)) return s.from <= iso && iso <= s.to ? s.from : null;
    if (!ANNUAL.test(s.from) || !ANNUAL.test(s.to)) return null;
    const y = iso.slice(0, 4), md = iso.slice(5);
    if (s.from <= s.to) return s.from <= md && md <= s.to ? y + '-' + s.from : null;
    if (md >= s.from) return y + '-' + s.from;                 // wrapping window, before new year
    if (md <= s.to) return (+y - 1) + '-' + s.from;            // wrapping window, after new year
    return null;
  }
  /** The season showing on `iso` (YYYY-MM-DD), or null. The later start wins an overlap. */
  function pick(list, iso = today()){
    let best = null, at = '';
    for (const s of list || []){ const st = startOn(s, iso); if (st && st >= at){ best = s; at = st; } }
    return best;
  }
  /** The next season to start after `iso`, with its start date, within a year. */
  function next(list, iso = today()){
    for (let i = 1; i <= 366; i++){ const d = shift(iso, i), s = pick(list, d); if (s && startOn(s, d) === d) return { season: s, from: d }; }
    return null;
  }
  window.SeasonDays = { PIECES, DEFAULTS, today, pick, next, startOn, shift };
})();
