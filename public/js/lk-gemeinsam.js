/* Hilfen für Lehrkraft-Seite und Druckansichten */
import { api, lesen, schreiben } from './gemeinsam.js';

export const SKALEN_KURZ = {
  zust: ['gar nicht', 'kaum', 'teils, teils', 'eher', 'voll'],
  haeuf: ['fast nie', 'selten', 'manchmal', 'oft', 'fast immer'],
  stunden: ['in fast keiner', 'in wenigen', 'in etwa der Hälfte', 'in den meisten', 'in fast jeder']
};

export const mitName = (t, name) => String(t || '').replace(/\{Name\}/g, name);
export const vorname = (name) => String(name || '').split(' ')[0];

// Antwort als Text (kurz = Skalen in Kurzform)
export function antwortText(kat, f, wert, name, kurz = false) {
  if (wert === undefined || wert === null) return '–';
  if (wert === 'nb') return 'kann ich nicht beurteilen';
  if (wert === 'x') return mitName(f.extra, vorname(name));
  if (f.opt) return mitName(f.opt[wert], vorname(name));
  return (kurz ? SKALEN_KURZ : kat.skalen)[f.typ][wert];
}

// Anmeldung der Lehrkraft: bleibt auf diesem Gerät gespeichert (30 Tage), bis „Abmelden“
const SCHLUESSEL = 'se-lk-token';
export const token = () => lesen(SCHLUESSEL) || '';
export const tokenSetzen = (t) => schreiben(SCHLUESSEL, t || null);
export const lk = (pfad, daten) => api('lk/' + pfad, daten === undefined ? { token: token() } : { methode: 'POST', daten, token: token() });

export const diffText = (a, b) => {
  if (a === null || a === undefined || b === null || b === undefined) return '';
  const d = Math.round((a - b) * 10) / 10;
  return (d > 0 ? '+' : d < 0 ? '−' : '±') + Math.abs(d).toFixed(1).replace('.', ',');
};

export const statusText = (s) => ({ neu: 'nicht begonnen', offen: 'angefangen', ergebnis: 'eigene Note fehlt', abgeschickt: 'abgeschickt' }[s] || s);
