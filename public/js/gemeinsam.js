/* Gemeinsame Hilfen für alle Seiten */

export async function api(pfad, { methode = 'GET', daten, token, passwort } = {}) {
  const kopf = {};
  if (daten !== undefined) kopf['Content-Type'] = 'application/json';
  if (token) kopf.Authorization = 'Bearer ' + token;
  if (passwort) kopf['X-Passwort'] = encodeURIComponent(passwort);
  let r;
  try {
    r = await fetch('/api/' + pfad, { method: methode, headers: kopf, body: daten !== undefined ? JSON.stringify(daten) : undefined, cache: 'no-store' });
  } catch (e) {
    return { ok: false, grund: 'netz', status: 0 };
  }
  let j = {};
  try { j = await r.json(); } catch (e) { j = { ok: false, grund: 'fehler' }; }
  return { status: r.status, ...j };
}

// Element bauen: el('div', { class: 'x', onclick: … }, 'Text', kind, …)
export function el(tag, attr = {}, ...kinder) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attr || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kind of kinder.flat()) {
    if (kind === null || kind === undefined || kind === false) continue;
    e.append(kind instanceof Node ? kind : document.createTextNode(String(kind)));
  }
  return e;
}

export const leeren = (e) => { while (e.firstChild) e.removeChild(e.firstChild); return e; };

// Zufallszahlen mit Startwert (gleiche Reihenfolge beim Weitermachen)
function prng(seedText) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}
export function gemischt(liste, seed) {
  const r = prng(String(seed));
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const note = (n) => (n === null || n === undefined ? '–' : Number(n).toFixed(1).replace('.', ','));

export function fristText(ms) {
  if (!ms) return '';
  return new Date(ms).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', weekday: 'long', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' Uhr';
}

export function zufallsKennung(laenge) {
  const z = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const b = new Uint8Array(laenge); crypto.getRandomValues(b);
  return Array.from(b, (x) => z[x % z.length]).join('');
}

export function lesen(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } }
export function schreiben(k, v) { try { if (v === null || v === undefined) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privat */ } }

// Übersetzungen (nur geladen, wenn eine Sprache gewählt ist)
const SPRACH_NAMEN = { en: 'English', fr: 'Français', ar: 'العربية', sw: 'Kiswahili', hi: 'हिन्दी', ne: 'नेपाली', vi: 'Tiếng Việt' };
export const sprachName = (c) => SPRACH_NAMEN[c] || c;
const sprachCache = {};
export async function spracheLaden(code) {
  if (!code) return null;
  if (sprachCache[code]) return sprachCache[code];
  try {
    const r = await fetch('/i18n/' + code + '.json', { cache: 'no-cache' });
    if (!r.ok) return null;
    sprachCache[code] = await r.json();
    sprachCache[code].code = code;
    return sprachCache[code];
  } catch (e) { return null; }
}
export const richtung = (code) => (code === 'ar' ? 'rtl' : 'ltr');

// Text mit antippbaren Wörtern (Glossar). Tippen zeigt die Erklärung darunter (und die Übersetzung).
export function mitWoertern(text, glossar, ziel, tr) {
  const formen = [];
  for (const g of glossar) for (const m of g.m) formen.push({ m, g });
  formen.sort((a, b) => b.m.length - a.m.length);
  const frag = document.createDocumentFragment();
  let rest = text;
  const benutzt = new Set();
  while (rest.length) {
    let best = null;
    for (const f of formen) {
      if (benutzt.has(f.g.w)) continue;
      const re = new RegExp('(^|[^\\p{L}])(' + f.m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')(?=[^\\p{L}]|$)', 'u');
      const t = re.exec(rest);
      if (t && (best === null || t.index + t[1].length < best.pos)) best = { pos: t.index + t[1].length, len: t[2].length, g: f.g };
    }
    if (!best) { frag.append(rest); break; }
    frag.append(rest.slice(0, best.pos));
    const g = best.g;
    benutzt.add(g.w);
    frag.append(el('button', { type: 'button', class: 'wort', onclick: (ev) => {
      ev.stopPropagation();
      const alt = ziel.querySelector('.erklaerung[data-w="' + g.w + '"]');
      if (alt) { alt.remove(); return; }
      const u = tr && tr.glossar && tr.glossar[g.w];
      ziel.append(el('div', { class: 'erklaerung', 'data-w': g.w }, el('strong', {}, g.w + ': '), g.e,
        u ? el('div', { dir: richtung(tr.code), class: 'klein' }, u) : null));
    } }, rest.substr(best.pos, best.len)));
    rest = rest.slice(best.pos + best.len);
  }
  return frag;
}

export function hinweisZeigen(text, ms = 2200) {
  document.querySelectorAll('.hinweis').forEach((x) => x.remove());
  const h = el('div', { class: 'hinweis', role: 'status' }, text);
  document.body.append(h);
  setTimeout(() => h.remove(), ms);
}
