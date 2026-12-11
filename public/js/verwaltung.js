/* Verwaltung (Herr Klawitter): Lehrkraft-Bereiche ansehen, PIN zurücksetzen, Bereich löschen.
 * SuS-Antworten sind hier nicht zu sehen – nur Kennzahlen. Das Passwort wird beim allerersten Öffnen festgelegt. */
import { api, el, leeren, hinweisZeigen } from './gemeinsam.js';

const app = document.getElementById('app');
const pw = () => { try { return sessionStorage.getItem('se-v-pw') || ''; } catch (e) { return ''; } };
const pwSetzen = (p) => { try { if (p) sessionStorage.setItem('se-v-pw', p); else sessionStorage.removeItem('se-v-pw'); } catch (e) { /* */ } };
const v = (pfad, daten) => api('v/' + pfad, daten === undefined ? { passwort: pw() } : { methode: 'POST', daten, passwort: pw() });
function zeige(...k) { leeren(app); app.append(...k.filter(Boolean)); }
const datum = (ms) => (ms ? new Date(ms).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');
const fehlerText = (r) => (r.grund === 'passwort' ? 'Passwort falsch.' : r.grund === 'gesperrt' ? `Zu viele Fehlversuche – bitte ${r.minuten} Minuten warten.` :
  r.grund === 'zu-kurz' ? 'Das Passwort muss mindestens 8 Zeichen haben.' : r.grund === 'netz' ? 'Keine Verbindung.' : 'Das hat nicht geklappt (' + (r.grund || r.status) + ').');

async function start() {
  const s = await api('v/status');
  if (!s.ok) return zeige(el('p', { class: 'fehler' }, fehlerText(s)));
  if (!s.eingerichtet) return einrichten();
  if (pw()) { const r = await v('liste'); if (r.ok) return liste(r); pwSetzen(null); }
  anmelden();
}

function einrichten() {
  const a = el('input', { type: 'password', autocomplete: 'new-password' });
  const b = el('input', { type: 'password', autocomplete: 'new-password' });
  const fehler = el('p', { class: 'fehler' });
  zeige(el('h1', {}, 'Verwaltung einrichten'), el('form', { class: 'karte', style: 'max-width:460px', onsubmit: async (ev) => {
    ev.preventDefault();
    if (a.value !== b.value) { fehler.textContent = 'Die beiden Passwörter sind nicht gleich.'; return; }
    const r = await api('v/einrichten', { methode: 'POST', daten: { passwort: a.value } });
    if (!r.ok) { fehler.textContent = fehlerText(r); return; }
    pwSetzen(a.value); start();
  } }, el('p', {}, 'Legen Sie jetzt das Passwort für die Verwaltung fest (mindestens 8 Zeichen). Es lässt sich hier später nicht mehr ändern – nur über Cloudflare (siehe README).'),
  el('label', { class: 'feld' }, 'Passwort'), a, el('label', { class: 'feld' }, 'Passwort wiederholen'), b, fehler,
  el('button', { class: 'block', type: 'submit' }, 'Festlegen')));
}

function anmelden() {
  const f = el('input', { type: 'password', autocomplete: 'current-password' });
  const fehler = el('p', { class: 'fehler' });
  zeige(el('h1', {}, 'Verwaltung'), el('form', { class: 'karte', style: 'max-width:420px', onsubmit: async (ev) => {
    ev.preventDefault();
    pwSetzen(f.value);
    const r = await v('liste');
    if (r.ok) return liste(r);
    pwSetzen(null); fehler.textContent = fehlerText(r);
  } }, el('label', { class: 'feld' }, 'Verwaltungs-Passwort'), f, fehler, el('button', { class: 'block', type: 'submit' }, 'Anmelden')));
  f.focus();
}

function liste(r) {
  const tb = el('tbody');
  for (const l of r.lehrkraefte) {
    const s = l.stats || {};
    tb.append(el('tr', {},
      el('td', {}, el('strong', {}, l.lehrkraft)),
      el('td', {}, el('a', { href: '/' + l.slug, target: '_blank' }, '/' + l.slug)),
      el('td', { class: 'zahl' }, datum(l.erstellt)),
      el('td', { class: 'zahl' }, datum(l.zuletztAngemeldet)),
      el('td', { class: 'zahl' }, datum(s.zuletzt)),
      el('td', { class: 'zahl' }, String(s.klassen ?? '–')),
      el('td', { class: 'zahl' }, String(s.personen ?? '–')),
      el('td', { class: 'zahl' }, String(s.abgeschickt ?? '–')),
      el('td', { class: 'zahl' }, String(s.rueckmeldungen ?? '–')),
      el('td', {}, s.annahme ? el('span', { class: 'chip ok' }, 'offen') : el('span', { class: 'chip' }, 'geschlossen')),
      el('td', {}, el('div', { class: 'reihe' },
        el('button', { class: 'zweit', onclick: async () => {
          const pin = prompt(`Neue PIN für ${l.lehrkraft} (4 Ziffern):`);
          if (pin === null) return;
          if (!/^\d{4}$/.test(pin)) return hinweisZeigen('Die PIN muss aus 4 Ziffern bestehen.');
          const x = await v('pin', { id: l.id, pin });
          if (!x.ok) return hinweisZeigen(fehlerText(x));
          hinweisZeigen(`PIN geändert. Bitte ${l.lehrkraft} mitteilen.`, 4000);
        } }, 'PIN zurücksetzen'),
        el('button', { class: 'gefahr', onclick: async () => {
          const t = prompt(`Bereich von ${l.lehrkraft} mit ALLEN Daten (Bögen, Einschätzungen, Rückmeldungen) löschen?\nZum Bestätigen die Adresse eintippen: ${l.slug}`);
          if (t === null) return;
          if (t.trim() !== l.slug) return hinweisZeigen('Nicht bestätigt – nichts gelöscht.');
          const x = await v('loeschen', { id: l.id });
          if (!x.ok) return hinweisZeigen(fehlerText(x));
          hinweisZeigen('Bereich gelöscht.'); const n = await v('liste'); if (n.ok) liste(n);
        } }, 'Löschen')))));
  }
  zeige(el('div', { class: 'oben' }, el('span', { class: 'titel' }, 'Verwaltung – Selbsteinschätzung mündliche Mitarbeit'),
    el('div', { class: 'reihe' }, el('a', { href: '/test', target: '_blank' }, 'Testansicht'), el('a', { href: '/anleitung.pdf', target: '_blank' }, 'Anleitung (PDF)'),
      el('button', { class: 'zweit', onclick: () => { pwSetzen(null); start(); } }, 'Abmelden'))),
  el('h1', {}, `Lehrkraft-Bereiche (${r.lehrkraefte.length})`),
  r.lehrkraefte.length ? el('table', { class: 'tab' }, el('thead', {}, el('tr', {}, el('th', {}, 'Lehrkraft'), el('th', {}, 'Adresse'), el('th', { class: 'zahl' }, 'angelegt'),
    el('th', { class: 'zahl' }, 'zuletzt angemeldet'), el('th', { class: 'zahl' }, 'zuletzt genutzt'), el('th', { class: 'zahl' }, 'Klassen'), el('th', { class: 'zahl' }, 'Personen'),
    el('th', { class: 'zahl' }, 'abgeschickt'), el('th', { class: 'zahl' }, 'Rückmeldungen'), el('th', {}, 'Bögen'), el('th', {}, ''))), tb)
    : el('div', { class: 'karte' }, 'Noch keine Bereiche. Kolleginnen und Kollegen legen ihren Bereich selbst an: ', el('a', { href: '/lehrkraft/' }, location.host + '/lehrkraft/'), ' (Schulpasswort „KBS“).'),
  el('p', { class: 'klein' }, 'Hier sehen Sie nur Kennzahlen, keine Namen oder Antworten von SuS. „Zuletzt genutzt“: Wird ein Bereich etwa 6 Monate nicht genutzt, werden seine SuS-Daten automatisch gelöscht (der Bereich selbst bleibt).'));
}

start();
