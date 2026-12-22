// Service worker for the private /me app: shows pushes sent by the site, keeps a small log of the
// pings that arrived (the inbox lists test pings from it) and puts a dot on the installed app's icon.
// The log lives only on this device, in IndexedDB; the inbox page reads the same database.
const DB = 'me-app', STORE = 'pings', KEEP = 50;

function openDb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'at' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
}

async function logPing(d) {
  try {
    const db = await openDb();
    await new Promise((ok, no) => {
      const tx = db.transaction(STORE, 'readwrite'), st = tx.objectStore(STORE);
      st.put({ at: Date.now(), tag: String(d.tag || 'ping').slice(0, 40), title: String(d.title || '').slice(0, 120), body: String(d.body || '').slice(0, 300) });
      const keys = st.getAllKeys();
      keys.onsuccess = () => { const k = keys.result; for (let i = 0; i < k.length - KEEP; i++) st.delete(k[i]); };
      tx.oncomplete = ok; tx.onerror = () => no(tx.error);
    });
    db.close();
  } catch (e) {}
}

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  e.waitUntil(Promise.all([
    self.registration.showNotification(d.title || 'omkar.', {
      body: d.body || '',
      tag: d.tag || 'ping',
      renotify: true,
      icon: '/me/icon-192.png',
      data: { url: d.url || '/me#inbox' },
    }),
    logPing(d),
    // an inbox that is already open refreshes itself
    clients.matchAll({ type: 'window' }).then(all => all.forEach(c => c.postMessage({ type: 'ping' }))),
    // the page sets the exact count when it opens; here a dot is enough
    self.navigator.setAppBadge ? self.navigator.setAppBadge().catch(() => {}) : null,
  ]));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  let url = (e.notification.data && e.notification.data.url) || '/me#inbox';
  // old pings pointed at /me#thoughts; only open pages on this site
  if (!url.startsWith('/') || url.startsWith('//') || url.startsWith('/\\')) url = '/me#inbox';
  url = url.replace('#thoughts', '#inbox');
  e.waitUntil((async () => {
    const all = await clients.matchAll({ type: 'window', includeUncontrolled: true });
    const open = all.find(c => new URL(c.url).pathname === '/me');
    if (open) { await open.focus(); open.postMessage({ type: 'ping-opened', hash: new URL(url, self.location.origin).hash, url }); return; }
    await clients.openWindow(url);
  })());
});
