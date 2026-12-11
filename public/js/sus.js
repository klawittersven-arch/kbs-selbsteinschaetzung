/* Selbsteinschätzung – Seite für die SuS (jede Lehrkraft hat ihren eigenen Link, z. B. /haffner)
 * Ablauf: Klasse antippen → Vorname eintragen → Übersicht → Fragen einzeln → Arbeitshaltung (falls eingeschaltet)
 *         → Ergebnis → eigene Note → abschicken.
 * Testansicht (/test oder /haffner?test): alles läuft nur im Browser, es wird nichts gespeichert; nur das Ergebnis
 * rechnet der Server aus (/api/test/auswerten), ohne es zu speichern.
 */
import { api as apiRoh, el, leeren, gemischt, note, lesen, schreiben, spracheLaden, sprachName, richtung, mitWoertern, hinweisZeigen } from './gemeinsam.js';

const app = document.getElementById('app');
const SLUG = (location.pathname.split('/')[1] || '').toLowerCase();
const TEST = SLUG === 'test' || new URLSearchParams(location.search).has('test');
const K = { token: 'se-token-' + SLUG, sprache: 'se-sprache', ausstehend: 'se-ausstehend-' + SLUG, klasse: 'se-klasse-' + SLUG };
const SPRACHEN = ['en', 'fr'];

// Deutsche Texte (Übersetzungen stehen in /i18n/<sprache>.json unter „ui“ mit denselben Schlüsseln)
const T = {
  titel: 'Selbsteinschätzung: Ihre mündliche Mitarbeit',
  info1: 'Sie schätzen ein, wie Sie im Unterricht mitarbeiten. Das ist noch nicht Ihre Note.',
  info2: '{Lehrkraft} füllt den gleichen Bogen für Sie aus. Danach sprechen Sie zusammen über Ihre mündliche Note.',
  warum: 'Warum ist das wichtig? Im Examen gibt es auch eine mündliche Prüfung. Wer im Unterricht spricht, übt dafür.',
  regel1: 'Lesen Sie jede Frage genau.',
  regel2: 'Antworten Sie ehrlich. Es gibt keine richtige oder falsche Antwort.',
  regel3: 'Denken Sie an die Zeit seit Beginn des Schuljahres.',
  regel4: 'Der Bogen dauert etwa 12 Minuten. Sie können eine Pause machen – Ihre Antworten bleiben auf diesem Handy gespeichert.',
  geraetHinweis: 'Wichtig: Füllen Sie den Bogen an einem Handy aus und nicht in einem privaten Tab. Sonst kommen Sie nicht mehr an Ihre Antworten.',
  klasseWaehlen: 'Tippen Sie Ihre Klasse an.',
  nameEingeben: 'Tragen Sie Ihren Vornamen ein.',
  nameHinweis: 'Vorname + Anfangsbuchstabe des Nachnamens, z. B. „Lena M.“. Der Vorname allein reicht, wenn ihn in Ihrer Klasse sonst niemand hat.',
  initialNoetig: 'Diesen Vornamen gibt es in Ihrer Klasse schon. Ergänzen Sie bitte den Anfangsbuchstaben Ihres Nachnamens, z. B. „Lena M.“.',
  nameVergeben: 'Diesen Namen gibt es in Ihrer Klasse schon. Wenn Sie das sind: Öffnen Sie den Bogen an dem Handy, mit dem Sie angefangen haben. Sonst ergänzen Sie den Anfangsbuchstaben Ihres Nachnamens.',
  geschlossen: 'Zurzeit ist die Selbsteinschätzung bei {LehrkraftDativ} geschlossen.',
  erinnerungAllg: 'Denken Sie an den Unterricht bei {LehrkraftDativ}.',
  ahText: 'Die folgenden Fragen zählen nicht zur Note. Sie sind für das Gespräch mit {LehrkraftDativ}.',
  tempo: 'Bitte lesen Sie die Frage genau.',
  fertigText: 'Sie haben alle Fragen beantwortet. Sie können noch zurückgehen und Antworten ändern.',
  ergebnisText: 'Diese Zahl kommt aus Ihren Antworten. Sie ist nicht Ihre Note.',
  eigeneFrage: 'Welche Note würden Sie sich selbst geben?',
  warumFrage: 'Warum? (freiwillig) Schreiben Sie hier, wenn Ihre Note besser oder schlechter sein soll als Ihre Selbsteinschätzung.',
  abschickenHinweis: 'Danach können Sie nichts mehr ändern.',
  danke: 'Danke! Ihr Bogen ist abgeschickt.',
  feedbackFrage: 'Möchten Sie {LehrkraftDativ} auch eine Rückmeldung zum Unterricht geben? Freiwillig und ohne Namen.',
  rmTitel: 'Was Ihre Antworten zeigen',
  rmStaerken: 'Das machen Sie schon gut:',
  rmAnsatz: 'Darauf können Sie aufbauen:',
  rmEhrlich: 'Sie haben ehrlich geantwortet. Das ist ein guter erster Schritt.',
  rmTipps: 'Das können Sie als Nächstes ausprobieren:',
  rmWeiterSo: 'Weiter so! Bleiben Sie dran – und helfen Sie anderen, wenn sie etwas nicht verstehen.',
  rmSchluss: 'Suchen Sie sich einen Tipp aus und probieren Sie ihn in den nächsten Stunden aus.'
};

