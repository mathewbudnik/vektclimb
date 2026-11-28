// VEKT service worker: shows pushes and opens them. No fetch handler and no caching, on purpose.

/** The push body, or {} when it is missing or not JSON (the notification then reads "VEKT" and opens /). */
function readPayload(data) {
  try {
    return (data && data.json()) || {};
  } catch {
    return {};
  }
}

/** Tap targets are same-origin paths; anything else opens the home page. */
function sameOriginUrl(url) {
  try {
    const u = new URL(url ?? '/', self.location.origin);
    return u.origin === self.location.origin ? u.href : new URL('/', self.location.origin).href;
  } catch {
    return new URL('/', self.location.origin).href;
  }
}

// Take control of open tabs at once, so the first tap after turning push on can navigate the tab already open.
self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('push', (event) => {
  const data = readPayload(event.data);
  event.waitUntil(
    self.registration.showNotification(data.title ?? 'VEKT', {
      body: data.body,
      tag: data.tag,
      data: { url: data.url ?? '/' },
      icon: '/icon-192.png',
      badge: '/icon-192.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = sameOriginUrl(event.notification.data?.url);
  event.waitUntil(
    // Only a window this worker controls can be navigated; an uncontrolled one (first visit) gets a new window instead.
    self.clients.matchAll({ type: 'window' }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin);
      if (!open) return self.clients.openWindow(url);
      return open
        .focus()
        .then((w) => (w ?? open).navigate(url))
        .catch(() => self.clients.openWindow(url));
    }),
  );
});
