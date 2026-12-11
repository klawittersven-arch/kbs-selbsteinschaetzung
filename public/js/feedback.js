/* Anonyme Rückmeldung an die Lehrkraft – ohne Anmeldung (Adresse: /<lehrkraft>/rueckmeldung).
 * Gespeichert werden nur Summen je Klasse, keine Uhrzeit, kein Name. Damit niemand mehrfach abstimmt,
 * merkt sich das Handy eine Zufallskennung (nur ihr Prüfwert liegt auf dem Server, ohne Bezug zu den Antworten).
 * Testansicht (/test/rueckmeldung oder ?test): Es wird nichts gesendet.
 */
import { api as apiRoh, el, leeren, gemischt, note, lesen, schreiben, spracheLaden, sprachName, richtung, mitWoertern, hinweisZeigen, zufallsKennung } from './gemeinsam.js';

const app = document.getElementById('app');
const SLUG = (location.pathname.split('/')[1] || '').toLowerCase();
const TEST = SLUG === 'test' || new URLSearchParams(location.search).has('test');
const SPRACHEN = ['en', 'fr'];
const T = {
  fbTitel: 'Rückmeldung an {LehrkraftDativ}',
  fbInfo1: 'Hier können Sie {LehrkraftDativ} sagen, wie Sie den Unterricht erleben. Die Rückmeldung ist freiwillig.',
  fbInfo2: 'Sie ist anonym: Ihr Name und die Uhrzeit werden nicht gespeichert.',
  fbNote: 'Welche Note geben Sie {LehrkraftDativ} für den Unterricht?',
  fbBleiben: 'Das soll so bleiben: (freiwillig)',
  fbAendern: 'Das sollte sich ändern: (freiwillig)',
  fbKeineNamen: 'Bitte schreiben Sie keine Namen.',
  fbDanke: 'Danke für Ihre Rückmeldung!',
  fbMehrere: 'Mehrere Antworten möglich.',
  fbWeiter: 'Weiter',
  tempo: 'Bitte lesen Sie die Frage genau.'
};

let start = null, katalog = null, tr = null, klasse = null, gesendet = false;
let geraet = lesen('fb-geraet');
if (!geraet || !/^[A-Za-z0-9]{24}$/.test(geraet)) { geraet = zufallsKennung(24); schreiben('fb-geraet', geraet); }

async function api(pfad, opt = {}) {
  if (!TEST) return apiRoh(`s/${SLUG}/${pfad}`, opt);
  if (pfad === 'fb/start') {
    const echt = SLUG !== 'test' ? await apiRoh(`s/${SLUG}/fb/start`) : null;
    if (echt && echt.ok) return { ...echt, offen: true, klassen: echt.klassen.length ? echt.klassen : [{ id: 't1', name: '3BFP1/1' }] };
    return { ok: true, offen: true, lehrkraft: 'Frau Muster', lehrkraftDativ: 'Frau Muster', klassen: [{ id: 't1', name: '3BFP1/1' }, { id: 't2', name: '3BFP1/2' }, { id: 't3', name: '3BFP2/1' }] };
  }
  if (pfad.startsWith('fb/status')) return { ok: true, gesendet: false };
  if (pfad === 'fb/senden') return { ok: true };
  return { ok: false, grund: 'unbekannt' };
}

const ersetzen = (t) => String(t).replace(/\{LehrkraftDativ\}/g, start.lehrkraftDativ || 'der Lehrkraft').replace(/\{Lehrkraft\}/g, start.lehrkraft || 'Die Lehrkraft');
function zwei(schl, tag = 'p') {
  const u = tr && tr.ui && tr.ui[schl];
  return el('div', {}, el(tag, {}, ersetzen(T[schl])), u ? el('div', { class: 'uebers', dir: richtung(tr.code) }, ersetzen(u)) : null);
}
function testLeiste() {
  return TEST ? el('div', { class: 'testleiste', role: 'note' }, el('strong', {}, 'Testansicht'), ' – so sehen die SuS die Rückmeldung. Es wird nichts gesendet.') : null;
}
function zeige(...k) { leeren(app); app.append(...[testLeiste(), ...k].filter((x) => x !== null && x !== undefined && x !== false)); window.scrollTo(0, 0); }
const susLink = () => '/' + SLUG + (TEST && SLUG !== 'test' ? '?test' : '');

