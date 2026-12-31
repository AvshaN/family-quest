/* Keeps the app and its question banks on the phone, so it opens at once and works on a bus with no signal.
 * The Sheet (script.google.com) is never cached: answers wait in the app's outbox until there is a connection.
 * Bump VERSION when the app's files change, so phones take the new copy. */
const VERSION = "fq-70";
const ART = "fq-art", NOTES = "fq-notes", SHARED = "fq-shared";
const KEEP = ["fq-banks", ART, NOTES, SHARED];   // the page's own copies of the question banks (app.js, BANK_KEPT), the art and this file's own notes outlive a version
/* Pictures drawn again under their old names. The art is kept for good by its name, so a picture drawn again would
 * never reach a phone that holds the old one. Each line here names such pictures: a phone lets go of its kept copies
 * of them once (a note in NOTES says it has), and the new ones are fetched as they are asked for. A line is added
 * for each time and never changed; a picture that is new, or under a new name, needs none.
 * eyes-1 (2026-11-30): the creatures' shut and happy eyes, which stood out too far ("too bulged", the girls). */
const REDRAWN = [["eyes-1", /\/art\/pet\/[a-z]+\/(blink|smile|hop|wash|asleep|flip|abed)\.webp$/]];
async function letGo() {
  const art = await caches.open(ART), notes = await caches.open(NOTES);
  for (const [tag, which] of REDRAWN) {
    const note = new Request(new URL("redrawn/" + tag, self.registration.scope).href);
    if (await notes.match(note)) continue;
    for (const req of await art.keys()) if (which.test(new URL(req.url).pathname)) await art.delete(req);
    await notes.put(note, new Response("let go"));
  }
}
const SHELL = ["./", "index.html", "app.css", "app.js", "config.js", "manifest.webmanifest", "icons/icon-192.png", "icons/apple-touch-icon.png"];
const PATIENCE = 2500;

self.addEventListener("install", e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && !KEEP.includes(k)).map(k => caches.delete(k)))).then(letGo).catch(() => {}).then(() => self.clients.claim()));
});
/* A picture handed over by another app's share button (manifest.webmanifest, share_target: an Android only): kept aside
 * for the page, which is opened with ?shared and asks whose it is (app.js, sharedIn). Nothing is sent from here. */
async function takeShared(req) {
  try {
    const form = await req.formData(), c = await caches.open(SHARED);
    let i = 0;
    for (const f of form.getAll("photo")) if (f && f.size) await c.put(new Request(new URL(`shared/${Date.now()}-${i++}`, self.registration.scope).href), new Response(f, { headers: { "Content-Type": f.type || "image/jpeg", "x-at": String(Date.now()) } }));
  } catch (err) { /* the app opens all the same */ }
  return Response.redirect(new URL("./?shared=1", self.registration.scope).href, 303);
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/share")) { e.respondWith(takeShared(e.request)); return; }
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  /* The art (art/: the coin, the wreath, each girl's piece) never changes under a name: a changed picture gets a new
   * one. So the phone's copy is served without asking, and kept over every version: 1.8 MB is not fetched again
   * each time the app is updated. A picture not yet kept is asked of the site itself ("no-cache": the browser's own
   * copy may be up to ten minutes old, and for a picture drawn again that would be the old one, kept for good). */
  /* The sounds (audio/, a third of a megabyte): the phone's copy is served without asking, but it is kept with the
   * version and not for good, so a sound that is cut again arrives with the next version under the same name. (They
   * are changed often: Avsha listens and says what does not fit.) */
  if (url.pathname.includes("/audio/")) {
    e.respondWith(caches.open(VERSION).then(c => c.match(e.request, { ignoreSearch: true }).then(kept => kept || fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  if (url.pathname.includes("/art/")) {
    e.respondWith(caches.open(ART).then(c => c.match(e.request, { ignoreSearch: true }).then(kept => kept || fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
      if (r.ok) c.put(e.request, r.clone());
      return r;
    }))));
    return;
  }
  /* Network first, so a new question bank or app version arrives as soon as there is signal; the cache when there is none.
   * "no-cache" asks the server every time (a quick "not modified" when nothing changed): GitHub Pages lets a browser
   * keep a file 10 minutes, so an update could take that long to reach a phone.
   * On a weak signal a request neither answers nor fails for a long while, and the app sat on its opening screen
   * meanwhile (2026-11-26): after PATIENCE the copy the phone holds is served, and the answer, when it comes, is kept
   * for the next opening. */
  const net = fetch(e.request.url, { cache: "no-cache", credentials: "same-origin" }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
    return r;
  });
  e.waitUntil(net.catch(() => {}));
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(kept => {
    if (!kept) return net;
    return Promise.race([net.catch(() => kept), new Promise(done => setTimeout(() => done(kept), PATIENCE))]);
  }));
});