let start = null;      // Antwort von …/start (Lehrkraft, Klassen)
let ich = null;        // Antwort von …/ich
let katalog = null;    // Fragen ohne Punkte
let tr = null;         // Übersetzung (oder null)
let token = TEST ? null : lesen(K.token);

/* ---------- Testansicht: dieselben Aufrufe, aber nur im Browser ---------- */
const testDaten = { person: null, b: null };
function testReihenfolge() {
  const noten = katalog.fragen.filter((f) => f.krit !== 'K').map((f) => f.id);
  const r = gemischt(noten, String(Math.random()));
  for (const f of katalog.fragen.filter((x) => x.krit === 'K')) {
    const min = Math.ceil(r.length / 2);
    r.splice(min + Math.floor(Math.random() * (r.length - min + 1)), 0, f.id);
  }
  return r;
}
async function testApi(pfad, { daten } = {}) {
  const b = testDaten.b;
  const zus = () => ({ status: b ? b.status : 'neu', beantwortet: b ? Object.keys(b.antworten).length : 0, gesamt: katalog ? katalog.fragen.length : 0, selbst: b ? b.selbst : null, eigene: b ? b.eigene : null });
  if (pfad === 'start') {
    const echt = SLUG !== 'test' ? await apiRoh(`s/${SLUG}/start`) : null;
    const lk = echt && echt.ok ? echt : { lehrkraft: 'Frau Muster', lehrkraftDativ: 'Frau Muster' };
    return { ok: true, annahme: true, lehrkraft: lk.lehrkraft, lehrkraftDativ: lk.lehrkraftDativ,
      klassen: echt && echt.ok && echt.klassen.length ? echt.klassen : [{ id: 't1', name: '3BFP1/1' }, { id: 't2', name: '3BFP1/2' }, { id: 't3', name: '3BFP2/1' }] };
  }
  if (pfad === 'anmelden') {
    testDaten.person = { name: daten.name.trim(), klasse: (start.klassen.find((k) => k.id === daten.klasse) || {}).name || '' };
    testDaten.b = null;
    return { ok: true, token: 'test' };
  }
  if (pfad === 'ich') return testDaten.person ? { ok: true, name: testDaten.person.name, klasse: testDaten.person.klasse, offen: true, bogen: zus(), lehrkraft: start.lehrkraft, lehrkraftDativ: start.lehrkraftDativ } : { ok: false, status: 401, grund: 'abgemeldet' };
  if (pfad === 'bogen') {
    if (!testDaten.b) testDaten.b = { reihenfolge: testReihenfolge(), seed: String(Math.random()).slice(2, 10), antworten: {}, ah: {}, status: 'offen' };
    const t = testDaten.b;
    return { ok: true, ...t, ahNoetig: true, ahAntworten: t.ah, offen: true };
  }
  if (pfad === 'antwort') { Object.assign(b.antworten, daten.antworten); return { ok: true }; }
  if (pfad === 'ah') { Object.assign(b.ah, daten.antworten); return { ok: true }; }
  if (pfad === 'abschliessen') {
    const r = await apiRoh('test/auswerten', { methode: 'POST', daten: { antworten: b.antworten } });
    if (!r.ok) return r;
    Object.assign(b, { status: 'ergebnis', selbst: r.selbst, rueckmeldung: r.rueckmeldung });
    return { ok: true, status: 'ergebnis', selbst: r.selbst, rueckmeldung: r.rueckmeldung };
  }
  if (pfad === 'abschicken') { Object.assign(b, { status: 'abgeschickt', eigene: daten.eigene, begruendung: daten.begruendung }); return { ok: true }; }
  if (pfad === 'neu') { testDaten.person = null; testDaten.b = null; return { ok: true }; }
  return { ok: false, grund: 'unbekannt' };
}
const api = (pfad, opt = {}) => (TEST ? testApi(pfad, opt) : apiRoh(`s/${SLUG}/${pfad}`, opt));

