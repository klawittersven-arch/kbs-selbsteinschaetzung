/* Kleine Hilfen für Server und Tests (ohne Cloudflare-Abhängigkeiten) */
import { NOTEN_FRAGEN, KONTROLL_FRAGEN } from './katalog.js';

export const TOKEN_ZEICHEN = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
export const TOKEN_MUSTER = /^[A-Za-z0-9]{32}$/;
export const ID_MUSTER = /^[a-z0-9]{4,16}$/;
export const GERAET_MUSTER = /^[A-Za-z0-9]{24}$/;
export const SLUG_MUSTER = /^[a-z][a-z0-9-]{1,29}$/;
export const KLASSE_MUSTER = /^[A-Za-zÄÖÜäöüß0-9][A-Za-zÄÖÜäöüß0-9/._ -]{0,19}$/;
export const NAME_MUSTER = /^\p{L}[\p{L}\p{M} .'’-]{0,49}$/u;
export const PIN_MUSTER = /^\d{4}$/;

// Adressen, die keine Lehrkraft bekommen darf (Seiten und Ordner der Anwendung)
export const SLUG_RESERVIERT = new Set(['api', 'test', 'lehrkraft', 'verwaltung', 'css', 'js', 'img', 'i18n', 'anleitung',
  'favicon', 'robots', 'index', 'sus', 'rueckmeldung', 'feedback', 'admin', 'hilfe', 'start', 'beispiel', 'muster', 'demo']);

export function zufall(laenge, zeichen = 'abcdefghijklmnopqrstuvwxyz0123456789') {
  const zahlen = new Uint8Array(laenge);
  crypto.getRandomValues(zahlen);
  let aus = '';
  for (let i = 0; i < laenge; i++) aus += zeichen[zahlen[i] % zeichen.length];
  return aus;
}

export function mischen(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const z = new Uint32Array(1); crypto.getRandomValues(z);
    const j = z[0] % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Reihenfolge eines Bogens: Notenfragen gemischt, Kontrollfragen zufällig in der zweiten Hälfte
export function reihenfolgeNeu() {
  const r = mischen(NOTEN_FRAGEN.map((f) => f.id));
  for (const k of KONTROLL_FRAGEN) {
    const min = Math.ceil(r.length / 2);
    const z = new Uint32Array(1); crypto.getRandomValues(z);
    r.splice(min + (z[0] % (r.length - min + 1)), 0, k.id);
  }
  return r;
}

export function noteLesen(w) {
  const n = typeof w === 'string' ? Number(w.replace(',', '.')) : Number(w);
  if (!Number.isFinite(n) || n < 1 || n > 6) return null;
  const r = Math.round(n * 10) / 10;
  return Math.abs(r - n) < 1e-9 ? r : null;
}

export const text = (w, max) => String(w == null ? '' : w).replace(/\r/g, '').trim().slice(0, max);

// Namen: Leerzeichen vereinheitlichen; zum Vergleichen klein, ohne Punkte
export const nameSauber = (n) => String(n || '').replace(/\s+/g, ' ').trim();
export const nameNorm = (n) => nameSauber(n).toLocaleLowerCase('de').replace(/\./g, '').replace(/\s+/g, ' ').trim();

/* Regel für die Namen (wie bei den Handy-Übungen): Der Vorname allein reicht. Nur wenn derselbe Vorname in der Klasse
 * schon vorkommt, muss der Anfangsbuchstabe des Nachnamens dazu. Ein genau gleicher Name ist immer vergeben.
 * → null (in Ordnung) | 'vergeben' | 'initial-noetig' */
export function namePruefen(neu, vorhandene) {
  const n = nameNorm(neu);
  const teile = n.split(' ');
  if (vorhandene.some((v) => nameNorm(v) === n)) return 'vergeben';
  if (teile.length === 1 && vorhandene.some((v) => nameNorm(v).split(' ')[0] === teile[0])) return 'initial-noetig';
  return null;
}

// Adresse aus dem Namen: letztes Wort, klein, ohne Umlaute und Sonderzeichen („Haffner“ → „haffner“)
export function slugAus(name) {
  const w = nameSauber(name).split(' ').pop() || '';
  let s = w.toLocaleLowerCase('de').replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9-]/g, '');
  if (!/^[a-z]/.test(s)) s = 'lk' + s;
  return s.slice(0, 30);
}

// „bei Frau Haffner“ / „bei Herrn Haffner“ / „bei Kim Haffner“
export function anzeige(anrede, name) {
  const n = nameSauber(name);
  if (anrede === 'Frau') return { lehrkraft: 'Frau ' + n, lehrkraftDativ: 'Frau ' + n };
  if (anrede === 'Herr') return { lehrkraft: 'Herr ' + n, lehrkraftDativ: 'Herrn ' + n };
  return { lehrkraft: n, lehrkraftDativ: n };
}

export async function sha256(t) { return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(t)))); }
export async function sha256Hex(t) { return Array.from(await sha256(t), (b) => b.toString(16).padStart(2, '0')).join(''); }
export async function gleichSicher(a, b) {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let u = 0;
  for (let i = 0; i < x.length; i++) u |= x[i] ^ y[i];
  return u === 0;
}

// HMAC mit einem geheimen Schlüssel, der im jeweiligen Speicher liegt und ihn nie verlässt
export async function hmacSchluessel(speicher) {
  let roh = await speicher.get('geheim');
  if (!roh) { roh = zufall(64, '0123456789abcdef'); await speicher.put('geheim', roh); }
  const bytes = new Uint8Array(roh.match(/../g).map((h) => parseInt(h, 16)));
  return crypto.subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}
export async function hmacHex(schluessel, t, laenge = 32) {
  const sig = await crypto.subtle.sign('HMAC', schluessel, new TextEncoder().encode(t));
  return Array.from(new Uint8Array(sig).slice(0, laenge), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Zähler für Fehlversuche
export const zaehlerVoll = (z, max, fenster, jetzt) => !!z && z.anzahl >= max && jetzt - z.start < fenster;
export const zaehlerPlus = (z, fenster, jetzt) => (!z || jetzt - z.start >= fenster ? { start: jetzt, anzahl: 1 } : { start: z.start, anzahl: z.anzahl + 1 });
export const restMinuten = (z, fenster, jetzt) => Math.max(1, Math.ceil((z.start + fenster - jetzt) / 60000));

// Bezeichnung der Runde aus dem Datum: Aug.–Jan. = 1. Halbjahr, Feb.–Juli = 2. Halbjahr
export function rundeStandard(ms = Date.now()) {
  const d = new Date(ms);
  const m = d.getUTCMonth() + 1, j = d.getUTCFullYear();
  if (m >= 8) return `1. Halbjahr ${j}/${String(j + 1).slice(2)}`;
  if (m === 1) return `1. Halbjahr ${j - 1}/${String(j).slice(2)}`;
  return `2. Halbjahr ${j - 1}/${String(j).slice(2)}`;
}

// Löschfrist: SuS-Daten werden gelöscht, wenn ein Bereich so lange nicht genutzt wurde
export const LOESCHFRIST_MS = 183 * 86400000; // etwa 6 Monate
