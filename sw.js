const CACHE_VERSION = "agrexandria-v4";
const SHELL_CACHE = `${CACHE_VERSION}-shell`;
const DATA_CACHE = `${CACHE_VERSION}-data`;

const APP_SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./manifest.webmanifest",
  "./assets/icon.svg",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== DATA_CACHE)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Network-first para ./data/hoy.json, ./data/indice.json y ./data/archivo/*.json
  // Así siempre muestra el lote e índice más recientes cuando hay conexión.
  if (
    url.pathname.endsWith("/data/hoy.json") ||
    url.pathname.endsWith("/data/indice.json") ||
    url.pathname.includes("/data/archivo/") ||
    url.pathname.includes("/data/")
  ) {
    event.respondWith(
      fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(DATA_CACHE).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() =>
          caches.match(request).then(
            (cached) =>
              cached ||
              new Response(
                JSON.stringify({ error: "Sin conexión y sin datos guardados en caché." }),
                {
                  status: 503,
                  headers: { "Content-Type": "application/json; charset=utf-8" },
                }
              )
          )
        )
    );
    return;
  }

  // Cache-first con actualización en segundo plano para el shell de la app.
  event.respondWith(
    caches.match(request, { ignoreSearch: request.mode === "navigate" }).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.ok) {
            const copy = networkResponse.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    })
  );
});

self.addEventListener("push", (event) => {
  const defaultPayload = {
    title: "Agrexandria · Nuevos papers de hoy",
    body: "Ya está listo el nuevo lote diario de agronomía para leer en menos de 2 minutos.",
    url: "./",
  };

  let payload = { ...defaultPayload };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === "object") {
        payload = {
          title:
            typeof parsed.title === "string" && parsed.title.trim()
              ? parsed.title.trim()
              : defaultPayload.title,
          body:
            typeof parsed.body === "string" && parsed.body.trim()
              ? parsed.body.trim()
              : defaultPayload.body,
          url:
            typeof parsed.url === "string" && parsed.url.trim()
              ? parsed.url.trim()
              : defaultPayload.url,
        };
      }
    } catch {
      try {
        const text = event.data.text();
        if (text && text.trim()) {
          payload.body = text.trim();
        }
      } catch {
        // Mantiene el payload por defecto si el cuerpo no se puede leer
      }
    }
  }

  const options = {
    body: payload.body,
    icon: "./assets/icon-192.png",
    badge: "./assets/icon-192.png",
    data: {
      url: payload.url || "./",
    },
  };

  event.waitUntil(self.registration.showNotification(payload.title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  const rawUrl = event.notification?.data?.url || "./";
  let targetUrl = self.registration.scope;
  try {
    targetUrl = new URL(rawUrl, self.registration.scope).href;
  } catch {
    targetUrl = self.registration.scope;
  }

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((windowClients) => {
        const targetOrigin = new URL(targetUrl).origin;
        const scopePrefix = self.registration.scope;

        const existingClient =
          windowClients.find((client) => client.url && client.url.startsWith(scopePrefix)) ||
          windowClients.find((client) => {
            try {
              return new URL(client.url).origin === targetOrigin;
            } catch {
              return false;
            }
          });

        if (existingClient && "focus" in existingClient) {
          return existingClient.focus();
        }

        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }

        return undefined;
      })
  );
});