const lkName = () => (start ? start.lehrkraft : 'Ihre Lehrkraft');
const lkDativ = () => (start ? start.lehrkraftDativ : 'Ihrer Lehrkraft');
const ersetzen = (t) => String(t).replace(/\{LehrkraftDativ\}/g, lkDativ()).replace(/\{Lehrkraft\}/g, lkName());

// Deutscher Text + (falls gewählt) Übersetzung darunter
function zweisprachig(schluessel, tag = 'p') {
  const u = tr && tr.ui && tr.ui[schluessel];
  return el('div', {}, el(tag, {}, ersetzen(T[schluessel])), u ? el('div', { class: 'uebers', dir: richtung(tr.code) }, ersetzen(u)) : null);
}

function feldTitel(nr, schluessel) {
  const u = tr && tr.ui && tr.ui[schluessel];
  return el('label', { class: 'feld' }, `${nr}. ${ersetzen(T[schluessel])}`, u ? el('div', { class: 'uebers', dir: richtung(tr.code), style: 'font-weight:400' }, ersetzen(u)) : null);
}

function testLeiste() {
  return TEST ? el('div', { class: 'testleiste', role: 'note' }, el('strong', {}, 'Testansicht'), ' – so sehen die SuS die Selbsteinschätzung. Es wird nichts gespeichert.') : null;
}
function zeige(...knoten) { leeren(app); app.append(...[testLeiste(), ...knoten].filter((k) => k !== null && k !== undefined && k !== false)); window.scrollTo(0, 0); }
function fehlerText(r) {
  if (r.grund === 'netz') return 'Keine Verbindung zum Internet. Bitte versuchen Sie es gleich noch einmal.';
  if (r.grund === 'geschlossen') return ersetzen(T.geschlossen) + ' Sie können nichts mehr ändern.';
  return 'Das hat nicht geklappt. Bitte versuchen Sie es noch einmal.';
}

function sprachKnoepfe(neuZeichnen) {
  const box = el('div', { class: 'sprachen', role: 'group', 'aria-label': 'Übersetzung' });
  const knopf = (code, text) => el('button', { type: 'button', 'aria-pressed': String((tr ? tr.code : null) === code), onclick: async () => {
    schreiben(K.sprache, code); tr = code ? await spracheLaden(code) : null; neuZeichnen();
  } }, text);
  box.append(knopf(null, 'Deutsch'), ...SPRACHEN.map((c) => knopf(c, sprachName(c))));
  return el('div', {}, el('p', { class: 'klein', style: 'margin-bottom:0' }, 'Übersetzung / Translation / Traduction:'), box);
}

/* ---------- Start ---------- */
async function los() {
  if (!SLUG) { location.href = '/'; return; }
  const gew = lesen(K.sprache);
  tr = SPRACHEN.includes(gew) ? await spracheLaden(gew) : null;
  const s = await api('start');
  if (!s.ok) {
    if (s.status === 404) return zeige(el('h1', {}, T.titel), el('div', { class: 'karte gelb' }, 'Diese Adresse gibt es nicht. Bitte prüfen Sie den Link oder scannen Sie den QR-Code noch einmal.'));
    return zeige(el('h1', {}, T.titel), el('p', { class: 'fehler' }, fehlerText(s)), el('button', { onclick: los }, 'Erneut versuchen'));
  }
  start = s;
  weiter();
}

