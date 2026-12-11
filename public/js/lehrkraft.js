/* Lehrkraft-Seite: Anmelden (Schulpasswort + eigene PIN) oder eigenen Bereich anlegen; danach Übersicht je Klasse,
 * Antworten je Person ansehen, Gesprächsbögen drucken, Links/QR-Codes/Handzettel für die SuS, anonyme Rückmeldungen,
 * Einstellungen. Die Lehrkraft füllt selbst keinen Bogen aus. */
import { api, el, leeren, note, hinweisZeigen } from './gemeinsam.js';
import { mitName, vorname, antwortText, token, tokenSetzen, lk, diffText } from './lk-gemeinsam.js';
import { excelHerunterladen } from './xlsx.js';

const app = document.getElementById('app');
let alles = null;          // Antwort von lk/alles (lehrkraft, einst, personen)
let kat = null;            // Katalog (Lehrkraft-Fassung)
let ansicht = 'uebersicht';
let klasseId = null;
let sortierung = 'name';   // 'diff': größter Unterschied Bogen ↔ eigene Note zuerst; 'stand': abgeschickt zuerst
let filter = 'alle';       // 'fertig' (abgeschickt) oder 'offen'
let reihenfolge = [];      // pids in der Reihenfolge der Übersicht (zum Blättern in der Personenansicht)
let zuletztPid = null;     // nach „← Übersicht“ zu dieser Karte springen
let personModus = 'kurz';  // Personenansicht: 'kurz' (wie der Gesprächsbogen) oder 'alle' (alle Antworten)
let person = null, personGeladen = 0;
let schule = '';           // Schulpasswort (nur während der Anmeldung im Speicher)

function zeige(...k) { leeren(app); app.append(...k.filter((x) => x !== null && x !== undefined && x !== false)); }
function fehlerAnzeigen(r) {
  const t = r.grund === 'netz' ? 'Keine Verbindung zum Server.' : r.grund === 'schule' ? 'Das Schulpasswort stimmt nicht.' :
    r.grund === 'pin' ? 'Die PIN stimmt nicht.' + (r.rest !== undefined ? ` Noch ${r.rest} Versuch(e), dann ist der Bereich 1 Stunde gesperrt.` : '') :
    r.grund === 'gesperrt' ? `Zu viele Fehlversuche – bitte ${r.minuten} Minuten warten.` :
    r.grund === 'abgemeldet' ? 'Sie sind nicht mehr angemeldet.' : r.grund === 'vergeben' ? 'Diesen Namen gibt es in der Klasse schon.' :
    'Das hat nicht geklappt (' + (r.grund || r.status) + ').';
  hinweisZeigen(t, 4000);
  return t;
}
const susUrl = () => location.origin + '/' + alles.lehrkraft.slug;
const fbUrl = () => susUrl() + '/rueckmeldung';
const qr = (url, groesse = 150) => el('div', { class: 'qr', style: `width:${groesse}px;height:${groesse}px`, html: window.MMQR ? window.MMQR.svg(url) : '' });

/* ===================== Anmeldung ===================== */
async function start() {
  if (token()) {
    const r = await lk('alles');
    if (r.ok) return eingeloggt(r);
    if (r.status === 401) tokenSetzen(null);
    else return zeige(el('p', { class: 'fehler' }, fehlerAnzeigen(r)), el('button', { onclick: start }, 'Erneut versuchen'));
  }
  schulpasswort();
}

function kopfAnmeldung() {
  return [el('h1', {}, 'Selbsteinschätzung mündliche Mitarbeit – Lehrkraft-Bereich'),
    el('p', { class: 'klein' }, 'Karoline-Breitinger-Schule · ', el('a', { href: '/test', target: '_blank' }, 'Testansicht für SuS ansehen'), ' · ',
      el('a', { href: '/anleitung.pdf', target: '_blank' }, 'Anleitung (PDF)'))];
}

function schulpasswort() {
  const feld = el('input', { type: 'password', autocomplete: 'off', 'aria-label': 'Schulpasswort' });
  const fehler = el('p', { class: 'fehler' });
  zeige(...kopfAnmeldung(), el('form', { class: 'karte', style: 'max-width:440px', onsubmit: async (ev) => {
    ev.preventDefault();
    const r = await api('lk/schule', { methode: 'POST', daten: { schule: feld.value } });
    if (!r.ok) { fehler.textContent = fehlerAnzeigen(r); return; }
    schule = feld.value;
    auswahl(r.lehrkraefte);
  } }, el('label', { class: 'feld' }, 'Schulpasswort'), feld,
  el('p', { class: 'klein' }, 'Das Schulpasswort ist für alle Lehrkräfte gleich. Ihren eigenen Bereich schützt danach Ihre PIN.'),
  fehler, el('button', { class: 'block', type: 'submit' }, 'Weiter')));
  feld.focus();
}

function auswahl(liste) {
  const pinTeil = el('div');
  const box = el('div', { class: 'kacheln' });
  for (const l of liste) {
    const b = el('button', { type: 'button', class: 'kachel', 'aria-pressed': 'false', onclick: () => {
      box.querySelectorAll('.kachel').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      pinFormular(l, pinTeil);
    } }, l.lehrkraft);
    box.append(b);
  }
  zeige(...kopfAnmeldung(), el('div', { class: 'karte', style: 'max-width:640px' },
    liste.length ? el('label', { class: 'feld' }, 'Ihr Bereich') : el('p', {}, 'Es gibt noch keine Bereiche.'), box, pinTeil,
    el('hr', { style: 'border:none;border-top:1px solid var(--linie);margin:18px 0' }),
    el('p', {}, el('strong', {}, 'Zum ersten Mal hier? ')),
    el('button', { class: 'zweit', onclick: anlegenFormular }, '+ Eigenen Bereich anlegen')));
}

function pinFormular(l, ziel) {
  const feld = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'off', style: 'max-width:160px;letter-spacing:6px;font-size:1.3rem', 'aria-label': 'PIN' });
  const fehler = el('p', { class: 'fehler' });
  leeren(ziel).append(el('form', { onsubmit: async (ev) => {
    ev.preventDefault();
    const r = await api('lk/anmelden', { methode: 'POST', daten: { schule, id: l.id, pin: feld.value } });
    if (!r.ok) { fehler.textContent = fehlerAnzeigen(r); feld.value = ''; feld.focus(); return; }
    tokenSetzen(r.token); schule = '';
    start();
  } }, el('label', { class: 'feld' }, `PIN für ${l.lehrkraft}`), el('div', { class: 'reihe' }, feld, el('button', { type: 'submit' }, 'Anmelden')), fehler,
  el('p', { class: 'klein' }, 'PIN vergessen? Herr Klawitter kann sie zurücksetzen.')));
  feld.focus();
}

