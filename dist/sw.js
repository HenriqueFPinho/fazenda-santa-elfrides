// Arquivos essenciais da Fazenda Santa Elfrides para acesso sem internet.
const CACHE_PREFIX = "fazenda-santa-elfrides-offline-";
const CACHE_VERSION = "21";
const CACHE_NAME = CACHE_PREFIX + "v" + CACHE_VERSION;
const APP_SHELL = [
  "./",
  "./index.html",
  `./style.css?v=${CACHE_VERSION}`,
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  `./js/config.js?v=${CACHE_VERSION}`,
  `./js/utils.js?v=${CACHE_VERSION}`,
  `./js/rules.js?v=${CACHE_VERSION}`,
  `./js/ui.js?v=${CACHE_VERSION}`,
  `./js/records.js?v=${CACHE_VERSION}`,
  `./js/consult.js?v=${CACHE_VERSION}`,
  `./js/exits.js?v=${CACHE_VERSION}`,
  `./js/campo-excel.js?v=${CACHE_VERSION}`,
  `./js/campo.js?v=${CACHE_VERSION}`,
  `./js/auth.js?v=${CACHE_VERSION}`,
  `./js/returns.js?v=${CACHE_VERSION}`,
  `./js/files.js?v=${CACHE_VERSION}`,
  `./js/lots.js?v=${CACHE_VERSION}`,
  `./js/test-data.js?v=${CACHE_VERSION}`,
  `./js/merge.js?v=${CACHE_VERSION}`,
  `./js/app.js?v=${CACHE_VERSION}`,
  `./js/offline.js?v=${CACHE_VERSION}`,
];

const scope = new URL(self.registration.scope);
const shellPaths = new Set(APP_SHELL.map((file) => new URL(file, scope).pathname));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    // Instalação só é concluída quando TODOS os arquivos necessários estiverem salvos.
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL.map(file => new Request(new URL(file, scope), {cache: "reload"})));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== scope.origin) return;

  const inScope = url.pathname.startsWith(scope.pathname);
  const isNavigation = request.mode === "navigate" && inScope;
  if (!isNavigation && !shellPaths.has(url.pathname)) return;

  event.respondWith((async () => {
    // Enquanto houver conexão, busque a versão atual e mantenha o cache atualizado.
    let response;
    try {
      response = await fetch(request, isNavigation ? {cache: "no-cache"} : undefined);
      if (response.ok && response.type !== "opaque") {
        try {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(request, response.clone());
        } catch (error) {
          // Erro de gravação em cache não deve impedir o uso online.
          console.warn("Não foi possível atualizar o cache offline.", error);
        }
      }
      if (response.status !== 408 && !(response.status >= 500)) return response;
    } catch {
      // Falha de rede. Tente a versão instalada também em indisponibilidades temporárias.
    }
    try {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request) || await cache.match(request, { ignoreSearch: true });
      if (cached) return cached;
      if (isNavigation) {
        const home = await cache.match(new URL("./index.html", scope).href);
        if (home) return home;
      }
    } catch (error) {
      console.warn("Não foi possível consultar o cache offline.", error);
    }
    return response || Response.error();
  })());
});