async function weiter() {
  if (token || (TEST && testDaten.person)) {
    const r = await api('ich', { token });
    if (r.ok) { ich = r; return uebersicht(); }
    if (r.status === 401) { token = null; schreiben(K.token, null); }
    else return zeige(el('h1', {}, T.titel), el('p', { class: 'fehler' }, fehlerText(r)), el('button', { onclick: weiter }, 'Erneut versuchen'));
  }
  anmeldung();
}

/* ---------- Anmeldung: Klasse antippen, Vorname eintragen ---------- */
function ajVon(name) { const m = /BFP\s?(\d)/i.exec(name); return m ? Number(m[1]) : null; }

function anmeldung() {
  if (!start.annahme) {
    return zeige(el('h1', {}, T.titel), el('p', {}, 'bei ' + lkDativ()), el('div', { class: 'karte' }, zweisprachig('geschlossen')));
  }
  let klasse = lesen(K.klasse);
  if (!start.klassen.some((k) => k.id === klasse)) klasse = null;
  const fehler = el('div', { class: 'fehler', role: 'alert' });
  const feld = el('input', { type: 'text', autocomplete: 'given-name', autocapitalize: 'words', maxlength: 50, 'aria-label': 'Ihr Vorname', placeholder: 'z. B. Lena M.' });
  const knopf = el('button', { class: 'block', type: 'submit' }, 'Weiter');
  const nameTeil = el('div', { hidden: !klasse }, feldTitel(2, 'nameEingeben'), feld,
    el('div', { class: 'klein' }, zweisprachig('nameHinweis', 'span')), fehler, knopf);

  const klassenBox = el('div');
  const gruppen = new Map();
  for (const k of start.klassen) { const aj = ajVon(k.name); if (!gruppen.has(aj)) gruppen.set(aj, []); gruppen.get(aj).push(k); }
  const kachel = (k) => {
    const b = el('button', { type: 'button', class: 'kachel', 'aria-pressed': String(k.id === klasse), onclick: () => {
      klasse = k.id; schreiben(K.klasse, k.id);
      klassenBox.querySelectorAll('.kachel').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      nameTeil.hidden = false; feld.focus();
    } }, k.name);
    return b;
  };
  const mitUeberschrift = gruppen.size > 1 && start.klassen.length > 4;
  for (const aj of [...gruppen.keys()].sort((a, b) => (a ?? 9) - (b ?? 9))) {
    if (mitUeberschrift) klassenBox.append(el('div', { class: 'klein', style: 'margin-top:8px;font-weight:600' }, aj ? `${aj}. Ausbildungsjahr` : 'Weitere Klassen'));
    klassenBox.append(el('div', { class: 'kacheln' }, ...gruppen.get(aj).map(kachel)));
  }

  const form = el('form', { onsubmit: async (ev) => {
    ev.preventDefault();
    leeren(fehler);
    const name = feld.value.replace(/\s+/g, ' ').trim();
    if (name.length < 2) { fehler.textContent = 'Bitte tragen Sie Ihren Vornamen ein.'; return; }
    knopf.disabled = true;
    const r = await api('anmelden', { methode: 'POST', daten: { klasse, name } });
    knopf.disabled = false;
    if (r.ok) { token = r.token; if (!TEST) schreiben(K.token, token); return weiter(); }
    if (r.grund === 'initial-noetig') fehler.append(zweisprachig('initialNoetig', 'span'));
    else if (r.grund === 'vergeben') fehler.append(zweisprachig('nameVergeben', 'span'));
    else if (r.grund === 'ungueltig') fehler.textContent = 'Bitte nur Ihren Vornamen (und den Anfangsbuchstaben des Nachnamens) eintragen – ohne Zahlen oder Sonderzeichen.';
    else fehler.textContent = fehlerText(r);
  } }, feldTitel(1, 'klasseWaehlen'), klassenBox, nameTeil);

  zeige(el('h1', {}, T.titel), el('p', {}, 'bei ', el('strong', {}, lkDativ())), sprachKnoepfe(anmeldung),
    el('div', { class: 'karte gelb' }, zweisprachig('geraetHinweis')), form);
}