function anlegenFormular() {
  let anrede = 'Frau';
  const name = el('input', { type: 'text', maxlength: 50, placeholder: 'z. B. Haffner' });
  const slug = el('input', { type: 'text', maxlength: 30, style: 'max-width:220px' });
  let slugVonHand = false;
  const vorschau = el('span', { class: 'klein' });
  const vorschauZeigen = () => { vorschau.textContent = `Link für Ihre SuS: ${location.host}/${slug.value || '…'}`; };
  slug.addEventListener('input', () => { slugVonHand = true; slug.value = slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); vorschauZeigen(); });
  name.addEventListener('change', async () => {
    if (slugVonHand || !name.value.trim()) return;
    const r = await api('lk/vorschlag', { methode: 'POST', daten: { schule, name: name.value } });
    if (r.ok) { slug.value = r.slug; vorschauZeigen(); }
  });
  const anredeBox = el('div', { class: 'sprachen' }, ...[['Frau', 'Frau'], ['Herr', 'Herr'], ['', 'nur Name']].map(([w, t]) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(w === anrede), onclick: () => {
      anrede = w; anredeBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      name.placeholder = w ? 'z. B. Haffner' : 'z. B. Kim Haffner';
    } }, t);
    return b;
  }));
  const pin1 = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'new-password', style: 'max-width:160px;letter-spacing:6px' });
  const pin2 = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, autocomplete: 'new-password', style: 'max-width:160px;letter-spacing:6px' });
  const klassen = el('textarea', { placeholder: '3BFP1/1\n3BFP1/2', style: 'min-height:110px' });
  const fehler = el('p', { class: 'fehler' });
  vorschauZeigen();
  zeige(...kopfAnmeldung(), el('form', { class: 'karte', style: 'max-width:640px', onsubmit: async (ev) => {
    ev.preventDefault();
    fehler.textContent = '';
    if (!/^\d{4}$/.test(pin1.value)) { fehler.textContent = 'Die PIN muss aus genau 4 Ziffern bestehen.'; return; }
    if (pin1.value !== pin2.value) { fehler.textContent = 'Die beiden PINs sind nicht gleich.'; return; }
    const kl = klassen.value.split(/[\n,;]/).map((x) => x.trim()).filter(Boolean);
    const r = await api('lk/anlegen', { methode: 'POST', daten: { schule, anrede, name: name.value, slug: slug.value, pin: pin1.value, klassen: kl } });
    if (!r.ok) {
      fehler.textContent = r.grund === 'slug-vergeben' ? `Diese Adresse ist schon vergeben. Vorschlag: ${r.vorschlag}` :
        r.feld === 'name' ? 'Bitte einen gültigen Namen eintragen (nur Buchstaben).' : r.feld === 'slug' ? 'Die Adresse darf nur Kleinbuchstaben, Ziffern und „-“ enthalten und muss mit einem Buchstaben beginnen.' : fehlerAnzeigen(r);
      if (r.vorschlag) { slug.value = r.vorschlag; vorschauZeigen(); }
      return;
    }
    tokenSetzen(r.token); schule = '';
    ansicht = 'uebersicht';
    await start();
    hinweisZeigen('Ihr Bereich ist angelegt.', 3000);
  } },
  el('h2', { style: 'margin-top:0' }, 'Eigenen Bereich anlegen'),
  el('label', { class: 'feld' }, 'Anrede'), anredeBox,
  el('label', { class: 'feld' }, 'Name (so sehen ihn die SuS: „bei Frau Haffner“)'), name,
  el('label', { class: 'feld' }, 'Adresse für Ihre SuS'), slug, el('div', {}, vorschau),
  el('div', { class: 'raster2' },
    el('div', {}, el('label', { class: 'feld' }, 'PIN (4 Ziffern)'), pin1),
    el('div', {}, el('label', { class: 'feld' }, 'PIN wiederholen'), pin2)),
  el('p', { class: 'klein' }, 'Mit der PIN melden Sie sich später an. Notieren Sie sie sich.'),
  el('label', { class: 'feld' }, 'Ihre Klassen (eine pro Zeile)'), klassen,
  el('p', { class: 'klein' }, 'Die SuS tippen später ihre Klasse an. Klassen können Sie jederzeit unter „Einstellungen“ ändern.'),
  fehler, el('div', { class: 'reihe' }, el('button', { type: 'submit' }, 'Bereich anlegen'), el('button', { type: 'button', class: 'leise', onclick: schulpasswort }, 'Abbrechen'))));
  name.focus();
}

/* ===================== Angemeldet ===================== */
async function eingeloggt(r) {
  alles = r;
  if (!kat) {
    const k = await lk('katalog');
    if (!k.ok) return fehlerAnzeigen(k);
    kat = k;
  }
  klasseWaehlenFallsNoetig();
  render();
}

function klasseWaehlenFallsNoetig() {
  const kl = alles.einst.klassen;
  if (klasseId !== 'alle' && !kl.some((k) => k.id === klasseId)) klasseId = kl.length ? kl[0].id : null;
}

async function neuLaden() {
  const r = await lk('alles');
  if (!r.ok) { if (r.status === 401) { tokenSetzen(null); start(); } else fehlerAnzeigen(r); return false; }
  alles = r;
  klasseWaehlenFallsNoetig();
  return true;
}

function kopfleiste() {
  const reiter = (id, text) => el('button', { 'aria-pressed': String(ansicht === id || (id === 'uebersicht' && ansicht === 'person')),
    onclick: () => { ansicht = id; render(); } }, text);
  return el('div', { class: 'oben' },
    el('div', {}, el('div', { class: 'titel' }, 'Mündliche Mitarbeit – ', alles.lehrkraft.lehrkraft),
      el('div', { class: 'klein' }, alles.einst.runde.name, ' · ', alles.einst.annahme ? el('span', { class: 'chip ok' }, 'Bögen werden angenommen') : el('span', { class: 'chip halb' }, 'Bögen geschlossen'))),
    el('div', { class: 'reiter' }, reiter('uebersicht', 'Übersicht'), reiter('sus', 'Für die SuS'), reiter('feedback', 'Rückmeldungen an mich'), reiter('einst', 'Einstellungen'),
      el('button', { class: 'zweit', onclick: async () => { await lk('abmelden', {}); tokenSetzen(null); alles = null; ansicht = 'uebersicht'; start(); } }, 'Abmelden')));
}

function render() {
  if (ansicht === 'person') return personAnsicht();
  if (ansicht === 'einst') return einstellungen();
  if (ansicht === 'feedback') return feedbackAnsicht();
  if (ansicht === 'sus') return fuerSus();
  return uebersicht();
}

function drucken({ pid, klasse, art = 'gespraech' } = {}) {
  schrittErledigt(art === 'handzettel' ? 'handzettel' : 'gespraech');
  const q = new URLSearchParams({ art, drucken: '1' }); // Druckansicht öffnet das Druckfenster sofort
  if (pid) q.set('pid', pid);
  if (klasse && klasse !== 'alle') q.set('klasse', klasse);
  window.open('/lehrkraft/druck.html?' + q.toString(), '_blank');
}

/* ---------- Hilfe-Knöpfe (?) ---------- */
const HILFE = {
  bogen: 'Errechnet aus den Antworten im Fragebogen (Richtigkeit, Tiefe, Ausdruck, Aktivität, Zuhören, Arbeitsphasen). Die Gewichtung können Sie unter „Einstellungen → Erweitert“ ändern.',
  eigene: 'Die Note, die sich die Person am Ende selbst gibt – mit einer Begründung in eigenen Worten.',
  unterschied: 'Note aus dem Bogen minus eigene Note. Rot (+): Die Person gibt sich mindestens eine Note besser, als der Bogen ergibt. Grün (−): mindestens eine Note schlechter.',
  auffaellig: 'Hinweise, dass der Bogen vielleicht nicht sorgfältig ausgefüllt wurde: falsch beantwortete Kontrollfrage, widersprüchliche Antworten, fast immer dieselbe Antwort oder sehr schnelles Tippen. Ein guter Gesprächsanlass – kein Beweis.',
  doppelt: 'Gleicher Vorname in dieser Klasse – vielleicht hat sich jemand doppelt angemeldet (z. B. an einem zweiten Handy). Einen doppelten Eintrag löschen Sie in der Personenansicht unter „Person verwalten“.',
  gespraeche: 'Je Person eine halbe Seite mit beiden Noten, der Begründung und vier ausgewählten Antworten (Stärken / Darüber sprechen), unten eine Linie für die mündliche Note – zwei Personen pro A4-Seite. Es öffnet sich ein neuer Tab mit dem Druckfenster: Dort direkt drucken oder bei „Ziel“ „Als PDF speichern“ wählen. Personen ohne Bogen sind mit dabei (ohne Noten).',
  excel: 'Lädt eine Excel-Datei mit allen Personen herunter: Stand, beide Noten, Begründung, Auffälligkeiten und Teilnoten – z. B. zum Aufheben oder für die Notenliste.',
  vonHand: 'Für SuS, die den Bogen nicht ausgefüllt haben – dann sind sie beim Drucken der Gesprächsbögen trotzdem dabei. Meldet sich die Person später mit genau diesem Namen am Handy an, übernimmt sie den Eintrag.',
  items: 'Vier Antworten aus dem Bogen für das Gespräch – dieselben stehen auf dem Gesprächsbogen. Stärken sind sehr günstige Antworten, „Darüber sprechen“ sehr ungünstige. Gibt sich die Person mindestens eine Note besser, als der Bogen ergibt, stehen hier 1 Stärke und 3 Gesprächsanlässe; gibt sie sich eine schlechtere Note, 3 Stärken und 1 Gesprächsanlass; sonst je 2. Bevorzugt werden Fragen, die besonders viel über die mündliche Note sagen (z. B. wie oft sich jemand meldet), und nie zwei aus demselben Bereich.',
  teilnote: 'Note je Kriterium. Daraus ergibt sich mit der Gewichtung (in Klammern) die Note aus dem Bogen.',
  freigeben: 'Die Antworten bleiben, aber eigene Note und Begründung werden gelöscht. Die Person kann dann Antworten ändern und neu abschicken – z. B. wenn sie sich vertippt hat.',
  loeschen: 'Entfernt die Person mit ihrem Bogen endgültig – z. B. bei einer doppelten Anmeldung.',
  test: 'Zeigt genau, was Ihre SuS sehen – mit Ihrem Namen und Ihren Klassen. Es wird nichts gespeichert, Sie können also beliebig ausprobieren.',
  handzettel: 'Eine A4-Seite pro Klasse mit beiden QR-Codes und einer kurzen Anleitung für die SuS. Die Frist tragen Sie von Hand ein.',
  fbLink: 'Über diesen Link geben Ihnen die SuS eine anonyme Rückmeldung zu Ihrem Unterricht. Pro Handy und Klasse ist eine Rückmeldung möglich. Sie sehen sie unter „Rückmeldungen an mich“.',
  susLink: 'Über diesen Link füllen die SuS den Bogen aus. Am einfachsten über den Handzettel oder den QR-Code am Beamer.',
  annahme: 'Solange eingeschaltet, können die SuS Bögen ausfüllen und abschicken. Ausschalten, wenn alle fertig sind – dann kann niemand mehr etwas ändern. Sie können jederzeit wieder einschalten.',
  arbeitshaltung: 'Sechs zusätzliche Fragen (z. B. Pünktlichkeit, Unterlagen dabei). Sie zählen nicht zur Note und stehen in der Personenansicht unter „Alle Antworten“.',
  runde: 'Name des aktuellen Durchgangs, z. B. „1. Halbjahr 2026/27“. Er steht auf dem Handzettel und auf dem Gesprächsbogen.',
  klassen: 'Umbenennen behält die Personen. Wenn Sie eine Klasse entfernen, werden ihre Personen, Bögen und Rückmeldungen gelöscht.',
  gewichtung: 'Wie stark jedes Kriterium in die Note aus dem Bogen eingeht. Gilt für Bögen, die ab jetzt abgeschlossen werden.',
  pin: 'Mit der PIN melden Sie sich an. Wenn Sie sie vergessen, kann Herr Klawitter sie zurücksetzen.',
  neueRunde: 'Für das nächste Halbjahr: Alle Bögen und Rückmeldungen werden gelöscht, Klassen und Einstellungen bleiben. Drucken Sie vorher die Gesprächsbögen oder laden Sie die Excel-Datei herunter.',
  kontrolle: 'In der Rückmeldung steckt eine Frage mit eindeutiger Antwort. Wer sie falsch beantwortet, hat vielleicht nicht genau gelesen. Diese Rückmeldungen sind trotzdem mitgezählt.'
};

