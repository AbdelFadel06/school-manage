/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import {
  cleanupOutdatedCaches,
  createHandlerBoundToURL,
  precacheAndRoute,
} from 'workbox-precaching';
import { NavigationRoute, registerRoute } from 'workbox-routing';

declare const self: ServiceWorkerGlobalScope;

// Mise en cache de l'application (JS, CSS, police Inter, icônes) pour fonctionner hors ligne.
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();

// Toutes les pages de l'application servent index.html, sauf les appels à l'API.
registerRoute(
  new NavigationRoute(createHandlerBoundToURL('/index.html'), { denylist: [/^\/api\//] }),
);

void self.skipWaiting();
clientsClaim();