/* ---------- Übersicht ---------- */
function infoKarte() {
  const regeln = el('ul', {}, ...['regel1', 'regel2', 'regel3', 'regel4'].map((k) => el('li', {}, zweisprachig(k, 'span'))));
  return el('div', { class: 'karte blau' }, zweisprachig('info1'), zweisprachig('info2'), zweisprachig('warum'), regeln,
    el('div', { class: 'karte gelb', style: 'margin-bottom:0' }, zweisprachig('geraetHinweis')));
}

function uebersicht() {
  const b = ich.bogen;
  const teile = [el('h1', {}, T.titel), el('p', {}, `Hallo ${ich.name.split(' ')[0]}! `, el('span', { class: 'klein' }, `(${ich.klasse} · bei ${lkDativ()})`)),
    sprachKnoepfe(uebersicht), infoKarte()];
  if (!ich.offen) teile.push(el('div', { class: 'karte gelb' }, zweisprachig('geschlossen')));
  let status, knopfText = 'Starten', fertig = false;
  if (b.status === 'abgeschickt') { status = '✓ abgeschickt'; fertig = true; knopfText = 'Ansehen'; }
  else if (b.status === 'ergebnis') { status = 'Ergebnis da – eigene Note fehlt noch'; knopfText = 'Weiter'; }
  else if (b.beantwortet > 0) { status = `angefangen: ${b.beantwortet} von ${b.gesamt} Fragen`; knopfText = 'Weiter'; }
  else status = 'noch nicht begonnen';
  const knopf = (ich.offen || fertig) ? el('button', { class: fertig ? 'zweit' : '', onclick: bogen }, knopfText) : null;
  teile.push(el('div', { class: 'bogenliste' }, el('div', { class: 'karte' },
    el('div', {}, el('strong', {}, 'Ihr Bogen'), el('div', { class: 'status' + (fertig ? ' fertig' : '') }, status)), knopf)));
  if (fertig) teile.push(el('div', { class: 'karte gruen' }, el('strong', {}, 'Danke! Sie sind fertig.')));
  teile.push(feedbackLink());
  if (b.status === 'neu' && ich.offen) {
    teile.push(el('p', {}, el('button', { class: 'leise', onclick: async () => {
      if (!confirm('Falsche Klasse oder Tippfehler im Namen? Sie können sich jetzt noch einmal neu anmelden.')) return;
      const r = await api('neu', { methode: 'POST', token, daten: {} });
      if (!r.ok) return hinweisZeigen(fehlerText(r));
      token = null; if (!TEST) schreiben(K.token, null); ich = null; anmeldung();
    } }, 'Falsch angemeldet? Neu anmelden')));
  }
  zeige(...teile);
}

function feedbackLink() {
  return el('div', { class: 'karte' }, zweisprachig('feedbackFrage'),
    el('a', { class: 'knopf zweit', href: '/' + SLUG + '/rueckmeldung' + (TEST && SLUG !== 'test' ? '?test' : '') }, 'Zur Rückmeldung (anonym)'));
}

/* ---------- Bogen ---------- */
async function katalogLaden() {
  if (katalog) return true;
  const k = await apiRoh('katalog');
  if (!k.ok) return false;
  katalog = k;
  return true;
}

async function bogen() {
  zeige(el('p', { class: 'laden' }, 'Wird geladen …'));
  if (!(await katalogLaden())) return zeige(el('p', { class: 'fehler' }, fehlerText({ grund: 'netz' })), el('button', { onclick: bogen }, 'Erneut versuchen'));
  const b = await api('bogen', { token });
  if (!b.ok) { hinweisZeigen(fehlerText(b)); return weiter(); }
  // Antworten, die wegen fehlender Verbindung noch nicht angekommen sind
  const aus = lesen(K.ausstehend);
  if (aus && b.status === 'offen' && !TEST) Object.assign(b.antworten, aus);
  if (b.status !== 'offen') return ergebnis(b);
  fragen(b);
}