function hilfe(text) {
  const box = el('span', { class: 'hilfe-text', role: 'tooltip', hidden: true }, text);
  const knopf = el('button', { type: 'button', class: 'hilfe', 'aria-label': 'Erklärung anzeigen', 'aria-expanded': 'false', onclick: (ev) => {
    ev.preventDefault(); ev.stopPropagation();
    const oeffnen = box.hidden;
    hilfenSchliessen();
    if (!oeffnen) return;
    box.hidden = false;
    knopf.setAttribute('aria-expanded', 'true');
    box.classList.toggle('rechts', knopf.getBoundingClientRect().left > window.innerWidth - 330);
  } }, '?');
  return el('span', { class: 'hilfe-wrap' }, knopf, box);
}
function hilfenSchliessen() {
  document.querySelectorAll('.hilfe-text:not([hidden])').forEach((b) => { b.hidden = true; b.previousSibling.setAttribute('aria-expanded', 'false'); });
}
document.addEventListener('click', (ev) => { if (!ev.target.closest('.hilfe-wrap')) hilfenSchliessen(); });
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') return hilfenSchliessen();
  // Personenansicht: mit den Pfeiltasten zur vorherigen/nächsten Person
  if (ansicht !== 'person' || ev.altKey || ev.ctrlKey || ev.metaKey || ev.target.closest('input, textarea, select')) return;
  if (ev.key === 'ArrowLeft') blaettern(-1);
  if (ev.key === 'ArrowRight') blaettern(1);
});

/* ---------- Checkliste „Erste Schritte“ ---------- */
async function schrittErledigt(id, wert = true) {
  if (!alles || !!(alles.einst.schritte || {})[id] === wert) return;
  alles.einst.schritte = { ...(alles.einst.schritte || {}), [id]: wert };
  if (ansicht === 'uebersicht') render();
  const r = await lk('einstellungen', { schritte: { [id]: wert } });
  if (r.ok) alles.einst = r.einst;
}

function ersteSchritte() {
  const e = alles.einst, s = e.schritte || {};
  const zuSus = () => { ansicht = 'sus'; render(); };
  const liste = [
    { fertig: e.klassen.length > 0, titel: 'Klassen eintragen', text: 'Die SuS tippen später ihre Klasse an.',
      aktion: el('button', { class: 'zweit', onclick: () => { ansicht = 'einst'; render(); } }, 'Klassen eintragen') },
    { fertig: !!s.test, id: 'test', titel: 'Testansicht ausprobieren', text: 'So sieht der Bogen für Ihre SuS aus. Es wird nichts gespeichert.',
      aktion: el('a', { class: 'knopf zweit', href: susUrl() + '?test', target: '_blank', onclick: () => schrittErledigt('test') }, 'Testansicht öffnen') },
    { fertig: !!s.handzettel, id: 'handzettel', titel: 'Handzettel austeilen oder QR-Code zeigen', text: 'Die SuS füllen den Bogen am besten zu Hause aus (ca. 12 Minuten).',
      aktion: el('button', { class: 'zweit', onclick: zuSus }, 'Handzettel und QR-Code') },
    { fertig: alles.personen.some((p) => p.status === 'abgeschickt'), titel: 'Auf die Bögen warten', text: 'Abgeschickte Bögen erscheinen hier in der Übersicht – eine Karte pro Person.' },
    { fertig: !!s.gespraech, id: 'gespraech', titel: 'Gesprächsbögen drucken und Notengespräche führen', text: 'Je Person eine halbe Seite. Die mündliche Note tragen Sie von Hand ein.',
      aktion: e.klassen.length ? el('button', { class: 'zweit', onclick: () => drucken({ klasse: klasseId }) }, 'Gesprächsbögen als PDF') : null }
  ];
  const erledigt = liste.filter((x) => x.fertig).length;
  if (s.aus || erledigt === liste.length) return null;
  const naechster = liste.findIndex((x) => !x.fertig);
  return el('div', { class: 'karte blau schritte' },
    el('div', { class: 'reihe', style: 'justify-content:space-between' },
      el('h2', {}, 'Erste Schritte ', el('span', { class: 'klein' }, `${erledigt} von ${liste.length} erledigt`)),
      el('button', { class: 'leise', onclick: () => schrittErledigt('aus') }, 'Checkliste ausblenden')),
    el('ol', { class: 'schritt-liste' }, ...liste.map((x, i) => el('li', { class: 'schritt' + (x.fertig ? ' fertig' : i === naechster ? ' jetzt' : '') },
      el('span', { class: 'schritt-nr', 'aria-label': x.fertig ? 'erledigt' : `Schritt ${i + 1}` }, x.fertig ? '✓' : String(i + 1)),
      el('div', {}, el('strong', {}, x.titel), el('div', { class: 'klein' }, x.text)),
      x.fertig ? (x.id ? el('button', { class: 'leise', onclick: () => schrittErledigt(x.id, false) }, 'rückgängig') : el('span'))
        : el('div', { class: 'reihe' }, x.aktion || null, x.id ? el('button', { class: 'leise', onclick: () => schrittErledigt(x.id) }, 'erledigt') : null)))));
}

// Bereich wurde von der Verwaltung angelegt (oder die PIN zurückgesetzt): zum Ändern der PIN auffordern
function pinHinweis() {
  if (!alles.lehrkraft.pinVonVerwaltung) return null;
  return el('div', { class: 'karte gelb reihe', style: 'justify-content:space-between' },
    el('span', {}, el('strong', {}, 'Ihre PIN hat Herr Klawitter für Sie festgelegt. '), 'Bitte ändern Sie sie in eine eigene PIN – das dauert nur einen Moment.'),
    el('button', { class: 'zweit', onclick: () => {
      ansicht = 'einst'; render();
      const f = app.querySelector('input[data-pin=alt]');
      if (f) { f.scrollIntoView({ block: 'center' }); f.focus(); }
    } }, 'PIN ändern'));
}

/* ---------- Übersicht: eine Karte pro Person ---------- */
function standText(p) {
  if (p.status === 'neu') return el('span', { class: 'chip' }, p.geraet ? 'angemeldet' : 'nicht begonnen');
  if (p.status === 'abgeschickt') return el('span', { class: 'chip ok' }, '✓ abgeschickt');
  if (p.status === 'ergebnis') return el('span', { class: 'chip halb' }, 'eigene Note fehlt');
  return el('span', { class: 'chip halb' }, `angefangen ${p.beantwortet}/${p.gesamt}`);
}
const diffKlasse = (a, b) => {
  if (a === null || a === undefined || b === null || b === undefined) return '';
  const d = Math.round((a - b) * 10) / 10;
  return d >= 1 ? 'pos' : d <= -1 ? 'neg' : '';
};

