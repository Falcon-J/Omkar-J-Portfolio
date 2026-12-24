/* Live chat after a gift (reader's side). When Omkar sends this reader a gift, a 10-minute text chat
   opens for them; the clock starts when they open it. A purple chip with a countdown appears in the header; nothing opens by itself. Once
   there is a gift or a chat the chip stays (as a plain speech bubble when nothing is live), so the gift
   and every message can be found again, and the reader can ask for another chat.
   Stella's paw card sits in the same panel: it can be turned over, signed, and carried out onto the page (pawcard.js).
   Desktop: a small non-modal panel under the chip. Phone: a bottom sheet.
   Sync works like a tiny Telegram client: every message has a per-sender number and a client id (so a
   retry lands once), read state is one "read up to n" mark, and each poll returns the whole short chat.
   Messages leave one at a time, in order. A failed or empty answer never clears a chat that is on
   screen: polling carries on and the next good answer wins.
   API: /api/chat (see lib/chat.ts). Only the reader's random id (tod-rid) is sent. */
(() => {
  const ls = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
  const rid = ls.get('tod-rid');
  const head = document.querySelector('header.top'), games = document.getElementById('gbtn');
  if (!/^[a-f0-9]{8}$/.test(rid || '') || !head || !games) return;

  const MAX = 200, EMAIL = 'omkarjawalikar04@gmail.com', LINKEDIN = 'https://www.linkedin.com/in/omkar-jawalikar';
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const phone = () => matchMedia('(max-width:767px)').matches;
  const coarse = matchMedia('(pointer: coarse)').matches;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // links and email addresses become links; everything else stays text
  const rich = s => esc(s).replace(/\bhttps:\/\/[^\s<]+[^\s<.,;:!?)'"]/g, u => `<a href="${u}" target="_blank" rel="noopener nofollow ugc">${u}</a>`)
    .replace(/(^|[\s(])([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})/gi, (m, p, e) => `${p}<a href="mailto:${e}">${e}</a>`);
  const I = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const X = I('<path d="M6 6l12 12M18 6 6 18"/>'), SEND = I('<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>');
  const MAIL = I('<rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-10 5L2 7"/>'), LI = I('<path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6z"/><rect width="4" height="12" x="2" y="9"/><circle cx="4" cy="4" r="2"/>');
  const BUB = I('<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>'), GIFT = I('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13"/><path d="M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0-5A4.8 8 0 0 1 12 8a4.8 8 0 0 1 4.5-5 2.5 2.5 0 0 1 0 5"/>');
  const TICK = I('<path d="M4 12.5 9 17 20 6"/>'), TICK2 = I('<path d="M2 12.5 6.5 17 17 6"/><path d="m12 15.5 1.5 1.5L24 6"/>'), CLOCK = I('<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2"/>');

  document.head.insertAdjacentHTML('beforeend', `<style>
.chchip{all:unset;box-sizing:border-box;position:relative;display:inline-flex;align-items:center;gap:var(--space-100);min-height:44px;min-width:44px;padding:0 var(--space-150) 0 var(--space-150);border:1px solid var(--chg);border-radius:var(--r);background:var(--chgbg);color:var(--chg);font:500 var(--type-small) var(--mono);cursor:pointer}
.chchip,.chp{--chg:#c9a2ff;--chgbg:#2a2140}
:root[data-theme=light] .chchip,:root[data-theme=light] .chp{--chg:#6b3fb8;--chgbg:#ece3fb}
.chchip[hidden]{display:none}
.chchip:hover,.chchip[aria-expanded=true]{box-shadow:inset 0 0 0 1px var(--chg)}
.chchip:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.chchip .chrg{width:22px;height:22px;flex:none}
.chchip .chrg circle{fill:none;stroke-width:3}
.chchip .chrg .chb{stroke:color-mix(in srgb,var(--chg) 30%,transparent)}
.chchip .chrg .chf{stroke:var(--chg);transform:rotate(-90deg);transform-origin:50% 50%}
.chchip>svg:not(.chrg){width:20px;height:20px;display:none}.chchip.idle{padding:0;width:44px;justify-content:center;border-color:var(--line-ctl);background:none}.chchip.idle>svg:not(.chrg){display:block}.chchip.idle .chrg,.chchip.idle .t{display:none}
.chp .hi{display:flex;gap:var(--space-150);align-items:center;margin:0 0 var(--space-050);font-size:var(--text-small);line-height:var(--lh-small)}.chp .hi img{width:32px;height:24px;flex:none;image-rendering:pixelated}.chp .hi span{flex:1}.chp .hi .btn{min-height:44px}
.chp .ls>div:not(.hi):not(.slot){display:contents}
.chp .slot{position:relative;flex:none;align-self:center;width:240px;margin:var(--space-050) 0 var(--space-100);text-align:center}.chp .slot:not(.out){min-height:394px}.chp .slot[hidden]{display:none}.chp .slot .btn{margin-top:var(--space-200)}
.chp .slot .gone{display:none;height:88px;place-items:center;border:2px dashed var(--line-ctl);border-radius:var(--r-card);color:var(--mute);font-size:var(--text-small);line-height:var(--lh-small);margin:0}.chp .slot.out .gone{display:grid}
.pc.placed{position:absolute;z-index:20}
.chchip .t{font:600 var(--type-small) var(--mono);font-variant-numeric:tabular-nums}
.chchip .un{position:absolute;top:-4px;right:-4px;width:12px;height:12px;border-radius:50%;background:var(--accent);border:2px solid var(--bg)}
.chchip .un[hidden]{display:none}
.chchip.low{--chg:var(--accent);--chgbg:color-mix(in srgb,var(--accent) 14%,var(--bg))}
@media (max-width:767px){.chchip{padding:0 var(--space-150)}}
@media (max-width:479px){.chchip{padding:0 var(--space-100)}.chchip .chrg{display:none}}
@media (max-width:479px){.chchip:not([hidden])+#gbtn{font-size:0;gap:0;min-width:44px;padding:0 var(--space-150)}.chchip:not([hidden])+#gbtn *{font-size:0}header.top:has(.chchip:not([hidden])) button{flex-shrink:0}}
.chp{position:fixed;z-index:45;display:flex;flex-direction:column;width:360px;height:min(470px,calc(100dvh - 84px));background:var(--bg2);color:var(--fg);border:2px solid var(--fg);border-radius:var(--r-card);box-shadow:6px 6px 0 var(--chg)}
.chp[hidden]{display:none}
@media (max-width:767px){.chp{left:8px!important;right:8px;top:auto!important;width:auto;height:min(560px,calc(var(--vvh,100dvh) - 80px));bottom:calc(8px + var(--kb,0px));border-radius:var(--r-sheet);box-shadow:0 -4px 0 var(--chg)}}
.chp:has(.slot:not([hidden]):not(.out)){height:min(680px,calc(100dvh - 84px))}
@media (max-width:767px){.chp:has(.slot:not([hidden]):not(.out)){height:min(660px,calc(var(--vvh,100dvh) - 72px))}}
.chp .grab{display:none}
@media (max-width:767px){.chp .grab{display:block;width:40px;height:4px;border-radius:2px;background:var(--line-ctl);margin:8px auto 0}}
.chp .hd{display:flex;align-items:center;gap:var(--space-150);padding:var(--space-150) var(--space-100) var(--space-150) var(--space-200);border-bottom:1px solid var(--line)}
.chp .hd>div{flex:1;min-width:0}
.chp h2{font:600 var(--type-h3) var(--pix);margin:0}
.chp .sub{display:flex;flex-wrap:wrap;align-items:center;gap:var(--space-050) var(--space-150);font-size:var(--text-small);line-height:var(--lh-small);color:var(--mute);margin:0}
.chp .clk{display:inline-flex;padding:var(--space-025) var(--space-100);border-radius:var(--r-chip);background:var(--chgbg);color:var(--chg);font:600 var(--type-small) var(--mono);font-variant-numeric:tabular-nums}
.chp .clk[hidden]{display:none}.chp .clk.low{background:color-mix(in srgb,var(--accent) 16%,transparent);color:var(--accent)}
.chp .pres{display:inline-flex;align-items:center;gap:var(--space-100)}
.chp .pres i{width:8px;height:8px;border-radius:50%;background:var(--ok)}
.chp .pres.off i{display:none}.chp .pres.away i{background:var(--line-ctl)}
.chp .x{all:unset;box-sizing:border-box;display:grid;place-items:center;width:44px;height:44px;border-radius:var(--r);color:var(--mute);cursor:pointer}
.chp .x:hover{color:var(--fg);background:color-mix(in srgb,var(--fg) 8%,transparent)}
.chp .x:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
.chp .x svg{width:18px;height:18px}
.chp .ls{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:var(--space-200) var(--space-200) var(--space-100);display:flex;flex-direction:column;gap:var(--space-100)}
.chp .note{font-size:var(--text-caption);line-height:var(--lh-caption);color:var(--mute);text-align:center;margin:0;padding:0 var(--space-150) var(--space-050)}
.chp .wel{display:flex;gap:var(--space-150);align-items:flex-start;padding:var(--space-150);border:1px solid var(--chg);border-radius:var(--r);background:var(--chgbg);font-size:var(--text-small);line-height:var(--lh-small);margin:0}
.chp .wel svg{flex:none;width:22px;height:22px;color:var(--chg);margin-top:var(--space-025)}
.chp .wel b{display:block;font-weight:500;color:var(--chg);font-size:var(--text-caption);line-height:var(--lh-caption);letter-spacing:.06em;text-transform:uppercase}
.chp .m{max-width:80%;padding:var(--space-100) var(--space-150);border-radius:var(--r-sheet);font-size:var(--text-small);line-height:var(--lh-small);overflow-wrap:anywhere;white-space:pre-wrap;margin:0}
.chp .m.o{align-self:flex-start;background:var(--chgbg);border:1px solid color-mix(in srgb,var(--chg) 55%,transparent);border-bottom-left-radius:var(--r-chip)}
.chp .m.v{align-self:flex-end;background:var(--surface-2);border:1px solid var(--line);border-bottom-right-radius:var(--r-chip)}
.chp .m.v+.m.v,.chp .m.o+.m.o{margin-top:calc(-1*var(--space-050))}
.chp .m.v+.m.v{border-top-right-radius:var(--r-chip)}.chp .m.o+.m.o{border-top-left-radius:var(--r-chip)}
.chp .m a{color:inherit;text-underline-offset:3px}
.chp .w{display:flex;align-items:center;justify-content:flex-end;gap:var(--space-050);font-size:var(--text-caption);line-height:var(--lh-caption);color:var(--mute);margin-top:var(--space-025);white-space:normal}
.chp .m.o .w{justify-content:flex-start}
.chp .w svg{width:15px;height:15px}
.chp .rd{display:inline-flex;color:var(--chg)}
.chp .m.fail{border-color:var(--bad)}
.chp .m.fail .w{color:var(--bad)}
.chp .rt{all:unset;cursor:pointer;color:var(--bad);text-decoration:underline;text-underline-offset:3px;min-height:24px;display:inline-flex;align-items:center}
.chp .rt:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.chp .sys{align-self:center;font-size:var(--text-caption);line-height:var(--lh-caption);color:var(--mute);margin:0}
.chp .typ{align-self:flex-start;display:inline-flex;align-items:center;gap:var(--space-100);padding:var(--space-100) var(--space-150);border-radius:var(--r-sheet);border-bottom-left-radius:var(--r-chip);background:var(--chgbg);color:var(--chg);font-size:var(--text-caption);line-height:var(--lh-caption)}
.chp .typ[hidden]{display:none}
.chp .dots{display:inline-flex;gap:3px}.chp .dots b{width:4px;height:4px;border-radius:50%;background:currentColor;opacity:.4}
/* pixel motion: every animation moves in hard steps (steps()), like sprite frames; all off for reduced motion */
.chp .sd{box-shadow:2px 2px 0 var(--fg)}
.chp .sd:not([aria-disabled=true]):active{transform:translate(2px,2px);box-shadow:none}
.chp .dots b{border-radius:0}
.chchip .un{border-radius:0}
@media (prefers-reduced-motion:no-preference){
.chchip.arrive{animation:chpop .5s steps(2) both}
.chchip.arrive::before{content:'';position:absolute;left:50%;top:50%;width:4px;height:4px;margin:calc(-1*var(--space-025));pointer-events:none;animation:chspark .5s steps(4) both}
.chchip .un:not([hidden]){animation:chblink .3s steps(1) 4}
.chp.opening{animation:chpix .26s steps(6) both}
.chp.closing{animation:chpixout .16s steps(4) both}
.chp .m.new{animation:chmsg .21s steps(3) both}
.chp .m.o.new{transform-origin:0 100%}.chp .m.v.new{transform-origin:100% 100%}
.chp .end>div{animation:chmsg .21s steps(3) both;transform-origin:50% 100%}
.chp .dots b{animation:chhop .9s steps(1) infinite}.chp .dots b:nth-child(2){animation-delay:.15s}.chp .dots b:nth-child(3){animation-delay:.3s}
.chp .x svg{transition:transform .16s steps(2)}.chp .x:hover svg{transform:rotate(90deg)}
.chp .sd svg{transition:transform .16s steps(2)}.chp .sd.go svg{animation:chfly .32s steps(4)}
}
@media (prefers-reduced-motion:no-preference) and (max-width:767px){.chp.opening{animation:chpixup .26s steps(5) both}.chp.closing{animation:chpixdn .16s steps(4) both}}
@keyframes chpop{0%{transform:scale(0)}45%{transform:scale(1.2)}75%{transform:scale(.92)}100%{transform:none}}
@keyframes chspark{0%{opacity:1;box-shadow:-8px -8px 0 var(--chg),8px -8px 0 var(--chg),-8px 8px 0 var(--chg),8px 8px 0 var(--chg),0 -12px 0 var(--accent),0 12px 0 var(--accent)}100%{opacity:0;box-shadow:-26px -18px 0 var(--chg),26px -18px 0 var(--chg),-26px 18px 0 var(--chg),26px 18px 0 var(--chg),0 -28px 0 var(--accent),0 28px 0 var(--accent)}}
@keyframes chblink{50%{opacity:0}}
@keyframes chpix{0%{clip-path:inset(0 0 100% 100%)}100%{clip-path:inset(-4px -10px -10px -4px)}}
@keyframes chpixout{0%{clip-path:inset(-4px -10px -10px -4px)}100%{clip-path:inset(0 0 100% 100%)}}
@keyframes chpixup{0%{transform:translateY(105%)}100%{transform:none}}
@keyframes chpixdn{100%{transform:translateY(105%)}}
@keyframes chmsg{0%{opacity:0;transform:scale(.5) translateY(8px)}100%{opacity:1;transform:none}}
@keyframes chhop{0%{transform:translateY(-3px);opacity:1}34%{transform:none;opacity:.45}}
@keyframes chfly{0%{transform:none}50%{transform:translate(6px,-6px);opacity:0}51%{transform:translate(-6px,6px);opacity:0}100%{transform:none;opacity:1}}
.chp .ft{border-top:1px solid var(--line);padding:var(--space-150) var(--space-150) var(--space-150) var(--space-150)}
.chp form{display:flex;gap:var(--space-100);align-items:flex-end;margin:0}
.chp textarea{flex:1;min-width:0;min-height:44px;max-height:96px;resize:none;padding:var(--space-150) var(--space-150);border:1px solid var(--line-ctl);border-radius:var(--r-card);background:var(--bg);color:var(--fg);font:var(--type-body) var(--mono)}
@media (min-width:768px){.chp textarea{font-size:var(--text-small);line-height:var(--lh-small)}}
.chp textarea:focus-visible{outline:2px solid var(--accent);outline-offset:0}
.chp .sd{all:unset;box-sizing:border-box;display:grid;place-items:center;width:44px;height:44px;flex:none;border-radius:var(--r);background:var(--accent);color:var(--accent-ink);cursor:pointer}
.chp .sd[aria-disabled=true]{opacity:.45;cursor:default}
.chp .sd:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.chp .sd svg{width:18px;height:18px}
.chp .cnt{display:flex;justify-content:space-between;gap:var(--space-100);font-size:var(--text-caption);line-height:var(--lh-caption);color:var(--mute);margin:var(--space-050) var(--space-025) 0}.chp .cnt:has(span:last-child:empty){display:none}
.chp .cnt .over{color:var(--bad)}
.chp .end{padding:var(--space-200) var(--space-200) var(--space-200);border-top:1px solid var(--line)}
.chp .end p{font-size:var(--text-small);line-height:var(--lh-small);margin:0 0 var(--space-100)}
.chp .end div{display:flex;flex-wrap:wrap;gap:var(--space-100)}.chp .end .btn{flex:1}.chp .end .btn.pri{flex:1 0 100%}
.chp .end .btn svg{width:16px;height:16px}
.chp .end .btn{text-decoration:none;color:inherit}
.chp .end .btn.pri{color:var(--accent-ink)}
.todp .tchat{margin:var(--space-100) 0 var(--space-150);font-size:var(--text-small);line-height:var(--lh-small)}
.todp .tchat button{all:unset;cursor:pointer;color:var(--accent);text-decoration:underline;text-underline-offset:3px;min-height:24px}
.todp .tchat button:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
</style>`);

  // ---- the header chip ----
  const C = 2 * Math.PI * 9;
  const chip = document.createElement('button');
  chip.type = 'button'; chip.className = 'chchip'; chip.hidden = true;
  chip.setAttribute('aria-expanded', 'false'); chip.setAttribute('aria-controls', 'chp');
  chip.innerHTML = `<svg class="chrg" viewBox="0 0 22 22" aria-hidden="true"><circle class="chb" cx="11" cy="11" r="9"/><circle class="chf" cx="11" cy="11" r="9" stroke-dasharray="${C} ${C}"/></svg>${BUB}<span class="t" aria-hidden="true">10:00</span><i class="un" aria-hidden="true" hidden></i>`;
  games.before(chip);

  // ---- the panel ----
  const p = document.createElement('div');
  p.className = 'chp'; p.id = 'chp'; p.hidden = true;
  p.setAttribute('role', 'dialog'); p.setAttribute('aria-labelledby', 'chph');
  p.innerHTML = `<span class="grab" aria-hidden="true"></span><div class="hd"><div><h2 id="chph" class="sr">Live chat</h2><p class="sub"><span class="clk">10:00</span><span class="pres away"><i aria-hidden="true"></i><span></span></span></p></div><button class="x" type="button" aria-label="Close chat">${X}</button></div>`
    + `<div class="ls" role="log" aria-live="polite" aria-label="Messages"><div></div><div class="slot" hidden><p class="gone">Your card is on the page.</p><button class="btn" type="button" data-carry>put on the page</button></div><div></div></div><div class="tail"></div>`;
  document.body.append(p);
  const live = document.createElement('p'); live.className = 'sr'; live.setAttribute('aria-live', 'polite'); document.body.append(live);
  const say = m => { live.textContent = ''; setTimeout(() => { live.textContent = m; }, 60); };

  // ---- state ----
  // The last chat and the gift are kept on this device for a month, so they're still here after the site let go of them.
  const KEEP = 30 * 864e5, TEN = 600_000;
  const kept = ls.get('chat-keep'), old = kept && kept.rid === rid && Array.isArray(kept.lines) && Date.now() - kept.end < KEEP ? { read: { v: 0, o: 0 }, typing: {}, ...kept, live: false } : null;
  const gift = () => { const g = ls.get('tod-gift'); return g && Date.now() - g.at < KEEP ? g : null; };
  const giftNew = () => { const g = gift(); return !!g && ls.get('tod-gift-seen') !== g.at; };
  const card = () => { const c = ls.get('paw-card'); return c && c.rid === rid && c.at ? c : null; }; // theirs to keep, so it never runs out
  const cardNew = () => { const c = card(); return !!c && !c.seen; };
  const TITLE = document.title;
  let asking = false, askNote = '';
  let chat = old, off = 0, pending = [], opened = false, pollT = 0, tickT = 0, watchEnd = 0, watchGap = 15_000, reqN = 0, doneN = 0, misses = 0, sending = false, lastTyping = 0, failNote = '', lastLabelMin = -1, animNew = false, shutT = 0;
  const seen = new Set(); // lines already drawn once; only new ones get the pop-in
  const now = () => Date.now() + off;
  const left = () => chat ? Math.max(0, chat.end - now()) : 0;
  const fmt = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const readKey = () => 'chat-read-' + (chat ? chat.start : 0);
  const omkarN = () => chat ? chat.lines.filter(l => l.w === 'o').reduce((a, l) => Math.max(a, l.n), 0) : 0;
  const unread = () => omkarN() > (ls.get(readKey()) || 0);
  const isLive = () => !!chat && chat.live && left() > 0;
  const waiting = () => isLive() && !!chat.wait; // open, and the 10 minutes start when this reader opens it
  const mine = () => chat ? chat.lines.filter(l => l.w === 'v' && l.at >= (chat.from || 0)).length + pending.filter(x => !x.n).length : 0;

  const cid = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
  const clock = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  function paintChip() {
    if (!chat && !gift() && !card()) { chip.hidden = true; return; }
    const ms = left(), ended = !isLive(), low = !ended && ms <= 120_000;
    if (chip.hidden) { chip.hidden = false; if (!REDUCED) { chip.classList.add('arrive'); setTimeout(() => chip.classList.remove('arrive'), 600); } }
    chip.classList.toggle('low', low); chip.classList.toggle('idle', ended);
    chip.querySelector('.t').textContent = waiting() ? 'chat' : fmt(ms);
    chip.querySelector('.chf').setAttribute('stroke-dasharray', `${(C * (ended ? 0 : Math.min(1, ms / TEN))).toFixed(2)} ${C.toFixed(2)}`);
    const un = (unread() || giftNew() || cardNew()) && !opened;
    chip.querySelector('.un').hidden = !un;
    const min = ended ? -2 : waiting() ? -3 : Math.ceil(ms / 60000);
    if (min !== lastLabelMin || chip.dataset.un !== String(un)) { // the spoken label changes once a minute, not every second
      lastLabelMin = min; chip.dataset.un = un;
      chip.setAttribute('aria-label', (ended ? 'Your messages from Omkar' : waiting() ? 'Omkar opened a chat with you. The 10 minutes start when you open it' : 'Live chat, ' + min + (min === 1 ? ' minute' : ' minutes') + ' left') + (un ? ', new' : ''));
    }
    const c = p.querySelector('.clk'); c.textContent = fmt(ms); c.hidden = ended || waiting(); c.classList.toggle('low', low);
  }

  const reacted = () => { const x = ls.get('tod-react'); return !!(x && x.sent); };
  const cardRead = () => { if (opened && !document.hidden && cardNew()) ls.set('paw-card', { ...card(), seen: 1 }); };
  const giftRead = () => { const g = gift(); if (!g || !opened || document.hidden || !giftNew()) return; ls.set('tod-gift-seen', g.at); const tag = document.getElementById('todgift'); if (tag) tag.hidden = true; };
  const markRead = () => { const n = omkarN(); if (opened && !document.hidden && n > (ls.get(readKey()) || 0)) ls.set(readKey(), n); };

  function lines() {
    const server = chat ? chat.lines : [];
    const known = new Set(server.filter(l => l.c).map(l => l.c));
    pending = pending.filter(x => !known.has(x.c));
    return [...server, ...pending.map(x => ({ w: 'v', t: x.t, at: x.at, c: x.c, st: x.st }))];
  }

  // ---- Stella's paw card ----
  const CUT = '\u0001'; // marks the card's place in the list
  let cardEl = null, cardKey = '', loading = null;
  const loadCard = () => loading || (loading = new Promise((ok, no) => { const s = document.createElement('script'); s.src = '/stella/pawcard.js'; s.onload = ok; s.onerror = () => { loading = null; s.remove(); no(); }; document.head.append(s); }));
  const slotEl = p.querySelector('.slot'), carry = slotEl.querySelector('[data-carry]');
  async function showCard() {
    const c = card(); if (!c) return;
    try { await loadCard(); } catch (e) { return; }
    const k = c.at + (c.sig || '');
    if (!cardEl || (cardKey !== k && cardEl.sig() !== (c.sig || ''))) {
      const was = cardEl; cardEl = PawCard.make({ at: c.at, sig: c.sig, onsign: signCard }); if (was) was.remove();
      PawCard.drag(cardEl, document.body, { drop: dropped });
    }
    cardKey = k; seat();
  }
  // in the panel, or where they left it on the page
  function seat() {
    const c = card(), out = !!(c && c.out); if (!cardEl || !c) return;
    cardEl.classList.toggle('placed', out); slotEl.classList.toggle('out', out); carry.textContent = out ? 'put it back' : 'put on the page';
    if (out) { cardEl.style.left = Math.max(4, Math.min(c.out[0], document.body.clientWidth - 248)) + 'px'; cardEl.style.top = Math.max(70, Math.min(c.out[1], document.body.scrollHeight - 344)) + 'px'; if (cardEl.parentNode !== document.body) document.body.append(cardEl); }
    else { cardEl.style.left = cardEl.style.top = ''; if (cardEl.parentNode !== slotEl) slotEl.prepend(cardEl); }
  }
  const putCard = out => { const { out: _, ...c } = card(); ls.set('paw-card', out ? { ...c, out } : c); seat(); if (cardEl) cardEl.focus({ preventScroll: true }); };
  function dropped(x, y, from) {
    const b = document.body.getBoundingClientRect(), r = p.getBoundingClientRect(), cx = b.left + x + 120, cy = b.top + y + 168;
    const near = !card().out && Math.hypot(b.left + x - from.left, b.top + y - from.top) < 36; // barely moved: it was only a nudge
    if (opened && (near || (card().out && cx > r.left && cx < r.right && cy > r.top && cy < r.bottom))) putCard(null);
    else { if (opened) close(false); putCard([x, y]); }
  }
  async function signCard(sig) {
    try {
      const r = await fetch('/api/thought/card', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rid, sig }) }), j = await r.json().catch(() => ({}));
      if (r.ok && j.ok) { ls.set('paw-card', { ...card(), sig }); setTimeout(() => { if (opened) paintList(); }, 0); say('Signed. Omkar has it.'); return true; }
      if (j.why === 'signed') { if (window.__todGiftCheck) window.__todGiftCheck(); return 'Already signed.'; }
    } catch (e) {}
    return "Couldn't send. Try again.";
  }
  carry.addEventListener('click', () => {
    if (card().out) { putCard(null); return; }
    const d = document.body.getBoundingClientRect(); close(false); putCard([Math.round(Math.min(innerWidth * .08, 90)), Math.round(84 - d.top)]);
  });
  addEventListener('resize', () => { if (cardEl && card() && card().out) seat(); });
  window.__chatCard = c => { // what the site knows about this reader's card
    if (!c || typeof c.at !== 'number') return;
    const had = card(), same = had && had.at === c.at;
    if (same && (had.sig || '') === (c.sig || had.sig || '')) return;
    ls.set('paw-card', { ...(same ? had : {}), rid, at: c.at, ...(c.sig ? { sig: c.sig } : {}) });
    if (!same) { if (document.hidden) flag(true); if (!opened) { say("Omkar sent you Stella's paw card. It is in your messages, the button at the top of the page."); hail('meow! omkar sent you my card'); } }
    paint();
    if (card().out) showCard();
  };

  // one line from Stella: a hello, and what this is
  const hey = (t, more = '') => `<div class="hi"><img src="/stella/stella-face.png" width="16" height="12" alt="Stella"><span>${t}</span>${more}</div>`;
  function paintList(stick) {
    const box = p.querySelector('.ls'), atEnd = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
    const L = lines(), readO = chat ? chat.read.o : 0;
    let h = '', day = '';
    const dated = at => { const d = new Date(at).toDateString(); if (d === day) return ''; const first = !day; day = d; return first && d === new Date().toDateString() ? '' : `<p class="note">${d === new Date().toDateString() ? 'today' : new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</p>`; };
    let g = gift(); // the gift sits where it was sent, between the messages
    const giftBox = () => { const v = window.__todGiftView && window.__todGiftView(g), s = !v ? '' : v.flip ? `${dated(g.at)}${hey(`${chat ? '' : 'meow! Omkar says hi. '}This flip is for you.`, '<button class="btn" type="button" data-flip>watch</button>')}` : `${dated(g.at)}<div class="wel">${GIFT}<div><b>${esc(v.k)}</b>${v.h}</div></div>`; g = null; return s; };
    const said = L.some(l => l.w === 'v'), wrote = L.some(l => l.w === 'o');
    if (isLive()) h += hey(said ? "purr. Omkar gets a ping when you write." : wrote ? "meow! I'm Stella. Omkar wrote to you. Say hi back." : "meow! I'm Stella. Omkar says hi. You can talk to him here.") + (said ? '' : '<p class="note">Chats are saved.</p>');
    else if (chat) h += hey(L.length ? 'meow again! I kept your messages.' : 'meow! Omkar says hi.');
    const fresh = new Set();
    let c = card(); // so does the paw card: it stays put while what is above and below it is redrawn
    const cardLine = () => { const s = dated(c.at) + hey(c.sig ? 'purr. Omkar has your autograph.' : 'meow! This is my card. Flip it, sign it.') + CUT; c = null; return s; };
    for (const l of L) {
      if (c && c.at <= l.at) h += cardLine();
      if (g && g.at <= l.at) h += giftBox();
      h += dated(l.at);
      const k = l.c || l.w + l.n;
      if (!seen.has(k)) { seen.add(k); if (animNew) fresh.add(k); }
      let w = '';
      if (l.w === 'o') w = `<span class="w"><span class="sr">Omkar, </span>${clock(l.at)}</span>`;
      else if (l.st === 'x' || (l.st === 'f' && !isLive())) w = `<span class="w">not sent</span>`;
      else if (l.st === 'f') w = `<span class="w"><button class="rt" type="button" data-retry="${l.c}">retry</button></span>`;
      else if (l.st === 'p') w = `<span class="w">${CLOCK}<span class="sr">sending</span></span>`;
      else w = `<span class="w">${clock(l.at)}${l.n && l.n <= readO ? `<span class="rd">${TICK2}</span><span class="sr">read</span>` : `${TICK}<span class="sr">sent</span>`}</span>`;
      h += `<p class="m ${l.w}${l.st === 'f' || l.st === 'x' ? ' fail' : ''}${fresh.has(k) ? ' new' : ''}">${l.w === 'o' ? rich(l.t) : esc(l.t)}${w}</p>`;
    }
    if (g && c && c.at < g.at) h += cardLine();
    if (g) h += giftBox();
    if (c) h += cardLine();
    if (failNote) h += `<p class="sys">${esc(failNote)}</p>`;
    h += `<p class="typ" aria-hidden="true" ${chat && chat.typing && chat.typing.o && isLive() ? '' : 'hidden'}><span class="dots"><b></b><b></b><b></b></span><span class="sr">Omkar is typing</span></p>`;
    animNew = true;
    const [top, slot, end] = box.children, parts = h.includes(CUT) ? h.split(CUT) : ['', h];
    slot.hidden = !h.includes(CUT); if (!slot.hidden) showCard();
    let drew = false;
    [top, end].forEach((e, i) => { const plain = parts[i].replace(/ new"/g, '"'); if (e._h !== plain) { e.innerHTML = parts[i]; e._h = plain; drew = true; } });
    if (drew) { if (stick || atEnd) box.scrollTop = box.scrollHeight; }
    const pr = p.querySelector('.pres'), here = isLive() && chat.here;
    pr.classList.toggle('away', !here); pr.classList.toggle('off', !isLive());
    pr.lastElementChild.textContent = !isLive() ? 'from Omkar' : here ? 'here' : 'away';
  }

  function paintTail() {
    const tail = p.querySelector('.tail'), asked = !!(chat && chat.asked) || (ls.get('chat-asked') || 0) > Math.max(chat ? chat.end : 0, Date.now() - 432e5), want = isLive() ? 'form' : 'end' + asked + asking + askNote;
    if (tail.dataset.k === want) return;
    const had = tail.contains(document.activeElement);
    tail.dataset.k = want;
    if (want !== 'form') {
      tail.innerHTML = `<div class="end">${askNote || asked ? `<p role="status">${askNote || 'Asked. The chat opens here when Omkar is free.'}</p>` : ''}<div>${asked ? '' : `<button class="btn pri" type="button" data-ask${asking ? ' aria-disabled="true"' : ''}>${BUB}${chat ? 'chat again' : 'ask to chat'}</button>`}<a class="btn" href="mailto:${EMAIL}?subject=${encodeURIComponent('Following up on our chat')}">${MAIL}email</a><a class="btn" href="${LINKEDIN}" target="_blank" rel="noopener">${LI}LinkedIn</a></div></div>`;
      if (had) tail.querySelector('button,a').focus({ preventScroll: true });
      return;
    }
    tail.innerHTML = `<div class="ft"><form><label class="sr" for="chin">Message to Omkar</label><textarea id="chin" rows="1" maxlength="${MAX}" placeholder="Say something" enterkeyhint="send"></textarea><button class="sd" type="submit" aria-label="Send" aria-disabled="true">${SEND}</button></form><p class="cnt"><span></span><span aria-live="polite"></span></p></div>`;
    const ta = tail.querySelector('textarea');
    ta.value = ls.get('chat-draft') || '';
    count();
    ta.addEventListener('input', () => {
      ls.set('chat-draft', ta.value); count(); grow();
      if (ta.value.trim() && Date.now() - lastTyping > 4000 && isLive()) { lastTyping = Date.now(); post({ rid, typing: 1 }).catch(() => {}); }
    });
    ta.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !coarse && !e.isComposing) { e.preventDefault(); submit(); } });
    tail.querySelector('form').addEventListener('submit', e => { e.preventDefault(); submit(); });
  }
  const grow = () => { const ta = p.querySelector('textarea'); if (!ta) return; ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight + 2) + 'px'; };
  function count() {
    const ta = p.querySelector('textarea'); if (!ta) return;
    const n = [...ta.value].length, c = p.querySelector('.cnt span:last-child');
    p.querySelector('.sd').setAttribute('aria-disabled', !ta.value.trim() || n > MAX);
    c.textContent = n >= 150 ? n + ' / ' + MAX : ''; c.className = n >= 195 ? 'over' : '';
  }

  function paint(stick) { paintChip(); if (opened) { giftRead(); cardRead(); markRead(); paintTail(); paintList(stick); } }

  const keep = () => { if (chat && (chat.lines.length || chat.live)) ls.set('chat-keep', { rid, start: chat.start, from: chat.from, end: chat.end, lines: chat.lines, read: chat.read }); };
  // in another tab, the page title says there is something new
  const flag = on => { document.title = (on ? '(1) ' : '') + TITLE; };

  const hail = m => { if (window.__stellaSay) window.__stellaSay(m); };

  // ---- talking to the site ----
  const post = body => fetch('/api/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  async function poll() {
    clearTimeout(pollT); pollT = 0;
    let q = '/api/chat?rid=' + rid;
    markRead();
    const n = chat ? ls.get(readKey()) || 0 : 0;
    if (n && chat.read.v < n) q += '&read=' + n; // also after the panel closed, so Omkar's ticks catch up
    if (opened && !document.hidden) q += '&open=1'; // starts the clock of a chat that was waiting
    const my = ++reqN;
    try {
      const r = await fetch(q, { cache: 'no-store' });
      if (!r.ok) throw 0;
      const j = await r.json();
      if (my < doneN) return; // a newer answer is already on screen
      doneN = my;
      if (typeof j.now === 'number') off = j.now - Date.now();
      const next = j.chat && j.chat.rid === rid ? j.chat : null;
      if (!next && isLive() && ++misses < 4) throw 0; // the store can miss a read; believe it only when it keeps saying so
      misses = 0;
      const was = chat, prevN = omkarN(), wasLive = !!was && was.live;
      chat = next || (was ? { ...was, live: false, end: Math.min(was.end, now()) } : null); // the site forgets a chat after a week; this device keeps it
      const back = !!was && !!chat && was.start === chat.start && !wasLive && chat.live; // Omkar restarted it
      if (back) { failNote = askNote = ''; pending = pending.filter(x => x.st !== 'x'); if (document.hidden) flag(true); say('Omkar opened the chat again.'); if (!opened) hail('meow! omkar is back'); }
      if (chat && (!was || was.start !== chat.start)) { // a chat just appeared
        pending = []; failNote = askNote = ''; seen.clear(); animNew = false;
        if (!tickT) tick();
        if (isLive()) { if (document.hidden) flag(true); say('Omkar opened a 10-minute chat with you. It starts when you open it, with the chat button at the top of the page.'); hail(omkarN() ? 'meow! omkar wrote to you' : 'meow! omkar says hi'); if (window.__todGiftCheck) window.__todGiftCheck(); }
      } else if (chat && omkarN() > prevN) { if (document.hidden) flag(true); if (!opened) say('New message from Omkar in the chat.'); }
      keep();
      if (wasLive && !(chat && chat.live)) watch(10, 20_000); // it just ended; Omkar may open another
      const known = new Set(chat ? chat.lines.map(l => l.c) : []);
      for (const x of pending) if (x.st === 's' && !known.has(x.c) && ++x.miss > 2) { x.st = 'p'; x.miss = 0; } // said sent but never arrived: send it again
      paint(back || !!(wasLive && chat && !chat.live));
      flush();
    } catch (e) {}
    schedule();
  }
  const watch = (min, gap) => { watchEnd = Math.max(watchEnd, Date.now() + min * 60_000); watchGap = gap; };
  function schedule() {
    clearTimeout(pollT);
    let ms = 0;
    if (isLive()) ms = opened ? 2500 : waiting() ? 30_000 : 10_000;
    else if (Date.now() < watchEnd) ms = watchGap; // watching for Omkar's gift + chat, a second one included
    if (ms && document.hidden) ms = 30_000; // slower in another tab; coming back polls right away
    if (ms) pollT = setTimeout(poll, ms);
  }
  function tick() {
    clearInterval(tickT);
    tickT = setInterval(() => {
      const was = chip.dataset.live === '1', nowLive = isLive();
      chip.dataset.live = nowLive ? '1' : '0';
      paintChip();
      if (opened) { if (was && !nowLive) { paintTail(); paintList(true); poll(); } }
    }, 1000);
  }

  async function submit() {
    const ta = p.querySelector('textarea'); if (!ta || !isLive()) return;
    const t = ta.value.trim();
    if (!t || [...t].length > MAX) return;
    if (mine() >= 20) { failNote = 'Message limit reached.'; paintList(true); return; }
    const x = { c: cid(), t, at: now(), st: 'p' };
    const sd = p.querySelector('.sd'); if (sd && !REDUCED) { sd.classList.remove('go'); void sd.offsetWidth; sd.classList.add('go'); }
    pending.push(x); ta.value = ''; ls.set('chat-draft', ''); count(); grow(); failNote = ''; lastTyping = 0;
    paintList(true);
    flush();
  }
  // One message at a time, oldest first, so fast typing can't swap or lose any.
  async function flush() {
    if (sending) return;
    sending = true;
    for (let x; (x = pending.find(y => y.st === 'p'));) { await deliver(x); paintList(true); }
    sending = false;
  }
  async function deliver(x) {
    for (let tries = 0; tries < 4; tries++) {
      try {
        const r = await post({ rid, t: x.t, c: x.c }), j = await r.json().catch(() => ({}));
        if (r.ok && j.ok) { x.st = 's'; x.n = j.msg.n; x.at = j.msg.at; x.miss = 0; poll(); return; }
        if (j.why === 'slow') { tries--; await wait(2100); if (!isLive()) break; continue; } // the 2 s gap: send it a moment later
        if (j.why === 'full') { failNote = 'Message limit reached.'; x.st = 'x'; return; }
        if (j.why === 'ended' || j.why === 'none' || j.why === 'bad') { x.st = 'x'; poll(); return; }
      } catch (e) {}
      if (tries < 3) await wait(1000 * 2 ** tries); // the site or the connection hiccuped; the client id makes a repeat safe
    }
    x.st = 'f';
  }
  const wait = ms => new Promise(ok => setTimeout(ok, ms));

  // "Chat again": Omkar gets a ping, and the chat opens right here if the answer is yes.
  async function ask() {
    if (asking) return;
    asking = true; askNote = ''; paintTail();
    try {
      const r = await post({ rid, ask: 1 }), j = await r.json().catch(() => ({}));
      if (r.ok && j.ok || j.why === 'asked') { ls.set('chat-asked', now()); say('Asked. The chat opens here when Omkar is free.'); watch(30, 15_000); schedule(); }
      else askNote = j.why === 'none' ? 'Email works best for this one.' : "That didn't go through. Try again.";
    } catch (e) { askNote = "That didn't go through. Try again."; }
    asking = false; paintTail();
  }

  // ---- open / close ----
  const place = () => {
    if (phone()) { p.style.left = p.style.top = ''; return; }
    const r = chip.getBoundingClientRect();
    p.style.top = (r.bottom + 10) + 'px';
    p.style.left = Math.max(12, Math.min(r.right - p.offsetWidth, innerWidth - p.offsetWidth - 12)) + 'px';
  };
  const kb = () => { // phones: keep the sheet above the on-screen keyboard
    const v = window.visualViewport; if (!v) return;
    p.style.setProperty('--kb', Math.max(0, innerHeight - v.height - v.offsetTop) + 'px');
    p.style.setProperty('--vvh', v.height + 'px');
  };
  function open() {
    if (!chat && !gift() && !card()) return;
    clearTimeout(shutT); p.classList.remove('closing');
    opened = true; p.hidden = false; chip.setAttribute('aria-expanded', 'true');
    animNew = false; // lines already there arrive with the panel, not one by one
    p.classList.remove('opening'); void p.offsetWidth; p.classList.add('opening');
    const show = cardNew(); giftRead(); cardRead(); markRead(); paintTail(); paintList(true); paintChip(); place(); kb();
    if (show) { const box = p.querySelector('.ls'); box.scrollTop = Math.max(0, slotEl.offsetTop - box.offsetTop - 64); }
    const ta = p.querySelector('textarea');
    (ta && !coarse ? ta : p.querySelector('.x')).focus({ preventScroll: true });
    poll();
    try { window.__track && window.__track('open', 'chat'); } catch (e) {}
  }
  function close(back = true) {
    if (!opened) return;
    opened = false; chip.setAttribute('aria-expanded', 'false');
    p.classList.remove('opening');
    if (REDUCED) p.hidden = true;
    else { p.classList.add('closing'); shutT = setTimeout(() => { p.hidden = true; p.classList.remove('closing'); }, 170); }
    if (back && !chip.hidden) chip.focus({ preventScroll: true });
    paintChip(); schedule();
  }
  chip.addEventListener('click', () => (opened ? close() : open()));
  p.querySelector('.x').addEventListener('click', () => close());
  p.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && opened && document.activeElement === document.body) close(); });
  p.addEventListener('click', e => {
    if (e.target.closest('[data-flip]')) { close(); if (window.__stellaFlip) window.__stellaFlip('ta-da!'); return; }
    if (e.target.closest('[data-ask]')) { ask(); return; }
    const b = e.target.closest('[data-retry]'); if (!b) return;
    const x = pending.find(y => y.c === b.dataset.retry); if (!x || !isLive()) return;
    x.st = 'p'; failNote = ''; paintList(true); flush();
  });
  addEventListener('resize', () => { if (opened) place(); });
  if (window.visualViewport) visualViewport.addEventListener('resize', () => { if (opened) kb(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { schedule(); return; } flag(false); if (chat || reacted() || Date.now() < watchEnd) poll(); });

  // ---- the thought of the day sheet: one line under the gift ----
  const tgift = document.getElementById('tgift');
  if (tgift) {
    const line = document.createElement('p'); line.className = 'tchat'; line.hidden = true;
    line.innerHTML = '<button type="button">your messages</button>';
    tgift.after(line);
    line.querySelector('button').addEventListener('click', () => { const pop = document.getElementById('todp'); try { pop && pop.hidePopover(); } catch (e) {} setTimeout(open, 60); });
    setInterval(() => { line.hidden = chip.hidden || (tgift.hidden && !card()); const s = waiting() ? 'Omkar opened a chat' : isLive() ? `chat · ${Math.max(1, Math.ceil(left() / 60000))} min left` : 'your messages', b = line.firstChild; if (b.textContent !== s) b.textContent = s; }, 1000);
  }

  window.__chatGift = () => { paint(); }; // a gift arrived or was opened on the thought card

  // ---- when to look ----
  // right after a reaction: watch for 30 minutes (Omkar gets a ping and may answer with a gift + chat)
  window.__chatWatch = () => { watch(30, 15_000); tick(); poll(); };
  // a reader who reacted before: one look on each visit; within a week of it, keep an eye out for half an hour
  const rx = ls.get('tod-react');
  if (reacted()) { if (Date.now() - Date.parse(rx.date) < 7 * 864e5) watch(30, 30_000); tick(); poll(); }
  if (Date.now() - (ls.get('chat-asked') || 0) < 432e5) { watch(30, 30_000); poll(); }
  if (!tickT) tick();
  paint();
  if (card() && card().out) (window.requestIdleCallback || setTimeout)(() => showCard()); // still where they left it
})();