function frageAus(id) { return katalog.fragen.find((f) => f.id === id) || katalog.arbeitshaltung.find((f) => f.id === id); }

function optionen(f, seed) {
  // [{ wert, text, ueb }] – Skalen in fester Reihenfolge, eigene Antworten bei „wahl“ gemischt
  let liste;
  if (f.opt) {
    liste = f.opt.map((text, wert) => ({ wert, text, ueb: tr && tr.opt && tr.opt[f.id] ? tr.opt[f.id][wert] : null }));
    if (f.typ === 'wahl') liste = gemischt(liste, seed + f.id);
  } else {
    liste = katalog.skalen[f.typ].map((text, wert) => ({ wert, text, ueb: tr && tr.skalen ? tr.skalen[f.typ][wert] : null }));
  }
  return liste;
}

function mindestZeit(f, liste) {
  const w = (t) => String(t).split(/\s+/).length;
  let ms = w(f.text) * 200;
  if (f.opt) ms += liste.reduce((s, o) => s + w(o.text) * 70, 0);
  return Math.max(2000, Math.min(7000, ms));
}

function fragen(b) {
  const ids = b.reihenfolge.slice();
  const ahIds = b.ahNoetig ? katalog.arbeitshaltung.map((f) => f.id) : [];
  const antworten = { ...b.antworten };
  const ah = { ...b.ahAntworten };
  let zuSchnell = 0;
  const gesamt = ids.length + ahIds.length;
  let pos = ids.findIndex((id) => antworten[id] === undefined);
  if (pos === -1) { const p2 = ahIds.findIndex((id) => ah[id] === undefined); pos = p2 === -1 ? gesamt : ids.length + p2; }
  let ahIntroGezeigt = pos > ids.length;

  async function speichern(id, wert, istAh) {
    if (istAh) {
      ah[id] = wert;
      const r = await api('ah', { methode: 'POST', token, daten: { antworten: { [id]: wert } } });
      if (!r.ok) hinweisZeigen(fehlerText(r));
      return;
    }
    antworten[id] = wert;
    const offen = TEST ? {} : (lesen(K.ausstehend) || {});
    offen[id] = wert;
    if (!TEST) schreiben(K.ausstehend, offen);
    const n = zuSchnell; zuSchnell = 0;
    const r = await api('antwort', { methode: 'POST', token, daten: { antworten: offen, zuSchnell: n } });
    if (r.ok) { if (!TEST) schreiben(K.ausstehend, null); }
    else if (r.grund === 'netz') hinweisZeigen('Keine Verbindung – Ihre Antwort wird später gesendet.');
    else hinweisZeigen(fehlerText(r));
  }

  function zeigeFrage() {
    if (pos >= gesamt) return fertig();
    const istAh = pos >= ids.length;
    if (istAh && !ahIntroGezeigt) {
      return zeige(el('h1', {}, 'Fragen zur Arbeitshaltung'), el('div', { class: 'karte gelb' }, zweisprachig('ahText')),
        el('button', { class: 'block', onclick: () => { ahIntroGezeigt = true; zeigeFrage(); } }, 'Weiter'),
        el('button', { class: 'leise', onclick: () => { pos--; zeigeFrage(); } }, '← Zurück'));
    }
    const id = istAh ? ahIds[pos - ids.length] : ids[pos];
    const f = frageAus(id);
    const liste = optionen(f, b.seed);
    const bisher = istAh ? ah[id] : antworten[id];
    const minMs = bisher === undefined ? mindestZeit(f, liste) : 0;
    const gezeigt = Date.now();
    const erkl = el('div', {});
    const text = ersetzen(f.text);
    const uFrage = tr && tr.fragen && tr.fragen[id] ? ersetzen(tr.fragen[id]) : null;
    const box = el('div', { class: 'antworten' });

    const waehlen = async (wert, knopf) => {
      if (Date.now() - gezeigt < minMs) {
        zuSchnell++;
        hinweisZeigen(tr && tr.ui && tr.ui.tempo ? T.tempo + ' · ' + tr.ui.tempo : T.tempo);
        knopf.classList.remove('wackeln'); void knopf.offsetWidth; knopf.classList.add('wackeln');
        return;
      }
      box.querySelectorAll('.antwort').forEach((x) => x.classList.toggle('gewaehlt', x === knopf));
      box.querySelectorAll('button').forEach((x) => { x.disabled = true; });
      await speichern(id, wert, istAh);
      setTimeout(() => { pos++; zeigeFrage(); }, 180);
    };
    for (const o of liste) {
      const k = el('button', { type: 'button', class: 'antwort' + (bisher === o.wert ? ' gewaehlt' : '') }, el('span', {}, ersetzen(o.text)),
        o.ueb ? el('span', { class: 'u', dir: richtung(tr.code) }, ersetzen(o.ueb)) : null);
      k.addEventListener('click', () => waehlen(o.wert, k));
      box.append(k);
    }
    if (f.extra) {
      const ueb = tr && tr.extra && tr.extra[id];
      const k = el('button', { type: 'button', class: 'antwort extra' + (bisher === 'x' ? ' gewaehlt' : '') }, el('span', {}, f.extra),
        ueb ? el('span', { class: 'u', dir: richtung(tr.code) }, ueb) : null);
      k.addEventListener('click', () => waehlen('x', k));
      box.append(k);
    }
    const erinnerung = istAh ? 'Arbeitshaltung – zählt nicht zur Note' : ersetzen(T.erinnerungAllg);
    zeige(
      el('div', { class: 'kopf' }, el('span', { class: 'fach' }, 'Selbsteinschätzung'), el('span', {}, `Frage ${pos + 1} von ${gesamt}`)),
      el('div', { class: 'balken', role: 'progressbar', 'aria-valuenow': pos, 'aria-valuemax': gesamt }, el('div', { style: `width:${Math.round(pos / gesamt * 100)}%` })),
      el('p', { class: 'erinnerung' }, erinnerung),
      f.bild ? el('img', { class: 'fragebild', src: f.bild, alt: f.bildText || '', width: 900, height: 600 }) : null,
      el('div', { class: 'frage' }, mitWoertern(text, katalog.glossar, erkl, tr)),
      uFrage ? el('div', { class: 'uebers', dir: richtung(tr.code) }, uFrage) : null,
      erkl, box,
      el('div', { class: 'reihe' },
        pos > 0 ? el('button', { class: 'leise', onclick: () => { pos--; if (pos === ids.length - 1) ahIntroGezeigt = false; zeigeFrage(); } }, '← Zurück') : null,
        el('button', { class: 'leise', onclick: () => { ich = null; weiter(); } }, 'Pause – zur Übersicht'))
    );
  }

  function fertig() {
    const fehlt = ids.filter((id) => antworten[id] === undefined).length + ahIds.filter((id) => ah[id] === undefined).length;
    if (fehlt) { pos = ids.findIndex((id) => antworten[id] === undefined); if (pos === -1) pos = ids.length + ahIds.findIndex((id) => ah[id] === undefined); return zeigeFrage(); }
    const knopf = el('button', { class: 'block', onclick: async () => {
      knopf.disabled = true;
      const r = await api('abschliessen', { methode: 'POST', token, daten: {} });
      knopf.disabled = false;
      if (!r.ok) { hinweisZeigen(fehlerText(r)); return; }
      ergebnis({ status: r.status, selbst: r.selbst, eigene: null, begruendung: '', rueckmeldung: r.rueckmeldung });
    } }, 'Ergebnis anzeigen');
    zeige(el('h1', {}, 'Geschafft!'), el('div', { class: 'karte gruen' }, zweisprachig('fertigText')), knopf,
      el('button', { class: 'leise', onclick: () => { pos = gesamt - 1; zeigeFrage(); } }, '← Zurück zur letzten Frage'));
  }

  zeigeFrage();
}

