/* ============================================================
   Service worker: faz o app abrir e funcionar sem internet.

   IMPORTANTE: sempre que publicar uma mudança no app, aumente o
   número da VERSAO abaixo. É assim que o celular percebe que há
   novidade e baixa os arquivos novos.
   ============================================================ */

const VERSAO = "v22";
const CACHE_APP = "app-" + VERSAO;

// tudo o que o app precisa para abrir sem internet (os áudios ficam de fora:
// o próprio app guarda só os de hoje e dos próximos dias, em outro cache)
const ARQUIVOS = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "config.js",
  "conta.js",
  "manifest.webmanifest",
  "data/planos/padrao-365.json",
  "data/planos/padrao-182.json",
  "data/planos/padrao-91.json",
  "data/planos/canonico-365.json",
  "data/planos/canonico-182.json",
  "data/planos/canonico-91.json",
  "data/planos/cronologico-365.json",
  "data/planos/cronologico-182.json",
  "data/planos/cronologico-91.json",
  "data/planos/at-90.json",
  "data/planos/at-180.json",
  "data/planos/at-365.json",
  "data/planos/nt-90.json",
  "data/planos/nt-180.json",
  "data/planos/nt-365.json",
  "fonts/lora.woff2",
  "fonts/nunito-sans.woff2",
  "icons/logo.svg",
  "icons/favicon-32.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_APP)
      .then((cache) => cache.addAll(ARQUIVOS.map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((nomes) => Promise.all(
        nomes.filter((n) => n.startsWith("app-") && n !== CACHE_APP).map((n) => caches.delete(n))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // só cuida dos arquivos do próprio app; áudios, termos e links externos passam direto
  if (req.method !== "GET" || url.origin !== location.origin || url.pathname.includes("/audio/")
    || url.pathname.includes("/legal/")) return;

  // mostra na hora o que está guardado e, por trás, busca a versão nova para a próxima vez
  event.respondWith(
    caches.open(CACHE_APP).then(async (cache) => {
      const chave = req.mode === "navigate" ? "index.html" : req;
      const guardado = await cache.match(chave, { ignoreSearch: true });
      const daRede = fetch(req)
        .then((res) => {
          if (res.ok && res.type === "basic") cache.put(chave, res.clone());
          return res;
        })
        .catch(() => null);
      if (guardado) {
        event.waitUntil(daRede);
        return guardado;
      }
      return (await daRede) || new Response("Sem internet", { status: 503 });
    })
  );
});