async function los() {
  const gew = lesen('se-sprache');
  tr = SPRACHEN.includes(gew) ? await spracheLaden(gew) : null;
  start = await api('fb/start');
  if (!start.ok) {
    start = { lehrkraft: 'Die Lehrkraft', lehrkraftDativ: 'der Lehrkraft' };
    return zeige(el('p', { class: start.status === 404 ? '' : 'fehler' }, 'Diese Seite gibt es nicht oder es besteht keine Verbindung. Bitte prüfen Sie den Link.'));
  }
  const k = await apiRoh('fb/katalog');
  if (!k.ok) return zeige(el('p', { class: 'fehler' }, 'Keine Verbindung. Bitte später noch einmal versuchen.'));
  katalog = k;
  if (!start.klassen.length || !start.offen) {
    return zeige(el('h1', {}, ersetzen(T.fbTitel)), el('div', { class: 'karte' }, 'Zurzeit ist keine Rückmeldung möglich.'));
  }
  const gemerkt = lesen('se-klasse-' + SLUG);
  const vor = start.klassen.find((x) => x.id === gemerkt);
  if (vor) return klasseWaehlen(vor);
  klassenAuswahl();
}

function kopf(neuZeichnen) {
  const box = el('div', { class: 'sprachen' });
  const knopf = (code, text) => el('button', { type: 'button', 'aria-pressed': String((tr ? tr.code : null) === code), onclick: async () => {
    schreiben('se-sprache', code); tr = code ? await spracheLaden(code) : null; neuZeichnen();
  } }, text);
  box.append(knopf(null, 'Deutsch'), ...SPRACHEN.map((c) => knopf(c, sprachName(c))));
  return [el('h1', {}, ersetzen(T.fbTitel)), el('p', { class: 'klein', style: 'margin-bottom:0' }, 'Übersetzung / Translation / Traduction:'), box,
    el('div', { class: 'karte gruen' }, zwei('fbInfo1'), zwei('fbInfo2'))];
}

function klassenAuswahl() {
  const box = el('div', { class: 'kacheln' }, ...start.klassen.map((k) => el('button', { class: 'kachel', onclick: () => klasseWaehlen(k) }, k.name)));
  zeige(...kopf(klassenAuswahl), el('label', { class: 'feld' }, 'Ihre Klasse'), box);
}

async function klasseWaehlen(k) {
  klasse = k;
  const s = await api(`fb/status?klasse=${encodeURIComponent(k.id)}&geraet=${geraet}`);
  gesendet = !!(s.ok && s.gesendet);
  uebersicht();
}

function uebersicht() {
  const teile = kopf(uebersicht);
  teile.push(el('p', {}, el('strong', {}, 'Klasse: '), klasse.name, ' ', el('button', { class: 'leise', onclick: () => { klasse = null; klassenAuswahl(); } }, 'ändern')));
  if (gesendet) {
    teile.push(el('div', { class: 'karte' }, el('strong', {}, '✓ Sie haben schon eine Rückmeldung gesendet. Danke!')));
  } else {
    teile.push(el('button', { class: 'block', onclick: () => bogen() }, 'Rückmeldung starten'));
  }
  teile.push(el('p', {}, el('a', { href: susLink() }, '← zur Selbsteinschätzung')));
  zeige(...teile);
}