/* ---------- Ergebnis und eigene Note ---------- */
// Stärken und Tipps aus den eigenen Antworten (Auswahl macht der Server, Texte kommen aus dem Katalog)
function rmText(id, art) {
  const de = katalog && katalog.rueckmeldung && katalog.rueckmeldung[id] ? katalog.rueckmeldung[id][art] : '';
  const u = tr && tr.rm && tr.rm[id] ? tr.rm[id][art] : '';
  return el('li', {}, el('span', {}, de), u ? el('div', { class: 'uebers', dir: richtung(tr.code) }, u) : null);
}
function rueckmeldungKarte(rm) {
  if (!rm) return null;
  const teile = [zweisprachig('rmTitel', 'h2')];
  if (rm.staerken.length) {
    teile.push(zweisprachig(rm.basis === 'ansatz' ? 'rmAnsatz' : 'rmStaerken', 'strong'), el('ul', {}, ...rm.staerken.map((id) => rmText(id, 'staerke'))));
  } else teile.push(zweisprachig('rmEhrlich'));
  if (rm.tipps.length) {
    teile.push(zweisprachig('rmTipps', 'strong'), el('ul', {}, ...rm.tipps.map((id) => rmText(id, 'tipp'))), zweisprachig('rmSchluss'));
  } else teile.push(zweisprachig('rmWeiterSo'));
  return el('div', { class: 'karte gruen rueckmeldung' }, ...teile);
}

