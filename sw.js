// Offline asset installation and scope-isolated cache lifecycle for development and production.
const CACHE = "crosscurrent-v1";
const VERSIONED = false;
// Include registration scope so separate installations on the same origin cannot delete each other.
const PREFIX = `crosscurrent:${encodeURIComponent(self.registration.scope)}:`;
const CACHE_NAME = PREFIX + CACHE;
// Development caches individual modules; the build replaces this list with bundled asset paths.
const FILES = [
  "./",
  "./index.html",
  "./arena.html",
  "./style.css",
  "./hud.css",
  "./src/main.js",
  "./src/network.js",
  "./src/network-interpolation.js",
  "./src/network-prediction.js",
  "./src/math.js",
  "./src/world.js",
  "./src/conquest.js",
  "./src/bangla.js",
  "./src/maps/bangla-signs.js",
  "./src/maps/build.js",
  "./src/maps/dhaka.js",
  "./src/maps/dhaka-buildings.js",
  "./src/maps/dhaka-kit.js",
  "./src/maps/dhaka-skyline.js",
  "./src/maps/dhaka-street.js",
  "./src/maps/freedm-dm01.js",
  "./src/maps/lalbagh.js",
  "./src/maps/sadarghat.js",
  "./src/maps/tdm-maps.js",
  "./src/renderer.js",
  "./src/frame-timings.js",
  "./src/viewmodel.js",
  "./src/combat-fx.js",
  "./src/weapon-models.js",
  "./src/viewmodel-hands.js",
  "./src/reload-animation.js",
  "./src/customization.js",
  "./src/characters.js",
  "./src/character-gait.js",
  "./src/character-hold.js",
  "./src/model-style.js",
  "./src/input.js",
  "./src/weapons.js",
  "./src/loadouts.js",
  "./src/match.js",
  "./src/match-intro.js",
  "./src/player.js",
  "./src/movement.js",
  "./src/bots.js",
  "./src/settings.js",
  "./src/shapes.js",
  "./src/game.js",
  "./src/hud.js",
  "./src/minimap.js",
  "./src/a2b-guns.js",
  "./src/proc-guns.js",
  "./src/a2b-models.js",
  "./src/audio.js",
  "./src/bindings.js",
  "./src/lobby-scene.js",
  "./src/operator-render.js",
  "./src/operator-select.js",
  "./src/operators.js",
  "./src/outpost-map.js",
  "./src/settings-panel.js",
];
// Install atomically only after every required asset is cached; do not force takeover of active tabs.
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(FILES))),
);
// Remove obsolete versions belonging to this scope, then control eligible clients.
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(PREFIX) && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
// Leave non-GET and cross-origin traffic to the browser.
self.addEventListener("fetch", (e) => {
  if (
    new URL(e.request.url).pathname.startsWith("/api/") ||
    e.request.method !== "GET" ||
    new URL(e.request.url).origin !== location.origin
  )
    return;
  // Pin production requests to the active installed version, with network fallback for uncached resources.
  if (VERSIONED) {
    e.respondWith(
      caches
        .open(CACHE_NAME)
        .then(
          async (cache) =>
            (await cache.match(e.request, { ignoreSearch: true })) ||
            fetch(e.request),
        ),
    );
    return;
  }
  // Development favors fresh source and consults its own cache only when the network fails.
  e.respondWith(
    fetch(e.request).catch(() =>
      caches
        .open(CACHE_NAME)
        .then((cache) => cache.match(e.request, { ignoreSearch: true }))
        .then((r) => r || Response.error()),
    ),
  );
});