function personKarte(p, { klasseName, doppelt }) {
  const hatDiff = p.selbst !== null && p.eigene !== null;
  const leerText = p.status === 'neu' ? (p.geraet ? 'Angemeldet, noch nichts ausgefüllt.' : p.vonLk ? 'Von Ihnen eingetragen, noch kein Bogen.' : 'Noch nicht begonnen.')
    : p.status === 'offen' ? 'Der Bogen ist noch nicht fertig.' : p.status === 'ergebnis' ? 'Eigene Note und Begründung fehlen noch.' : 'Ohne Begründung abgeschickt.';
  const fuss = [
    hatDiff ? el('span', { class: diffKlasse(p.selbst, p.eigene) }, 'Unterschied ', diffText(p.selbst, p.eigene)) : null,
    p.warnungen ? el('span', { class: 'warn' }, `⚠ ${p.warnungen} auffällig`) : null,
    doppelt ? el('span', { class: 'warn' }, '⚠ gleicher Vorname') : null
  ].filter(Boolean);
  return el('button', { type: 'button', class: 'pk' + (p.status === 'abgeschickt' ? '' : ' offen'), 'data-pid': p.pid, onclick: () => personOeffnen(p.pid, { modus: 'kurz' }) },
    el('span', { class: 'pk-kopf' }, el('span', { class: 'pk-name' }, p.name), klasseName ? el('span', { class: 'pk-klasse' }, klasseName) : null, standText(p)),
    el('span', { class: 'pk-noten' },
      el('span', { class: 'pk-note' }, el('span', { class: 'pk-l' }, 'aus dem Bogen'), el('span', { class: 'pk-w' }, note(p.selbst))),
      el('span', { class: 'pk-note' }, el('span', { class: 'pk-l' }, 'eigene Note'), el('span', { class: 'pk-w' }, note(p.eigene)))),
    p.begruendung ? el('span', { class: 'pk-begr' }, '„', p.begruendung, '“') : el('span', { class: 'pk-begr leer' }, leerText),
    fuss.length ? el('span', { class: 'pk-fuss' }, ...fuss) : null);
}

function uebersicht() {
  const kl = alles.einst.klassen;
  const schritte = ersteSchritte();
  if (!kl.length) {
    return zeige(kopfleiste(), pinHinweis(), schritte || el('div', { class: 'karte blau' }, el('h2', {}, 'Willkommen!'),
      el('p', {}, 'Tragen Sie zuerst unter „Einstellungen“ Ihre Klassen ein. Danach finden Sie unter „Für die SuS“ den Link, die QR-Codes und die Handzettel.'),
      el('button', { onclick: () => { ansicht = 'einst'; render(); } }, 'Zu den Einstellungen')));
  }
  const klassenReiter = el('div', { class: 'reiter' }, ...kl.map((k) => el('button', { 'aria-pressed': String(k.id === klasseId), onclick: () => { klasseId = k.id; render(); } },
    k.name, ' ', el('span', { class: 'klein', style: 'color:inherit' }, `(${alles.personen.filter((p) => p.klasse === k.id).length})`))),
  el('button', { 'aria-pressed': String(klasseId === 'alle'), onclick: () => { klasseId = 'alle'; render(); } }, 'Alle'));

  const inKlasse = alles.personen.filter((p) => klasseId === 'alle' || p.klasse === klasseId);
  const anzahl = { alle: inKlasse.length, fertig: inKlasse.filter((p) => p.status === 'abgeschickt').length };
  anzahl.offen = anzahl.alle - anzahl.fertig;
  let personen = filter === 'fertig' ? inKlasse.filter((p) => p.status === 'abgeschickt') : filter === 'offen' ? inKlasse.filter((p) => p.status !== 'abgeschickt') : inKlasse;
  const diff = (p) => (p.selbst !== null && p.eigene !== null ? Math.abs(p.selbst - p.eigene) : -1);
  if (sortierung === 'diff') personen = personen.slice().sort((a, b) => diff(b) - diff(a) || a.name.localeCompare(b.name, 'de'));
  if (sortierung === 'stand') {
    const rang = { abgeschickt: 0, ergebnis: 1, offen: 2, neu: 3 };
    personen = personen.slice().sort((a, b) => rang[a.status] - rang[b.status] || a.name.localeCompare(b.name, 'de'));
  }
  reihenfolge = personen.map((p) => p.pid);

  // gleicher Vorname in einer Klasse → vielleicht doppelt angemeldet
  const vornamen = new Map();
  for (const p of alles.personen) { const k = p.klasse + '|' + p.name.split(' ')[0].toLowerCase(); vornamen.set(k, (vornamen.get(k) || 0) + 1); }
  const klasseName = (id) => (kl.find((k) => k.id === id) || {}).name || '';

  const filterKnopf = (id, text) => el('button', { 'aria-pressed': String(filter === id), onclick: () => { filter = id; render(); } }, `${text} (${anzahl[id]})`);
  const sortWahl = el('select', { 'aria-label': 'Sortierung', onchange: (ev) => { sortierung = ev.target.value; render(); } },
    ...[['name', 'nach Name'], ['diff', 'größter Unterschied zuerst'], ['stand', 'nach Stand']].map(([w, t]) => el('option', { value: w, selected: sortierung === w }, 'Sortieren: ' + t)));

  const neuName = el('input', { type: 'text', placeholder: 'Vorname N.', style: 'max-width:180px' });
  const neuKlasse = el('select', {}, ...kl.map((k) => el('option', { value: k.id, selected: k.id === klasseId }, k.name)));
  const personNeu = el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, '+ Person von Hand eintragen'), hilfe(HILFE.vonHand)),
    el('div', { class: 'reihe', style: 'margin-top:10px' }, neuKlasse, neuName, el('button', { onclick: async () => {
      const r = await lk('person-neu', { klasse: neuKlasse.value, name: neuName.value });
      if (!r.ok) return fehlerAnzeigen(r);
      neuName.value = ''; await neuLaden(); render(); hinweisZeigen('Eingetragen.');
    } }, 'Eintragen')));

  const leer = !inKlasse.length ? 'In dieser Klasse hat sich noch niemand angemeldet. Den Link und die Handzettel finden Sie unter „Für die SuS“.'
    : filter === 'fertig' ? 'Noch niemand hat den Bogen abgeschickt.' : 'Alle haben den Bogen abgeschickt.';
  const wofuer = klasseId === 'alle' ? 'alle Klassen' : 'Klasse ' + klasseName(klasseId);
  const pdfKarte = inKlasse.length ? el('div', { class: 'pdf-karte' },
    el('div', { class: 'pdf-symbol', 'aria-hidden': 'true' }, '📄'),
    el('div', { class: 'pdf-text' },
      el('div', { class: 'pdf-titel' }, 'Gesprächsbögen für ', wofuer),
      el('div', { class: 'pdf-info' }, `${inKlasse.length} Person${inKlasse.length === 1 ? '' : 'en'} · ${Math.ceil(inKlasse.length / 2)} Seite${inKlasse.length > 2 ? 'n' : ''} A4 · ${anzahl.fertig} von ${inKlasse.length} abgeschickt`)),
    el('div', { class: 'pdf-aktion' },
      el('button', { class: 'pdf-knopf', onclick: () => drucken({ klasse: klasseId }) }, 'Als PDF speichern / drucken'),
      hilfe(HILFE.gespraeche))) : null;
  zeige(kopfleiste(),
    pinHinweis(),
    el('div', { class: 'werkzeug' }, klassenReiter),
    pdfKarte,
    schritte,
    el('div', { class: 'werkzeug' },
      el('div', { class: 'umschalter', role: 'group', 'aria-label': 'Filter' }, filterKnopf('alle', 'Alle'), filterKnopf('fertig', 'Abgeschickt'), filterKnopf('offen', 'Noch offen')),
      el('div', { class: 'reihe' }, sortWahl, el('span', {}, el('button', { class: 'zweit', onclick: excel }, '⬇ Excel'), hilfe(HILFE.excel)),
        el('button', { class: 'leise', onclick: async () => { await neuLaden(); render(); } }, 'aktualisieren'))),
    personen.length ? el('div', { class: 'legende-zeile' },
      el('span', {}, 'Karte anklicken: Kurzansicht und alle Antworten'),
      el('span', {}, 'Note aus dem Bogen', hilfe(HILFE.bogen)),
      el('span', {}, 'Eigene Note', hilfe(HILFE.eigene)),
      el('span', {}, 'Unterschied', hilfe(HILFE.unterschied)),
      el('span', {}, '⚠ auffällig', hilfe(HILFE.auffaellig)),
      el('span', {}, '⚠ gleicher Vorname', hilfe(HILFE.doppelt))) : null,
    personen.length ? el('div', { class: 'karten-raster' }, ...personen.map((p) => personKarte(p, {
      klasseName: klasseId === 'alle' ? klasseName(p.klasse) : '',
      doppelt: vornamen.get(p.klasse + '|' + p.name.split(' ')[0].toLowerCase()) > 1
    }))) : el('div', { class: 'karte' }, leer),
    personNeu);

  // Zurück aus der Personenansicht: zur zuletzt angesehenen Karte springen
  if (zuletztPid) {
    const k = app.querySelector(`.pk[data-pid="${CSS.escape(zuletztPid)}"]`);
    zuletztPid = null;
    if (k) { k.scrollIntoView({ block: 'center' }); k.focus({ preventScroll: true }); }
  }
}

