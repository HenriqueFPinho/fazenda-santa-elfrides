const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const dist = path.join(__dirname, "../dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");
const origin = "https://example.test/fazenda-santa-elfrides/";

test("manifesto PWA, ícones PNG e registro do service worker", () => {
  const html = read("index.html");
  const manifest = JSON.parse(read("manifest.webmanifest"));
  assert.equal(manifest.start_url, "./");
  assert.equal(manifest.scope, "./");
  assert.equal(manifest.display, "standalone");
  assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
  assert.match(html, /id="offline-status"/);
  assert.match(html, /src="js\/offline\.js\?v=\d+"/);

  for (const size of [192, 512]) {
    const icon = fs.readFileSync(path.join(dist, "icons", `icon-${size}.png`));
    assert.equal(icon.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    assert.equal(icon.readUInt32BE(16), size);
    assert.equal(icon.readUInt32BE(20), size);
    assert.ok(manifest.icons.some(entry => entry.src === `icons/icon-${size}.png` && entry.type === "image/png"));
  }
});

test("precaching completo, abertura offline, atualização online e isolamento de outros sites", async () => {
  const callbacks = {};
  const stores = new Map([
    ["outro-aplicativo", new Map()],
    ["fazenda-santa-elfrides-offline-antigo", new Map()],
  ]);
  const installedFiles = [];
  let online = true;
  let status = 200;
  let claimed = false;
  let skipped = false;

  const key = (request) => typeof request === "string" ? request : request.url;
  const response = (body) => ({body, ok:true, type:"basic", clone(){return response(body);}});
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return {
        async addAll(files) {
          for (const request of files) {
            assert.equal(request.cache, "reload");
            const url = request.url;
            assert.ok(url.startsWith(origin), `Arquivo fora do escopo: ${url}`);
            const relative = url.slice(origin.length);
            const filename = relative.split("?")[0] || "index.html";
            assert.ok(fs.existsSync(path.join(dist, filename)), `Faltou ${filename}`);
            store.set(url, response("cache:" + relative));
            installedFiles.push(relative);
          }
        },
        async put(request, result) {store.set(key(request), result);},
        async match(request, options) {
          const url = key(request);
          if (!options?.ignoreSearch) return store.get(url);
          return [...store].find(([stored]) => stored.split("?")[0] === url.split("?")[0])?.[1];
        },
      };
    },
    async keys() {return [...stores.keys()];},
    async delete(name) {return stores.delete(name);},
  };
  const context = vm.createContext({
    URL, Request, caches, console,
    Response:{error(){return response("erro-offline");}},
    async fetch(request, options) {
      if (request.mode === "navigate") assert.equal(options?.cache, "no-cache");
      if (!online) throw new Error("sem internet");
      return {...response("online:" + new URL(key(request)).pathname),status,ok:status === 200};
    },
    self: {
      registration: {scope: origin},
      addEventListener(name, callback) {callbacks[name] = callback;},
      async skipWaiting() {skipped = true;},
      clients: {async claim() {claimed = true;}},
    },
  });
  new vm.Script(read("sw.js"), {filename:"sw.js"}).runInContext(context);

  let pending;
  callbacks.install({waitUntil(promise){pending = promise;}});
  await pending;
  assert.equal(skipped, true);
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)].map(match => match[1]);
  const stylesheet = html.match(/rel="stylesheet" href="([^"]+)"/)[1];
  const app = scripts.find(file => file.startsWith("js/app.js"));
  const consultation = scripts.find(file => file.startsWith("js/consult.js"));
  assert.match(stylesheet, /\?v=\d+$/);
  assert.match(consultation, /\?v=\d+$/);
  for (const file of ["", "index.html", stylesheet, "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", ...scripts]) {
    assert.ok(installedFiles.includes(file), `O cache não inclui: ${file}`);
  }

  callbacks.activate({waitUntil(promise){pending = promise;}});
  await pending;
  assert.equal(claimed, true);
  assert.ok(stores.has("outro-aplicativo"));
  assert.ok(!stores.has("fazenda-santa-elfrides-offline-antigo"));

  async function request(url, mode = "same-origin", method = "GET") {
    let result = null;
    callbacks.fetch({request:{url,mode,method},respondWith(promise){result = promise;}});
    return result && await result;
  }
  online = false;
  const homepage = await request(origin, "navigate");
  assert.equal(homepage.body, "cache:");
  const script = await request(origin + app);
  assert.equal(script.body, "cache:" + app);
  assert.equal((await request(origin + stylesheet)).body, "cache:" + stylesheet);
  assert.equal((await request(origin + consultation)).body, "cache:" + consultation);
  assert.equal((await request(origin + "?refresh=1", "navigate")).body, "cache:");

  // Nova versão online deve substituir a antiga, sem exigir que se apaguem os dados do navegador.
  online = true;
  const updatedHomepage = await request(origin, "navigate");
  assert.equal(updatedHomepage.body, "online:/fazenda-santa-elfrides/");
  const updated = await request(origin + app);
  assert.equal(updated.body, "online:/fazenda-santa-elfrides/js/app.js");
  online = false;
  const fallback = await request(origin + app);
  assert.equal(fallback.body, updated.body);

  online = true;
  status = 503;
  assert.equal((await request(origin, "navigate")).body, updatedHomepage.body);
  assert.equal((await request(origin + app)).body, updated.body);
  status = 408;
  assert.equal((await request(origin + app)).body, updated.body);
  status = 404;
  assert.equal((await request(origin + app)).status, 404);
  assert.equal(await request("https://outro-site.test/arquivo.js"), null);
  assert.equal(await request(origin + "envio", "same-origin", "POST"), null);
  assert.equal(await request(origin + "backup.json"), null);
});