function bogen() {
  const fragen = gemischt(katalog.fragen, geraet + klasse.id);
  const antworten = {};
  const nachTexte = {};
  let pos = 0;
  // Schritte: jede Frage – und direkt danach ihre Nachfrage, wenn die gewählte Antwort sie auslöst
  // Dieselbe Nachfrage (gleiche id) kann an zwei Fragen hängen – sie kommt nur einmal, nach der ersten, die sie auslöst.
  const schritte = () => {
    const schon = new Set();
    return fragen.flatMap((f) => [{ f }, ...(f.nach || []).filter((n) => n.bei.includes(antworten[f.id]) && !schon.has(n.id))
      .map((n) => { schon.add(n.id); return { n }; })]);
  };
  const kopfzeile = (gesamt) => [
    el('div', { class: 'kopf' }, el('span', { class: 'fach', style: 'background:var(--gruen)' }, 'Rückmeldung'), el('span', {}, `Frage ${pos + 1} von ${gesamt + 1}`)),
    el('div', { class: 'balken' }, el('div', { style: `width:${Math.round(pos / (gesamt + 1) * 100)}%;background:var(--gruen)` }))];
  const unten = () => el('div', { class: 'reihe' }, pos > 0 ? el('button', { class: 'leise', onclick: () => { pos--; zeigeFrage(); } }, '← Zurück') : null,
    el('button', { class: 'leise', onclick: () => { if (confirm('Abbrechen? Ihre Antworten werden nicht gespeichert.')) uebersicht(); } }, 'Abbrechen'));

  // Nachfrage: mehrere Antworten antippen (nochmal tippen = abwählen), dazu freiwillig ein anderer Grund
  function zeigeNachfrage(n, gesamt) {
    const gew = new Set(antworten[n.id] || []);
    const tn = tr && tr.fbnach && tr.fbnach[n.id];
    const merken = () => { antworten[n.id] = [...gew].sort((a, b) => a - b); };
    merken();
    const box = el('div', { class: 'antworten' });
    n.opt.forEach((t, w) => {
      const u = tn && tn.opt ? tn.opt[w] : null;
      const k = el('button', { type: 'button', class: 'antwort mehrfach' + (gew.has(w) ? ' gewaehlt' : ''), 'aria-pressed': String(gew.has(w)) },
        el('span', {}, ersetzen(t)), u ? el('span', { class: 'u', dir: richtung(tr.code) }, ersetzen(u)) : null);
      k.addEventListener('click', () => {
        if (gew.has(w)) gew.delete(w); else gew.add(w);
        k.classList.toggle('gewaehlt', gew.has(w)); k.setAttribute('aria-pressed', String(gew.has(w))); merken();
      });
      box.append(k);
    });
    const frei = n.frei ? el('textarea', { maxlength: n.max || 300, rows: (n.max || 300) > 300 ? 4 : 2 }) : null;
    if (frei) {
      frei.value = nachTexte[n.id] || '';
      frei.addEventListener('input', () => { nachTexte[n.id] = frei.value; });
    }
    zeige(...kopfzeile(gesamt),
      el('div', { class: 'frage' }, ersetzen(n.text)),
      tn && tn.text ? el('div', { class: 'uebers', dir: richtung(tr.code) }, ersetzen(tn.text)) : null,
      el('div', { class: 'klein' }, zwei('fbMehrere', 'span')), box,
      frei ? el('label', { class: 'feld' }, el('span', {}, ersetzen(n.frei)), tn && tn.frei ? el('div', { class: 'uebers', dir: richtung(tr.code) }, tn.frei) : null) : null, frei,
      frei ? el('p', { class: 'klein' }, ersetzen(T.fbKeineNamen)) : null,
      n.hinweis ? el('div', { class: 'klein' }, el('p', {}, ersetzen(n.hinweis)),
        tn && tn.hinweis ? el('div', { class: 'uebers', dir: richtung(tr.code) }, ersetzen(tn.hinweis)) : null) : null,
      el('button', { class: 'block', onclick: () => { merken(); pos++; zeigeFrage(); } }, zwei('fbWeiter', 'span')),
      unten());
  }

  function zeigeFrage() {
    const schr = schritte();
    const gesamt = schr.length;
    if (pos >= gesamt) return schluss();
    if (schr[pos].n) return zeigeNachfrage(schr[pos].n, gesamt);
    const f = schr[pos].f;
    const liste = f.opt ? f.opt.map((t, w) => ({ w, t, u: tr && tr.fbopt && tr.fbopt[f.id] ? tr.fbopt[f.id][w] : null }))
      : katalog.skalen.zust.map((t, w) => ({ w, t, u: tr && tr.skalen ? tr.skalen.zust[w] : null }));
    const gezeigt = Date.now();
    const minMs = antworten[f.id] === undefined ? Math.max(1800, Math.min(6000, f.text.split(/\s+/).length * 200)) : 0;
    const box = el('div', { class: 'antworten' });
    const erkl = el('div');
    const waehlen = (w, k) => {
      if (Date.now() - gezeigt < minMs) {
        hinweisZeigen(tr && tr.ui && tr.ui.tempo ? T.tempo + ' · ' + tr.ui.tempo : T.tempo);
        k.classList.remove('wackeln'); void k.offsetWidth; k.classList.add('wackeln'); return;
      }
      antworten[f.id] = w;
      box.querySelectorAll('.antwort').forEach((x) => x.classList.toggle('gewaehlt', x === k));
      setTimeout(() => { pos++; zeigeFrage(); }, 180);
    };
    for (const o of liste) {
      const k = el('button', { type: 'button', class: 'antwort' + (antworten[f.id] === o.w ? ' gewaehlt' : '') }, el('span', {}, o.t),
        o.u ? el('span', { class: 'u', dir: richtung(tr.code) }, o.u) : null);
      k.addEventListener('click', () => waehlen(o.w, k));
      box.append(k);
    }
    if (f.extra) {
      const u = tr && tr.fbextra && tr.fbextra[f.id];
      const k = el('button', { type: 'button', class: 'antwort extra' + (antworten[f.id] === 'x' ? ' gewaehlt' : '') }, el('span', {}, f.extra),
        u ? el('span', { class: 'u', dir: richtung(tr.code) }, u) : null);
      k.addEventListener('click', () => waehlen('x', k));
      box.append(k);
    }
    const u = tr && tr.fb && tr.fb[f.id] ? ersetzen(tr.fb[f.id]) : null;
    zeige(...kopfzeile(gesamt),
      el('div', { class: 'frage' }, mitWoertern(ersetzen(f.text), katalog.glossar, erkl, tr)),
      u ? el('div', { class: 'uebers', dir: richtung(tr.code) }, u) : null,
      erkl, box, unten());
  }

  function schluss() {
    const gesamt = schritte().length;
    // Nachfragen, deren Hauptantwort inzwischen geändert wurde, nicht mitschicken
    const nachGesendet = {};
    const aktiv = new Set(schritte().filter((x) => x.n).map((x) => x.n.id));
    for (const f of fragen) for (const n of f.nach || []) {
      if (aktiv.has(n.id)) { if (!antworten[n.id]) antworten[n.id] = []; nachGesendet[n.id] = nachTexte[n.id] || ''; }
      else delete antworten[n.id];
    }
    let wert = null;
    const feld = el('input', { type: 'text', inputmode: 'decimal', placeholder: 'z. B. 2,5', 'aria-label': 'Note' });
    const setzen = (w) => { wert = Math.min(6, Math.max(1, Math.round(w * 10) / 10)); feld.value = note(wert); };
    feld.addEventListener('change', () => { const n = Number(feld.value.replace(',', '.')); if (Number.isFinite(n) && n >= 1 && n <= 6) setzen(n); else { wert = null; feld.value = ''; } });
    const bleiben = el('textarea', { maxlength: 800 });
    const aendern = el('textarea', { maxlength: 800 });
    const fehler = el('p', { class: 'fehler' });
    const knopf = el('button', { class: 'block', onclick: async () => {
      feld.dispatchEvent(new Event('change'));
      if (wert === null) { fehler.textContent = 'Bitte geben Sie eine Note zwischen 1,0 und 6,0 ein.'; return; }
      knopf.disabled = true;
      const r = await api('fb/senden', { methode: 'POST', daten: { klasse: klasse.id, geraet, antworten, nachTexte: nachGesendet, note: wert, bleiben: bleiben.value, aendern: aendern.value } });
      knopf.disabled = false;
      if (!r.ok && r.grund !== 'schon-gesendet') { fehler.textContent = r.grund === 'netz' ? 'Keine Verbindung. Bitte noch einmal versuchen.' : (r.grund === 'geschlossen' ? 'Zurzeit ist keine Rückmeldung möglich.' : 'Das hat nicht geklappt.'); return; }
      gesendet = true;
      zeige(el('h1', {}, ersetzen(T.fbTitel)), el('div', { class: 'karte gruen' }, zwei('fbDanke')),
        TEST ? el('div', { class: 'karte gelb' }, 'Testansicht: Die Rückmeldung wurde nicht gesendet.') : null,
        el('a', { class: 'knopf block zweit', href: susLink() }, 'Zur Selbsteinschätzung'));
    } }, 'Absenden');
    zeige(
      el('div', { class: 'kopf' }, el('span', { class: 'fach', style: 'background:var(--gruen)' }, 'Rückmeldung'), el('span', {}, `Frage ${gesamt + 1} von ${gesamt + 1}`)),
      zwei('fbNote', 'h2'),
      el('div', { class: 'stepper' }, el('button', { type: 'button', class: 'zweit', 'aria-label': 'besser', onclick: () => setzen((wert ?? 3.6) - 0.1) }, '−'), feld,
        el('button', { type: 'button', class: 'zweit', 'aria-label': 'schlechter', onclick: () => setzen((wert ?? 3.4) + 0.1) }, '+')),
      el('p', { class: 'klein' }, '1,0 = sehr gut … 6,0 = ungenügend'),
      el('label', { class: 'feld' }, zwei('fbBleiben', 'span')), bleiben,
      el('label', { class: 'feld' }, zwei('fbAendern', 'span')), aendern,
      el('p', { class: 'klein' }, ersetzen(T.fbKeineNamen)),
      fehler, knopf,
      el('button', { class: 'leise', onclick: () => { pos = gesamt - 1; zeigeFrage(); } }, '← Zurück'));
  }
  zeigeFrage();
}

los();