async function excel() {
  const r = await lk('export');
  if (!r.ok) return fehlerAnzeigen(r);
  const kopf = ['Klasse', 'Name', 'Stand', 'Note aus dem Bogen', 'Eigene Note', 'Begründung der Person', 'Auffälligkeiten',
    ...r.kriterien.map((k) => `Teilnote ${k.kurz}`), 'Mündliche Note'];
  const status = { neu: 'nicht begonnen', offen: 'angefangen', ergebnis: 'eigene Note fehlt', abgeschickt: 'abgeschickt' };
  const zeilen = r.personen.map((p) => [p.klasse, p.name, status[p.status] || p.status, p.selbst, p.eigene, p.begruendung || '', p.warnungen || null,
    ...r.kriterien.map((k) => (p.kriterien ? p.kriterien[k.id] : null)), null]);
  const datum = new Date().toISOString().slice(0, 10);
  excelHerunterladen(`Muendliche_Mitarbeit_${alles.lehrkraft.slug}_${datum}.xlsx`, 'Übersicht', kopf, zeilen,
    `Mündliche Mitarbeit – ${alles.lehrkraft.lehrkraft} – ${r.runde} (Stand ${new Date().toLocaleDateString('de-DE')})`);
}

/* ---------- Person: Kurzansicht (wie der Gesprächsbogen) und alle Antworten ---------- */
async function personOeffnen(pid, { modus } = {}) {
  if (!pid) return;
  const r = await lk('person?pid=' + pid);
  if (!r.ok) return fehlerAnzeigen(r);
  if (modus) personModus = modus;
  person = r.person;
  personGeladen = Date.now();
  ansicht = 'person';
  render();
  window.scrollTo(0, 0);
}

function blaettern(schritt) {
  const i = reihenfolge.indexOf(person && person.pid);
  const ziel = reihenfolge[i + schritt];
  if (i >= 0 && ziel) personOeffnen(ziel);
}

function unterschiedSatz(a, b) {
  const d = Math.round((a - b) * 10) / 10;
  const z = Math.abs(d).toFixed(1).replace('.', ',');
  if (d === 0) return 'Eigene Note und Note aus dem Bogen stimmen überein.';
  return d > 0 ? `Die eigene Note ist ${z} besser als die Note aus dem Bogen.` : `Die eigene Note ist ${z} schlechter als die Note aus dem Bogen.`;
}

function kurzansicht(p) {
  const sus = p.sus;
  const bogen = sus.selbst ?? null;
  const notenBox = (titel, unter, wert, h) => el('div', { class: 'gbw-note' },
    el('span', { class: 'gbw-l' }, titel, h), el('span', { class: 'gbw-k' }, unter), el('span', { class: 'gbw-w' }, note(wert)));
  const stand = sus.status === 'offen' ? `Der Bogen ist noch nicht fertig (${sus.beantwortet} Fragen beantwortet).`
    : sus.status === 'ergebnis' ? 'Die Person hat die Note aus dem Bogen gesehen, aber noch keine eigene Note abgeschickt.' : '';
  return el('div', { class: 'gbw' },
    el('div', { class: 'gbw-noten' },
      notenBox('Note aus dem Fragebogen', 'errechnet aus den Antworten', bogen, hilfe(HILFE.bogen)),
      notenBox('Eigene Note', 'von der Person selbst gegeben', sus.eigene, hilfe(HILFE.eigene))),
    bogen !== null && sus.eigene !== null ? el('p', { class: 'gbw-diff' }, 'Unterschied ', el('strong', { class: diffKlasse(bogen, sus.eigene) }, diffText(bogen, sus.eigene)),
      ': ', unterschiedSatz(bogen, sus.eigene), hilfe(HILFE.unterschied)) : null,
    stand ? el('div', { class: 'gbw-stand' }, stand) : null,
    el('div', { class: 'gbw-begr' }, el('div', { class: 'gbw-l' }, 'Begründung der Person'),
      el('div', { class: 'gbw-text' + (sus.begruendung ? '' : ' leer') }, sus.begruendung || 'Keine Begründung.')),
    sus.items && sus.items.length ? el('div', { class: 'gbw-items' }, ...[['staerke', '▲ Stärken laut Bogen'], ['anlass', '▼ Darüber sprechen']].map(([art, titel], i) => {
      const liste = sus.items.filter((x) => x.art === art);
      return el('div', { class: 'gbw-spalte ' + art }, el('div', { class: 'gbw-l' }, titel, i === 1 ? hilfe(HILFE.items) : null),
        ...(liste.length ? liste.map((x) => el('div', { class: 'gbw-item' }, el('div', { class: 'klein' }, x.id, ' · ', x.frage), el('div', { class: 'gbw-antwort' }, x.antwort)))
          : [el('div', { class: 'klein' }, '–')]));
    })) : null,
    sus.warnungen.length ? el('div', { class: 'gbw-warn' }, el('strong', {}, '⚠ Beim Ausfüllen aufgefallen'), hilfe(HILFE.auffaellig),
      el('ul', {}, ...sus.warnungen.map((w) => el('li', {}, w)))) : null);
}

function alleAntworten(p) {
  const sus = p.sus;
  const teile = [
    el('p', { class: 'klein' }, 'Note aus dem Bogen ', el('strong', {}, note(sus.selbst ?? sus.auswertung.note)), ' · Eigene Note ', el('strong', {}, note(sus.eigene)),
      sus.warnungen.length ? el('span', { class: 'warn' }, ` · ⚠ ${sus.warnungen.length} auffällig (siehe Kurzansicht)`) : null),
    el('h2', {}, 'Teilnoten', hilfe(HILFE.teilnote)),
    el('div', { class: 'teilnoten' }, ...kat.kriterien.map((k) => el('div', { class: 'teilnote' },
      el('div', { class: 'tn-l' }, k.name, ` (${alles.einst.gewichte[k.id]} %)`), el('div', { class: 'tn-w' }, note(sus.auswertung.kriterienNoten[k.id]))))),
    el('h2', {}, 'Antworten der Person'),
    el('p', { class: 'klein' }, 'Die Fragen stehen hier so, wie die Person sie gesehen hat. In der App waren sie gemischt.')];
  for (const k of kat.kriterien) {
    const tb = el('tbody', {}, ...kat.fragen.filter((x) => x.krit === k.id).map((f) => el('tr', {},
      el('td', { style: 'width:62%' }, el('span', { class: 'klein' }, f.id + ' '), mitName(f.text, vorname(p.name))),
      el('td', {}, antwortText(kat, f, sus.antworten[f.id], p.name)))));
    teile.push(el('div', { class: 'krit-kopf' }, el('span', {}, k.name, ' ', el('span', { class: 'klein' }, `(${alles.einst.gewichte[k.id]} %)`)),
      el('span', { class: 'klein' }, `Teilnote: ${note(sus.auswertung.kriterienNoten[k.id])}`)), el('table', { class: 'tab' }, tb));
  }
  if (Object.keys(p.ah.sus).length) {
    teile.push(el('div', { class: 'krit-kopf' }, el('span', {}, 'Arbeitshaltung (ohne Note)')),
      el('table', { class: 'tab' }, el('tbody', {}, ...kat.arbeitshaltung.map((f) => el('tr', {},
        el('td', { style: 'width:62%' }, el('span', { class: 'klein' }, f.id + ' '), mitName(f.text, vorname(p.name))),
        el('td', {}, antwortText(kat, f, p.ah.sus[f.id], p.name)))))));
  }
  return teile;
}

