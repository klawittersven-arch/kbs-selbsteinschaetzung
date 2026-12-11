/* Nachbau der Cloudflare-Umgebung in Node – für Tests ohne wrangler (z. B. ohne Internet für npm install).
 * Die Durable Objects laufen als normale Objekte mit einem Speicher im Arbeitsspeicher; Aufrufe gehen wie bei
 * Cloudflare (RPC) über eine Kopie der Daten (structuredClone). Ein kleiner HTTP-Server macht es wie Cloudflare:
 * Gibt es eine Datei in public/, wird sie ausgeliefert – sonst läuft der Worker (worker/src/index.js).
 * Nutzung:  const w = await workerNachbauen();  …  w.url, w.env, w.objekt('BEREICH', name), w.beenden()  */
import { register } from 'node:module';
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

register('data:text/javascript,' + encodeURIComponent(`
export async function resolve(spez, kontext, weiter) {
  if (spez === 'cloudflare:workers') {
    return { shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent('export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }') };
  }
  return weiter(spez, kontext);
}
export async function load(url, kontext, weiter) {
  if (url.includes('/worker/src/') && url.endsWith('.js')) return weiter(url, { ...kontext, format: 'module' });
  return weiter(url, kontext);
}`));

export class Speicher {
  constructor() { this.m = new Map(); this.alarmZeit = null; }
  async get(k) {
    if (Array.isArray(k)) return new Map(k.filter((x) => this.m.has(x)).map((x) => [x, structuredClone(this.m.get(x))]));
    return this.m.has(k) ? structuredClone(this.m.get(k)) : undefined;
  }
  async put(k, v) {
    if (k && typeof k === 'object') { for (const [a, b] of Object.entries(k)) this.m.set(a, structuredClone(b)); return; }
    this.m.set(k, structuredClone(v));
  }
  async delete(k) {
    if (Array.isArray(k)) { if (k.length > 128) throw new Error('delete: höchstens 128 Schlüssel'); let n = 0; for (const x of k) if (this.m.delete(x)) n++; return n; }
    return this.m.delete(k);
  }
  async deleteAll() { this.m.clear(); }
  async list({ prefix = '', limit } = {}) {
    let e = [...this.m].filter(([k]) => k.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    if (limit) e = e.slice(0, limit);
    return new Map(e.map(([k, v]) => [k, structuredClone(v)]));
  }
  async setAlarm(t) { this.alarmZeit = Number(t); }
  async getAlarm() { return this.alarmZeit; }
  async deleteAlarm() { this.alarmZeit = null; }
}

function namensraum(Klasse, env) {
  const objekte = new Map();
  return {
    objekte,
    idFromName: (name) => name,
    roh(id) {
      if (!objekte.has(id)) objekte.set(id, new Klasse({ storage: new Speicher() }, env));
      return objekte.get(id);
    },
    get(id) {
      const o = this.roh(id);
      return new Proxy({}, { get: (_, name) => async (...args) => structuredClone(await o[name](...args.map((a) => structuredClone(a)))) });
    }
  };
}

const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.webp': 'image/webp', '.pdf': 'application/pdf' };

// Wie Cloudflare „assets“: Datei → ausliefern; Ordner ohne „/“ → umleiten; sonst null
async function datei(pfad) {
  let p = decodeURIComponent(pfad.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const voll = path.join(WURZEL, 'public', path.normalize(p));
  if (!voll.startsWith(path.join(WURZEL, 'public'))) return null;
  try {
    const st = await fs.stat(voll);
    if (st.isDirectory()) {
      try { await fs.stat(path.join(voll, 'index.html')); return { umleiten: p + '/' }; } catch (e) { return null; }
    }
    return { inhalt: await fs.readFile(voll), typ: TYPEN[path.extname(voll)] || 'application/octet-stream' };
  } catch (e) { return null; }
}

async function assetAntwort(url) {
  const d = await datei(new URL(url).pathname);
  if (!d) return new Response('Nicht gefunden', { status: 404 });
  if (d.umleiten) return new Response(null, { status: 307, headers: { Location: d.umleiten } });
  return new Response(d.inhalt, { status: 200, headers: { 'Content-Type': d.typ } });
}

export async function workerNachbauen(variablen = {}) {
  const mod = await import(pathToFileURL(path.join(WURZEL, 'worker/src/index.js')).href);
  const env = { SCHULPASSWORT: 'KBS', ...variablen };
  env.VERZEICHNIS = namensraum(mod.Verzeichnis, env);
  env.BEREICH = namensraum(mod.Bereich, env);
  env.ASSETS = { fetch: (req) => assetAntwort(typeof req === 'string' ? req : req.url) };
  const server = http.createServer(async (req, res) => {
    const teile = [];
    for await (const t of req) teile.push(t);
    const koerper = Buffer.concat(teile);
    try {
      if (!req.url.startsWith('/api/')) {
        const d = await datei(req.url);
        if (d && d.umleiten) { res.writeHead(307, { Location: d.umleiten }); res.end(); return; }
        if (d) { res.writeHead(200, { 'Content-Type': d.typ }); res.end(d.inhalt); return; }
      }
      const anfrage = new Request('http://127.0.0.1' + req.url, {
        method: req.method, headers: { ...req.headers, 'cf-connecting-ip': req.headers['x-test-ip'] || '127.0.0.1' },
        body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : koerper
      });
      const r = await mod.default.fetch(anfrage, env);
      res.writeHead(r.status, Object.fromEntries(r.headers));
      res.end(Buffer.from(await r.arrayBuffer()));
    } catch (e) {
      res.writeHead(500); res.end(String(e && e.stack));
    }
  });
  await new Promise((ok) => server.listen(variablen.PORT || 0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${server.address().port}`;
  return { url, env, mod, objekt: (ns, name) => env[ns].roh(name), beenden: () => server.close() };
}

// Direkt starten:  node tests/nachbau.mjs  → Server auf Port 8787 (Schulpasswort: KBS)
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const w = await workerNachbauen({ PORT: 8787 });
  console.log('Läuft auf', w.url, '(Schulpasswort: KBS)');
}