async function ergebnis(b) {
  await katalogLaden();
  const kopf = [el('div', { class: 'kopf' }, el('span', { class: 'fach' }, 'Selbsteinschätzung')), el('h1', {}, 'Ihre Selbsteinschätzung'),
    el('div', { class: 'note-gross' }, note(b.selbst)), el('div', { class: 'karte blau' }, zweisprachig('ergebnisText')), rueckmeldungKarte(b.rueckmeldung)];
  if (b.status === 'abgeschickt') {
    return zeige(...kopf, el('div', { class: 'karte' }, el('p', {}, el('strong', {}, 'Ihre eigene Note: '), note(b.eigene)),
      b.begruendung ? el('p', {}, el('strong', {}, 'Ihre Begründung: '), b.begruendung) : null),
    el('div', { class: 'karte gruen' }, zweisprachig('danke')), feedbackLink(),
    el('button', { class: 'block zweit', onclick: () => weiter() }, 'Zur Übersicht'));
  }
  let wert = b.eigene ?? b.selbst ?? 3;
  const feld = el('input', { type: 'text', inputmode: 'decimal', value: note(wert), 'aria-label': 'Eigene Note' });
  const setzen = (w) => { wert = Math.min(6, Math.max(1, Math.round(w * 10) / 10)); feld.value = note(wert); };
  feld.addEventListener('change', () => { const n = Number(feld.value.replace(',', '.')); if (Number.isFinite(n)) setzen(n); else setzen(wert); });
  const begr = el('textarea', { maxlength: 1500 }, b.begruendung || '');
  const fehler = el('p', { class: 'fehler' });
  const knopf = el('button', { class: 'block', onclick: async () => {
    feld.dispatchEvent(new Event('change'));
    if (!confirm('Jetzt abschicken? ' + T.abschickenHinweis)) return;
    knopf.disabled = true;
    const r = await api('abschicken', { methode: 'POST', token, daten: { eigene: wert, begruendung: begr.value } });
    knopf.disabled = false;
    if (!r.ok) { fehler.textContent = fehlerText(r); return; }
    ergebnis({ ...b, status: 'abgeschickt', eigene: wert, begruendung: begr.value.trim() });
  } }, 'Abschicken');
  zeige(...kopf,
    zweisprachig('eigeneFrage', 'h2'),
    el('div', { class: 'stepper' }, el('button', { type: 'button', class: 'zweit', 'aria-label': 'besser (kleinere Zahl)', onclick: () => setzen(wert - 0.1) }, '−'), feld,
      el('button', { type: 'button', class: 'zweit', 'aria-label': 'schlechter (größere Zahl)', onclick: () => setzen(wert + 0.1) }, '+')),
    el('p', { class: 'klein' }, '1,0 = sehr gut … 6,0 = ungenügend'),
    el('label', { class: 'feld' }, zweisprachig('warumFrage', 'span')), begr,
    fehler, knopf, el('p', { class: 'klein' }, T.abschickenHinweis),
    el('button', { class: 'leise', onclick: () => weiter() }, 'Später – zur Übersicht'));
}

los();