function verwalten(p) {
  const kl = alles.einst.klassen;
  const sus = p.sus;
  return el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Person verwalten')),
    el('div', { class: 'reihe', style: 'margin-top:10px' },
      el('button', { class: 'zweit', onclick: async () => {
        const n = prompt('Neuer Name:', p.name);
        if (n === null || !n.trim()) return;
        const r = await lk('person-aendern', { pid: p.pid, name: n });
        if (!r.ok) return fehlerAnzeigen(r);
        personOeffnen(p.pid);
      } }, 'Namen ändern'),
      el('select', { 'aria-label': 'Klasse ändern', onchange: async (ev) => {
        const r = await lk('person-aendern', { pid: p.pid, klasse: ev.target.value });
        if (!r.ok) return fehlerAnzeigen(r);
        personOeffnen(p.pid); hinweisZeigen('Klasse geändert.');
      } }, ...kl.map((k) => el('option', { value: k.id, selected: k.id === p.klasseId }, 'Klasse: ' + k.name))),
      sus && sus.status !== 'offen' ? el('span', {}, el('button', { class: 'zweit', onclick: async () => {
        if (!confirm('Bogen wieder freigeben? Die Antworten bleiben, aber die eigene Note und die Begründung werden gelöscht. Die Person kann dann Antworten ändern und neu abschicken.')) return;
        const r = await lk('freigeben', { pid: p.pid });
        if (!r.ok) return fehlerAnzeigen(r);
        personOeffnen(p.pid);
      } }, 'Bogen wieder freigeben'), hilfe(HILFE.freigeben)) : null,
      el('span', {}, el('button', { class: 'gefahr', onclick: async () => {
        if (!confirm(`${p.name} mit dem Bogen löschen? Das lässt sich nicht rückgängig machen.`)) return;
        const r = await lk('person-loeschen', { pid: p.pid });
        if (!r.ok) return fehlerAnzeigen(r);
        reihenfolge = reihenfolge.filter((x) => x !== p.pid);
        await neuLaden(); ansicht = 'uebersicht'; render();
      } }, 'Person löschen'), hilfe(HILFE.loeschen))));
}

function personAnsicht() {
  const p = person;
  const sus = p.sus;
  const zurueck = async () => { zuletztPid = p.pid; await neuLaden(); ansicht = 'uebersicht'; render(); };
  const i = reihenfolge.indexOf(p.pid);
  const kopf = el('div', { class: 'pkopf' },
    el('button', { class: 'zweit', onclick: zurueck }, '← Übersicht'),
    el('h1', {}, p.name, ' ', el('span', { class: 'pk-klasse' }, p.klasse)),
    i >= 0 && reihenfolge.length > 1 ? el('div', { class: 'reihe', role: 'group', 'aria-label': 'Blättern' },
      el('button', { class: 'zweit', disabled: i === 0, onclick: () => blaettern(-1), title: 'Pfeiltaste links' }, '‹ vorherige'),
      el('span', { class: 'klein' }, `${i + 1} von ${reihenfolge.length}`),
      el('button', { class: 'zweit', disabled: i === reihenfolge.length - 1, onclick: () => blaettern(1), title: 'Pfeiltaste rechts' }, 'nächste ›')) : null,
    el('button', { class: 'pdf-knopf klein-knopf', onclick: () => drucken({ pid: p.pid }) }, '📄 Gesprächsbogen als PDF / drucken'));
  const modusKnopf = (id, text) => el('button', { 'aria-pressed': String(personModus === id), onclick: () => { personModus = id; render(); } }, text);
  const zeile = el('div', { class: 'werkzeug' },
    sus ? el('div', { class: 'umschalter', role: 'group', 'aria-label': 'Ansicht' }, modusKnopf('kurz', 'Kurzansicht'), modusKnopf('alle', 'Alle Antworten')) : el('span'),
    el('span', { class: 'klein' }, 'Stand: ', new Date(personGeladen).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), ' ',
      el('button', { class: 'leise', onclick: () => personOeffnen(p.pid) }, 'neu laden')));

  const teile = [kopfleiste(), kopf, zeile];
  if (!sus) {
    teile.push(el('div', { class: 'karte' }, p.geraet ? 'Hat sich angemeldet, aber noch nichts ausgefüllt.' : p.vonLk ? 'Von Ihnen eingetragen – die Person hat noch keinen Bogen ausgefüllt.' : 'Hat noch nichts ausgefüllt.'));
  } else if (personModus === 'alle') {
    teile.push(...alleAntworten(p));
  } else {
    teile.push(kurzansicht(p));
    if (sus.rueckmeldung && kat.rueckmeldung) {
      const rm = sus.rueckmeldung, t = (id, art) => el('li', {}, kat.rueckmeldung[id] ? kat.rueckmeldung[id][art] : id);
      teile.push(el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Stärken und Tipps, die die Person in der App gesehen hat')),
        rm.staerken.length ? el('div', {}, el('p', {}, rm.basis === 'ansatz' ? 'Darauf können Sie aufbauen:' : 'Das machen Sie schon gut:'), el('ul', {}, ...rm.staerken.map((id) => t(id, 'staerke')))) : el('p', {}, '(keine Stärke ausgewählt)'),
        rm.tipps.length ? el('div', {}, el('p', {}, 'Das können Sie als Nächstes ausprobieren:'), el('ul', {}, ...rm.tipps.map((id) => t(id, 'tipp')))) : el('p', {}, 'Weiter so! (kein Tipp nötig)')));
    }
    teile.push(el('p', {}, el('button', { class: 'zweit', onclick: () => { personModus = 'alle'; render(); window.scrollTo(0, 0); } }, 'Alle Antworten anzeigen →')));
  }
  teile.push(verwalten(p));
  zeige(...teile);
}

/* ---------- Für die SuS: Links, QR-Codes, Handzettel, Testansicht ---------- */
function fuerSus() {
  const kl = alles.einst.klassen;
  const kopieren = (t) => el('button', { class: 'zweit', onclick: async () => {
    try { await navigator.clipboard.writeText(t); hinweisZeigen('Kopiert.'); } catch (e) { prompt('Zum Kopieren:', t); }
  } }, 'Link kopieren');
  zeige(kopfleiste(), el('h1', {}, 'Für die SuS'),
    !alles.einst.annahme ? el('div', { class: 'karte gelb' }, 'Zurzeit sind die Bögen geschlossen – die SuS können nichts ausfüllen. Unter „Einstellungen“ wieder öffnen.') : null,
    el('div', { class: 'raster2' },
      el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Selbsteinschätzung', hilfe(HILFE.susLink)),
        el('p', {}, el('a', { href: susUrl(), target: '_blank' }, susUrl())), qr(susUrl()), el('div', { class: 'reihe', style: 'margin-top:8px' }, kopieren(susUrl()))),
      el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Rückmeldung an Sie (anonym)', hilfe(HILFE.fbLink)),
        el('p', {}, el('a', { href: fbUrl(), target: '_blank' }, fbUrl())), qr(fbUrl()), el('div', { class: 'reihe', style: 'margin-top:8px' }, kopieren(fbUrl())))),
    el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Handzettel zum Austeilen (je Klasse eine Seite A4)', hilfe(HILFE.handzettel)),
      el('p', { class: 'klein' }, 'Mit beiden QR-Codes und einer kurzen Anleitung für die SuS. Öffnet sich in einem neuen Fenster → „Drucken / Als PDF speichern“.'),
      kl.length ? el('div', { class: 'reihe' }, ...kl.map((k) => el('button', { onclick: () => drucken({ art: 'handzettel', klasse: k.id }) }, 'Handzettel ' + k.name)),
        kl.length > 1 ? el('button', { class: 'zweit', onclick: () => drucken({ art: 'handzettel' }) }, 'Alle Klassen') : null)
        : el('p', {}, 'Tragen Sie zuerst unter „Einstellungen“ Ihre Klassen ein.')),
    el('div', { class: 'karte blau' }, el('h2', { style: 'margin-top:0' }, 'Selbst ausprobieren', hilfe(HILFE.test)),
      el('p', {}, 'In der Testansicht sehen Sie genau, was Ihre SuS sehen – mit Ihrem Namen und Ihren Klassen. Es wird nichts gespeichert.'),
      el('div', { class: 'reihe' }, el('a', { class: 'knopf', href: susUrl() + '?test', target: '_blank', onclick: () => schrittErledigt('test') }, 'Testansicht öffnen'),
        el('a', { class: 'knopf zweit', href: fbUrl() + '?test', target: '_blank' }, 'Rückmeldung testen'))),
    el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'So läuft es ab'),
      el('ol', {},
        el('li', {}, 'Handzettel austeilen oder QR-Code zeigen. Die SuS füllen den Bogen am besten zu Hause aus (ca. 12 Minuten).'),
        el('li', {}, 'Die SuS tippen ihre Klasse an und tragen ihren Vornamen ein (bei gleichem Vornamen mit Anfangsbuchstaben des Nachnamens).'),
        el('li', {}, 'Am Ende sehen sie die Note aus dem Bogen, geben sich selbst eine Note mit Begründung und schicken ab.'),
        el('li', {}, 'Unter „Übersicht“ oben „Als PDF speichern / drucken“: je Person eine halbe Seite mit beiden Noten, der Begründung und vier Antworten als Gesprächsanlass.'),
        el('li', {}, 'Notengespräch führen und die mündliche Note von Hand auf dem Gesprächsbogen eintragen.'),
        el('li', {}, 'Wenn alle fertig sind: unter „Einstellungen“ die Bögen schließen. Für das nächste Halbjahr: „Neue Runde starten“.'))));
}

/* ---------- Einstellungen ---------- */
function einstellungen() {
  const e = alles.einst;
  const teile = [kopfleiste(), el('h1', {}, 'Einstellungen')];

  // Annahme, Arbeitshaltung, Runde
  const annahme = el('input', { type: 'checkbox', checked: e.annahme });
  const ah = el('input', { type: 'checkbox', checked: e.arbeitshaltung });
  const runde = el('input', { type: 'text', value: e.runde.name, style: 'max-width:280px' });
  teile.push(el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Bögen'),
    el('p', {}, el('label', {}, annahme, ' ', el('strong', {}, 'Bögen und Rückmeldungen annehmen'), hilfe(HILFE.annahme))),
    el('p', {}, el('label', {}, ah, ' ', el('strong', {}, 'Fragen zur Arbeitshaltung stellen'), el('span', { class: 'klein' }, ' (zählen nicht zur Note)'), hilfe(HILFE.arbeitshaltung))),
    el('label', { class: 'feld' }, 'Bezeichnung der Runde', hilfe(HILFE.runde)), runde,
    el('div', { style: 'margin-top:10px' }, el('button', { onclick: async () => {
      const r = await lk('einstellungen', { annahme: annahme.checked, arbeitshaltung: ah.checked, rundeName: runde.value });
      if (!r.ok) return fehlerAnzeigen(r);
      await neuLaden(); hinweisZeigen('Gespeichert.'); render();
    } }, 'Speichern'))));

  // Klassen
  const klassen = e.klassen.map((k) => ({ ...k }));
  const kBox = el('div');
  const kZeichnen = () => {
    leeren(kBox);
    klassen.forEach((k, i) => {
      const anzahl = alles.personen.filter((p) => p.klasse === k.id).length;
      kBox.append(el('div', { class: 'reihe', style: 'margin:6px 0' },
        el('input', { type: 'text', value: k.name, maxlength: 20, style: 'width:160px', oninput: (ev) => { k.name = ev.target.value; } }),
        k.id ? el('span', { class: 'klein' }, `${anzahl} Person(en)`) : el('span', { class: 'klein' }, 'neu'),
        el('button', { class: 'leise', onclick: () => { klassen.splice(i, 1); kZeichnen(); } }, 'entfernen')));
    });
  };
  kZeichnen();
  teile.push(el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Klassen', hilfe(HILFE.klassen)), kBox,
    el('div', { class: 'reihe', style: 'margin-top:10px' },
      el('button', { class: 'zweit', onclick: () => { klassen.push({ name: '' }); kZeichnen(); kBox.querySelector('div:last-child input').focus(); } }, '+ Klasse'),
      el('button', { onclick: async () => {
        const liste = klassen.filter((k) => k.name.trim()).map((k) => ({ id: k.id, name: k.name.trim() }));
        const weg = e.klassen.filter((k) => !liste.some((x) => x.id === k.id));
        const betroffen = alles.personen.filter((p) => weg.some((k) => k.id === p.klasse)).length;
        if (weg.length && !confirm(`Entfernen: ${weg.map((k) => k.name).join(', ')}. Dabei werden ${betroffen} Person(en) mit ihren Bögen und die Rückmeldungen dieser Klasse(n) gelöscht. Fortfahren?`)) return;
        const r = await lk('klassen', { klassen: liste });
        if (!r.ok) return hinweisZeigen(r.klasse !== undefined ? `Klassenname ungültig oder doppelt: „${r.klasse}“` : 'Das hat nicht geklappt.', 4000);
        await neuLaden(); hinweisZeigen('Klassen gespeichert.'); render();
      } }, 'Klassen speichern')),
    el('p', { class: 'klein' }, 'Umbenennen behält die Personen. Die SuS sehen die Klassen in dieser Reihenfolge; Klassen mit „BFP1“, „BFP2“ usw. werden nach Ausbildungsjahr gruppiert.')));

  // Name und PIN
  let anrede = alles.lehrkraft.anrede;
  const anredeBox = el('div', { class: 'sprachen' }, ...[['Frau', 'Frau'], ['Herr', 'Herr'], ['', 'nur Name']].map(([w, t]) => {
    const b = el('button', { type: 'button', 'aria-pressed': String(w === anrede), onclick: () => {
      anrede = w; anredeBox.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    } }, t);
    return b;
  }));
  const name = el('input', { type: 'text', value: alles.lehrkraft.name, maxlength: 50, style: 'max-width:300px' });
  const pinAlt = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, style: 'max-width:120px', 'data-pin': 'alt' });
  const pinNeu = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, style: 'max-width:120px' });
  teile.push(el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Ihr Name und Ihre PIN', hilfe(HILFE.pin)),
    el('div', { class: 'raster2' },
      el('div', {}, el('label', { class: 'feld' }, 'Anrede'), anredeBox, el('label', { class: 'feld' }, 'Name'), name,
        el('div', { style: 'margin-top:10px' }, el('button', { onclick: async () => {
          const r = await lk('profil', { anrede, name: name.value });
          if (!r.ok) return fehlerAnzeigen(r);
          await neuLaden(); hinweisZeigen('Gespeichert.'); render();
        } }, 'Name speichern')),
        el('p', { class: 'klein' }, `Ihre Adresse bleibt gleich: ${location.host}/${alles.lehrkraft.slug}`)),
      el('div', {}, el('label', { class: 'feld' }, 'Bisherige PIN'), pinAlt, el('label', { class: 'feld' }, 'Neue PIN (4 Ziffern)'), pinNeu,
        el('div', { style: 'margin-top:10px' }, el('button', { class: 'zweit', onclick: async () => {
          const r = await lk('pin', { alt: pinAlt.value, neu: pinNeu.value });
          if (!r.ok) return r.grund === 'ungueltig' ? hinweisZeigen('Die neue PIN muss aus genau 4 Ziffern bestehen.', 3500) : fehlerAnzeigen(r);
          pinAlt.value = ''; pinNeu.value = ''; hinweisZeigen('PIN geändert.');
          if (alles.lehrkraft.pinVonVerwaltung) { await neuLaden(); render(); }
        } }, 'PIN ändern'))))));

  // Erweitert: Gewichtung
  const gew = {};
  const summe = el('strong');
  const summeZeigen = () => { summe.textContent = Object.values(gew).reduce((s, f) => s + (Number(f.value) || 0), 0) + ' %'; };
  const gewBox = el('table', { class: 'tab', style: 'max-width:520px' }, el('tbody', {}, ...kat.kriterien.map((k) => {
    gew[k.id] = el('input', { type: 'number', min: 0, max: 100, step: 1, value: e.gewichte[k.id], style: 'width:80px', oninput: summeZeigen });
    return el('tr', {}, el('td', {}, k.name), el('td', { class: 'zahl' }, gew[k.id], ' %'));
  }), el('tr', {}, el('td', {}, el('strong', {}, 'Summe')), el('td', { class: 'zahl' }, summe))));
  summeZeigen();
  teile.push(el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Erweitert: Gewichtung der Kriterien'), hilfe(HILFE.gewichtung)),
    el('p', { class: 'klein' }, 'Standard: Qualität 45 % (Richtigkeit, Tiefe, Ausdruck je 15 %), Aktivität 35 %, Zuhören 10 %, Arbeitsphasen 10 %. Muss nicht 100 ergeben – gerechnet wird mit den Anteilen. Gilt für Bögen, die ab jetzt abgeschlossen werden.'),
    gewBox,
    el('div', { class: 'reihe', style: 'margin-top:10px' },
      el('button', { onclick: async () => {
        const r = await lk('einstellungen', { gewichte: Object.fromEntries(Object.entries(gew).map(([k, f]) => [k, Number(f.value)])) });
        if (!r.ok) return fehlerAnzeigen(r);
        await neuLaden(); hinweisZeigen('Gewichtung gespeichert.'); render();
      } }, 'Gewichtung speichern'),
      el('button', { class: 'zweit', onclick: async () => {
        const r = await lk('einstellungen', { gewichteStandard: true });
        if (!r.ok) return fehlerAnzeigen(r);
        await neuLaden(); hinweisZeigen('Standard wiederhergestellt.'); render();
      } }, 'Standard wiederherstellen'))));

  // Neue Runde
  const nRunde = el('input', { type: 'text', placeholder: 'z. B. 2. Halbjahr 2026/27', style: 'max-width:280px' });
  teile.push(el('details', { class: 'karte rot' }, el('summary', {}, el('strong', {}, 'Neue Runde starten (z. B. nächstes Halbjahr)'), hilfe(HILFE.neueRunde)),
    el('p', {}, 'Löscht alle Bögen und die Rückmeldungen an Sie. Ihre Klassen und Einstellungen bleiben. Drucken Sie vorher die Gesprächsbögen oder laden Sie die Excel-Datei herunter, wenn Sie etwas aufheben möchten.'),
    el('label', { class: 'feld' }, 'Bezeichnung der neuen Runde'), nRunde,
    el('div', { style: 'margin-top:10px' }, el('button', { class: 'gefahr', onclick: async () => {
      const t = prompt('Zum Bestätigen bitte NEU eintippen:');
      if (t === null) return;
      if (t.trim().toUpperCase() !== 'NEU') return hinweisZeigen('Nicht bestätigt – nichts gelöscht.');
      const r = await lk('runde-neu', { name: nRunde.value });
      if (!r.ok) return fehlerAnzeigen(r);
      await neuLaden(); ansicht = 'uebersicht'; render(); hinweisZeigen('Neue Runde gestartet.');
    } }, 'Alles löschen und neue Runde starten'))));
  if ((e.schritte || {}).aus) {
    teile.push(el('p', {}, el('button', { class: 'leise', onclick: async () => { await schrittErledigt('aus', false); ansicht = 'uebersicht'; render(); } },
      'Checkliste „Erste Schritte“ wieder einblenden')));
  }
  teile.push(el('p', { class: 'klein' }, 'Datenschutz: Gespeichert werden Klasse, Vorname (ggf. mit Anfangsbuchstaben), die Antworten, die eigene Note und die Begründung. Die Rückmeldungen an Sie sind anonym (ohne Name und Uhrzeit). Wird Ihr Bereich etwa 6 Monate nicht genutzt, werden alle SuS-Daten automatisch gelöscht.'));
  zeige(...teile);
}

/* ---------- Rückmeldungen an die Lehrkraft ---------- */
async function feedbackAnsicht() {
  zeige(kopfleiste(), el('p', { class: 'laden' }, 'Wird geladen …'));
  const r = await lk('feedback');
  if (!r.ok) return fehlerAnzeigen(r);
  const lkText = (t) => String(t).replace(/\{LehrkraftDativ\}/g, r.lehrkraftDativ).replace(/\{Lehrkraft\}/g, r.lehrkraft);
  const teile = [kopfleiste(), el('h1', {}, 'Rückmeldungen an Sie (anonym)'),
    el('p', { class: 'klein' }, 'Jede Rückmeldung ist sofort sichtbar. Name und Uhrzeit werden nicht gespeichert; die Texte stehen in zufälliger Reihenfolge. ',
      el('button', { class: 'leise', onclick: feedbackAnsicht }, 'aktualisieren'))];
  if (!r.eintraege.length) teile.push(el('div', { class: 'karte' }, 'Noch keine Rückmeldungen. Den Link und QR-Code für die SuS finden Sie unter „Für die SuS“.'));
  const FARBEN = ['#b3261e', '#e07b39', '#c9b458', '#6aa86f', '#1f7a4d'];
  for (const e of r.eintraege) {
    const karte = el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, e.klasse, ' ', el('span', { class: 'klein' }, `(${e.n} Rückmeldung${e.n === 1 ? '' : 'en'})`)));
    const tb = el('tbody');
    const gezeigteNach = new Set();
    for (const f of r.fragen.filter((x) => !x.kontrolle)) {
      const z = e.zaehler[f.id] || {};
      const n = f.opt ? f.opt.length : 5;
      const werte = Array.from({ length: n }, (_, i) => z[String(i)] || 0);
      const summe = werte.reduce((a, b) => a + b, 0);
      const extra = z.x || 0;
      const farben = f.opt ? (f.id === 'F7' ? ['#c9b458', '#e6d99a', '#1f7a4d', '#e6d99a', '#c9b458'] : ['#1f7a4d', '#c9b458', '#e07b39', '#b3261e'])
        : (f.pol === -1 ? FARBEN.slice().reverse() : FARBEN);
      const balken = el('div', { class: 'verteilung' }, ...werte.map((w, i) => (w ? el('div', { style: `width:${w / Math.max(1, summe) * 100}%;background:${farben[i]}`,
        title: `${f.opt ? f.opt[i] : kat.skalen.zust[i]}: ${w}` }, String(w)) : null)));
      const mittel = !f.opt && summe ? werte.reduce((s, w, i) => s + w * i, 0) / summe : null;
      tb.append(el('tr', {}, el('td', {}, lkText(f.text), f.pol === -1 ? el('div', { class: 'klein' }, 'umgepolt: wenig Zustimmung ist gut') : null),
        el('td', {}, balken, f.opt ? el('div', { class: 'klein' }, f.opt.map((o, i) => `${o}: ${werte[i]}`).join(' · ')) : null),
        el('td', { class: 'zahl' }, mittel !== null ? `Ø ${(mittel + 1).toFixed(1).replace('.', ',')} / 5` : '', extra ? el('div', { class: 'klein' }, `„${f.extra}“: ${extra}`) : null)));
      for (const nf of f.nach || []) {
        if (gezeigteNach.has(nf.id)) continue;
        gezeigteNach.add(nf.id);
        const nz = (e.nach || {})[nf.id] || { gefragt: 0, z: {}, texte: [] };
        const posten = nf.opt.map((t, i) => ({ t: lkText(t), c: nz.z[i] || 0 })).sort((x, y) => y.c - x.c);
        const eltern = r.fragen.filter((g) => (g.nach || []).some((m) => m.id === nf.id));
        const werteText = (g) => (g.nach.find((m) => m.id === nf.id).bei).map((i) => `„${(g.opt || kat.skalen.zust)[i]}“`).join(', ');
        const ausloeser = eltern.length > 1
          ? eltern.map((g) => { const t = lkText(g.text); return `${werteText(g)} bei „${t.length > 45 ? t.slice(0, 44) + '…' : t}“`; }).join(' oder ')
          : werteText(f);
        tb.append(el('tr', { class: 'nachfrage' }, el('td', { colspan: '3' },
          el('div', {}, el('strong', {}, '↳ Nachgefragt: '), lkText(nf.text),
            el('span', { class: 'klein' }, ` – an alle mit ${ausloeser}: ${nz.gefragt} Person(en), mehrere Antworten möglich`)),
          nz.gefragt ? el('div', { class: 'gruende' }, ...posten.map((x) => el('div', { class: 'grund' + (x.c ? '' : ' null') },
            el('span', { class: 'grund-zahl' }, String(x.c)),
            el('span', { class: 'grund-spur' }, el('span', { style: `width:${x.c / nz.gefragt * 100}%` })),
            el('span', {}, x.t)))) : el('p', { class: 'klein' }, 'Niemand musste nachgefragt werden.'),
          nf.frei && nz.texte && nz.texte.length ? el('div', {}, el('strong', { class: 'klein' }, ((t) => t + (/[?:]$/.test(t) ? '' : ':'))(lkText(nf.frei).replace(/\s*\(freiwillig\):?\s*$/, ''))), el('ul', {}, ...nz.texte.map((t) => el('li', {}, t)))) : null)));
      }
    }
    const noten = Object.entries(e.noten || {});
    const nAnz = noten.reduce((s, [, c]) => s + c, 0);
    const nMittel = nAnz ? noten.reduce((s, [k, c]) => s + Number(k) * c, 0) / nAnz : null;
    karte.append(el('table', { class: 'tab' }, el('thead', {}, el('tr', {}, el('th', {}, 'Frage'), el('th', {}, 'Verteilung (links: trifft gar nicht zu … rechts: trifft voll zu)'), el('th', { class: 'zahl' }, 'Mittel'))), tb),
      el('p', {}, el('strong', {}, 'Note für Sie: '), nMittel !== null ? `Ø ${note(nMittel)} (aus ${nAnz} Noten)` : '–'),
      e.kontrolleFalsch ? el('p', { class: 'klein' }, `${e.kontrolleFalsch} Rückmeldung(en) mit falsch beantworteter Kontrollfrage (sind mitgezählt).`, hilfe(HILFE.kontrolle)) : null,
      el('div', { class: 'raster2' },
        el('div', {}, el('h3', {}, 'Das soll so bleiben'), e.bleiben.length ? el('ul', {}, ...e.bleiben.map((t) => el('li', {}, t))) : el('p', { class: 'klein' }, '–')),
        el('div', {}, el('h3', {}, 'Das sollte sich ändern'), e.aendern.length ? el('ul', {}, ...e.aendern.map((t) => el('li', {}, t))) : el('p', { class: 'klein' }, '–'))));
    teile.push(karte);
  }
  zeige(...teile);
}

start();
