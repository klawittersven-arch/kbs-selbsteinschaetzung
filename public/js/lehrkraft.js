/* Lehrkraft-Seite: Anmelden (Schulpasswort + eigene PIN) oder eigenen Bereich anlegen; danach Übersicht je Klasse,
 * eigener Bogen je Person, Links/QR-Codes/Handzettel für die SuS, anonyme Rückmeldungen, Einstellungen. */
import { api, el, leeren, note, hinweisZeigen } from './gemeinsam.js';
import { SKALEN_KURZ, mitName, vorname, token, tokenSetzen, lk, diffText } from './lk-gemeinsam.js';
import { excelHerunterladen } from './xlsx.js';

const app = document.getElementById('app');
let alles = null;          // Antwort von lk/alles (lehrkraft, einst, personen)
let kat = null;            // Katalog (Lehrkraft-Fassung)
let ansicht = 'uebersicht';
let klasseId = null;
let sortierung = 'name';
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
    ansicht = 'sus';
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

function drucken(art, { pid, klasse } = {}) {
  const q = new URLSearchParams({ art });
  if (pid) q.set('pid', pid);
  if (klasse && klasse !== 'alle') q.set('klasse', klasse);
  window.open('/lehrkraft/druck.html?' + q.toString(), '_blank');
}

/* ---------- Übersicht ---------- */
function standText(p) {
  if (p.status === 'neu') return el('span', { class: 'chip' }, p.geraet ? 'angemeldet' : 'nicht begonnen');
  if (p.status === 'abgeschickt') return el('span', { class: 'chip ok' }, '✓ abgeschickt');
  if (p.status === 'ergebnis') return el('span', { class: 'chip halb' }, 'eigene Note fehlt');
  return el('span', { class: 'chip halb' }, `angefangen ${p.beantwortet}/${p.gesamt}`);
}

function uebersicht() {
  const kl = alles.einst.klassen;
  if (!kl.length) {
    return zeige(kopfleiste(), el('div', { class: 'karte blau' }, el('h2', {}, 'Willkommen!'),
      el('p', {}, 'Tragen Sie zuerst unter „Einstellungen“ Ihre Klassen ein. Danach finden Sie unter „Für die SuS“ den Link, die QR-Codes und die Handzettel.'),
      el('button', { onclick: () => { ansicht = 'einst'; render(); } }, 'Zu den Einstellungen')));
  }
  const klassenReiter = el('div', { class: 'reiter' }, ...kl.map((k) => el('button', { 'aria-pressed': String(k.id === klasseId), onclick: () => { klasseId = k.id; render(); } },
    k.name, ' ', el('span', { class: 'klein', style: 'color:inherit' }, `(${alles.personen.filter((p) => p.klasse === k.id).length})`))),
  el('button', { 'aria-pressed': String(klasseId === 'alle'), onclick: () => { klasseId = 'alle'; render(); } }, 'Alle'));
  let personen = alles.personen.filter((p) => klasseId === 'alle' || p.klasse === klasseId);
  const diff = (p) => (p.lehrkraft !== null && p.eigene !== null ? Math.abs(p.lehrkraft - p.eigene) : -1);
  if (sortierung === 'diff') personen = personen.slice().sort((a, b) => diff(b) - diff(a));
  const fertig = personen.filter((p) => p.status === 'abgeschickt').length;
  const begonnen = personen.filter((p) => p.status !== 'neu').length;
  // gleicher Vorname in einer Klasse → vielleicht doppelt angemeldet
  const vornamen = new Map();
  for (const p of alles.personen) { const k = p.klasse + '|' + p.name.split(' ')[0].toLowerCase(); vornamen.set(k, (vornamen.get(k) || 0) + 1); }
  const klasseName = (id) => (kl.find((k) => k.id === id) || {}).name || '';

  const tbody = el('tbody');
  for (const p of personen) {
    const d = p.lehrkraft !== null && p.eigene !== null ? Math.round((p.lehrkraft - p.eigene) * 10) / 10 : null;
    const doppelt = vornamen.get(p.klasse + '|' + p.name.split(' ')[0].toLowerCase()) > 1;
    tbody.append(el('tr', { class: 'neueperson' },
      el('td', {}, el('strong', {}, p.name), klasseId === 'alle' ? el('div', { class: 'klein' }, klasseName(p.klasse)) : null,
        p.vonLk && !p.geraet ? el('div', { class: 'klein' }, 'von Ihnen eingetragen') : null,
        doppelt ? el('div', { class: 'klein warn', title: 'Gleicher Vorname in dieser Klasse – vielleicht hat sich jemand doppelt angemeldet (z. B. an einem zweiten Handy).' }, '⚠ gleicher Vorname') : null),
      el('td', {}, standText(p)),
      el('td', { class: 'zahl' }, note(p.selbst)),
      el('td', { class: 'zahl' }, note(p.eigene)),
      el('td', { class: 'zahl' }, p.lehrkraft !== null ? note(p.lehrkraft) : '–', p.lkBeantwortet ? el('div', { class: 'klein' }, `${p.lkBeantwortet}/${alles.gesamtFragen}`) : null),
      el('td', { class: 'zahl' + (d !== null && d >= 1 ? ' pos' : d !== null && d <= -1 ? ' neg' : '') }, d !== null ? diffText(p.lehrkraft, p.eigene) : ''),
      el('td', { class: 'zahl warn' }, p.warnungen ? '⚠ ' + p.warnungen : ''),
      el('td', {}, el('div', { class: 'reihe' },
        el('button', { onclick: () => personOeffnen(p.pid) }, 'Öffnen / bewerten'),
        el('button', { class: 'zweit', onclick: () => drucken('gespraech', { pid: p.pid }) }, 'Gesprächsbogen'),
        el('button', { class: 'zweit', onclick: () => drucken('ergebnis', { pid: p.pid }) }, 'Ergebnisblatt')))));
    if (p.begruendung) {
      tbody.append(el('tr', { class: 'begruendung' }, el('td', { colspan: 8 },
        el('span', { class: 'begr-titel' }, `💬 Begründung zur eigenen Note (${note(p.eigene)}): `), p.begruendung)));
    }
  }
  const tabelle = el('table', { class: 'tab' }, el('thead', {}, el('tr', {},
    el('th', {}, 'Name'), el('th', {}, 'Stand'), el('th', { class: 'zahl' }, 'Selbst­einschätzung'),
    el('th', { class: 'zahl' }, 'Eigene Note'), el('th', { class: 'zahl' }, 'Ihre Einschätzung'),
    el('th', { class: 'zahl', title: 'Ihre Einschätzung minus eigene Note: + heißt, die Person sieht sich besser als Sie' }, 'Abweichung'),
    el('th', { class: 'zahl' }, 'Auffällig'), el('th', {}, ''))), tbody);

  const neuName = el('input', { type: 'text', placeholder: 'Vorname N.', style: 'max-width:180px' });
  const neuKlasse = el('select', {}, ...kl.map((k) => el('option', { value: k.id, selected: k.id === klasseId }, k.name)));
  const personNeu = el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, '+ Person von Hand eintragen')),
    el('p', { class: 'klein' }, 'Z. B. für SuS, die den Bogen nicht ausgefüllt haben – Sie können trotzdem Ihre Einschätzung eintragen. Meldet sich die Person später mit genau diesem Namen am Handy an, übernimmt sie den Eintrag.'),
    el('div', { class: 'reihe' }, neuKlasse, neuName, el('button', { onclick: async () => {
      const r = await lk('person-neu', { klasse: neuKlasse.value, name: neuName.value });
      if (!r.ok) return fehlerAnzeigen(r);
      neuName.value = ''; await neuLaden(); render(); hinweisZeigen('Eingetragen.');
    } }, 'Eintragen')));

  zeige(kopfleiste(),
    el('div', { class: 'reihe', style: 'justify-content:space-between' }, klassenReiter,
      el('div', { class: 'reihe' },
        el('button', { class: 'zweit', onclick: () => drucken('gespraech', { klasse: klasseId }) }, 'Alle Gesprächsbögen'),
        el('button', { class: 'zweit', onclick: () => drucken('ergebnis', { klasse: klasseId }) }, 'Alle Ergebnisblätter'),
        el('button', { class: 'zweit', onclick: excel }, '⬇ Excel'))),
    el('p', {}, `${personen.length} Personen · ${begonnen} begonnen · ${fertig} abgeschickt`,
      ' · ', el('button', { class: 'leise', onclick: () => { sortierung = sortierung === 'name' ? 'diff' : 'name'; render(); } },
        sortierung === 'name' ? 'nach Abweichung sortieren' : 'nach Name sortieren'),
      ' · ', el('button', { class: 'leise', onclick: async () => { await neuLaden(); render(); } }, 'aktualisieren')),
    personen.length ? tabelle : el('div', { class: 'karte' }, 'In dieser Klasse hat sich noch niemand angemeldet. Den Link und die Handzettel finden Sie unter „Für die SuS“.'),
    el('p', { class: 'klein' }, 'Abweichung = Ihre Einschätzung minus eigene Note der Person. Rot (+): Die Person sieht sich mindestens eine Note besser als Sie. Grün (−): Sie sieht sich schlechter.'),
    personNeu);
}

async function excel() {
  const r = await lk('export');
  if (!r.ok) return fehlerAnzeigen(r);
  const kopf = ['Klasse', 'Name', 'Stand', 'Selbsteinschätzung (Bogen)', 'Eigene Note', 'Ihre Einschätzung (Bogen)', 'Abweichung', 'Auffälligkeiten', 'Begründung der Person',
    ...r.kriterien.flatMap((k) => [`${k.kurz}: Person`, `${k.kurz}: Lehrkraft`])];
  const status = { neu: 'nicht begonnen', offen: 'angefangen', ergebnis: 'eigene Note fehlt', abgeschickt: 'abgeschickt' };
  const zeilen = r.personen.map((p) => [p.klasse, p.name, status[p.status] || p.status, p.selbst, p.eigene, p.lehrkraft,
    p.lehrkraft !== null && p.eigene !== null ? Math.round((p.lehrkraft - p.eigene) * 10) / 10 : null, p.warnungen || null, p.begruendung || '',
    ...r.kriterien.flatMap((k) => [p.kriterienSus ? p.kriterienSus[k.id] : null, p.kriterienLk ? p.kriterienLk[k.id] : null])]);
  const datum = new Date().toISOString().slice(0, 10);
  excelHerunterladen(`Muendliche_Mitarbeit_${alles.lehrkraft.slug}_${datum}.xlsx`, 'Übersicht', kopf, zeilen,
    `Mündliche Mitarbeit – ${alles.lehrkraft.lehrkraft} – ${r.runde} (Stand ${new Date().toLocaleDateString('de-DE')})`);
}

/* ---------- Person ---------- */
async function personOeffnen(pid) {
  const r = await lk('person?pid=' + pid);
  if (!r.ok) return fehlerAnzeigen(r);
  person = r.person;
  personGeladen = Date.now();
  ansicht = 'person';
  render();
  window.scrollTo(0, 0);
}

async function bewerten(daten) {
  const y = window.scrollY;
  const r = await lk('bewerten', { pid: person.pid, ...daten });
  if (!r.ok) return fehlerAnzeigen(r);
  person = r.person;
  render();
  window.scrollTo(0, y);
}

function segmente(f, susW, lkW, beiKlick, mitNb = true) {
  const vor = vorname(person.name);
  const opts = f.opt ? f.opt.map((t, w) => ({ w, t: mitName(t, vor) })) : SKALEN_KURZ[f.typ].map((t, w) => ({ w, t }));
  if (f.extra) opts.push({ w: 'x', t: mitName(f.extra, vor) });
  if (mitNb) opts.push({ w: 'nb', t: 'kann ich nicht beurteilen', nb: true });
  return el('div', { class: 'segmente' }, ...opts.map((o) => el('button', {
    type: 'button', class: [o.nb ? 'nb' : '', lkW === o.w ? 'lkwahl' : '', susW === o.w ? 'suswahl' : ''].join(' ').trim(),
    title: susW === o.w ? 'Antwort der Person' : '', onclick: () => beiKlick(lkW === o.w ? null : o.w)
  }, o.t)));
}

function personAnsicht() {
  const p = person;
  const kl = alles.einst.klassen;
  const zurueck = async () => { await neuLaden(); ansicht = 'uebersicht'; render(); };
  const kopf = el('div', {},
    el('div', { class: 'reihe' }, el('button', { class: 'zweit', onclick: zurueck }, '← Übersicht'),
      el('h1', { style: 'margin:0' }, p.name, ' ', el('span', { class: 'klein' }, p.klasse))),
    el('p', { class: 'klein' }, p.sus ? '' : (p.geraet ? 'Hat sich angemeldet, aber noch nichts ausgefüllt. ' : 'Hat noch nichts ausgefüllt. '),
      'Stand: ', new Date(personGeladen).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }), ' ',
      el('button', { class: 'leise', onclick: () => personOeffnen(p.pid) }, 'neu laden')));
  const aktionen = el('div', { class: 'reihe' },
    el('button', { class: 'zweit', onclick: () => drucken('gespraech', { pid: p.pid }) }, 'Gesprächsbogen drucken'),
    el('button', { class: 'zweit', onclick: () => drucken('ergebnis', { pid: p.pid }) }, 'Ergebnisblatt drucken'));

  const sus = p.sus, lkb = p.lk;
  const lkNote = lkb ? lkb.auswertung.note : null;
  const zusammen = el('div', { class: 'zusammen' },
    el('div', { class: 'karte' }, el('div', { class: 'klein' }, 'Selbsteinschätzung (Bogen)'), el('div', { class: 'wert' }, sus ? note(sus.selbst ?? sus.auswertung.note) : '–'),
      sus && sus.status === 'offen' ? el('div', { class: 'klein' }, `noch offen: ${sus.beantwortet} beantwortet`) : null),
    el('div', { class: 'karte' }, el('div', { class: 'klein' }, 'Eigene Note der Person'), el('div', { class: 'wert' }, sus ? note(sus.eigene) : '–')),
    el('div', { class: 'karte blau' }, el('div', { class: 'klein' }, 'Ihre Einschätzung (Bogen)'), el('div', { class: 'wert' }, note(lkNote)),
      el('div', { class: 'klein' }, `${Object.keys(p.lkAntworten || {}).length} von ${kat.fragen.length} beantwortet`)),
    el('div', { class: 'karte' }, el('div', { class: 'klein' }, 'Abweichung'), el('div', { class: 'wert' }, sus && lkNote !== null && sus.eigene !== null ? diffText(lkNote, sus.eigene) : '–')));

  const teile = [kopfleiste(), kopf, zusammen];
  if (sus && sus.begruendung) teile.push(el('div', { class: 'karte' }, el('strong', {}, 'Begründung der Person: '), sus.begruendung));
  if (sus && sus.warnungen.length) teile.push(el('div', { class: 'karte gelb' }, el('strong', {}, '⚠ Auffälligkeiten'), el('ul', {}, ...sus.warnungen.map((w) => el('li', {}, w)))));
  if (sus && sus.rueckmeldung && kat.rueckmeldung) {
    const rm = sus.rueckmeldung, t = (id, art) => el('li', {}, kat.rueckmeldung[id] ? kat.rueckmeldung[id][art] : id);
    teile.push(el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Rückmeldung, die die Person in der App gesehen hat')),
      rm.staerken.length ? el('div', {}, el('p', {}, rm.basis === 'ansatz' ? 'Darauf können Sie aufbauen:' : 'Das machen Sie schon gut:'), el('ul', {}, ...rm.staerken.map((id) => t(id, 'staerke')))) : el('p', {}, '(keine Stärke ausgewählt)'),
      rm.tipps.length ? el('div', {}, el('p', {}, 'Das können Sie als Nächstes ausprobieren:'), el('ul', {}, ...rm.tipps.map((id) => t(id, 'tipp')))) : el('p', {}, 'Weiter so! (kein Tipp nötig)')));
  }
  const verwalten = el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Person verwalten')),
    el('div', { class: 'reihe' },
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
      sus && sus.status !== 'offen' ? el('button', { class: 'zweit', onclick: async () => {
        if (!confirm('Bogen wieder freigeben? Die Antworten bleiben, aber die eigene Note und die Begründung werden gelöscht. Die Person kann dann Antworten ändern und neu abschicken.')) return;
        const r = await lk('freigeben', { pid: p.pid });
        if (!r.ok) return fehlerAnzeigen(r);
        personOeffnen(p.pid);
      } }, 'Bogen wieder freigeben') : null,
      el('button', { class: 'gefahr', onclick: async () => {
        if (!confirm(`${p.name} mit Bogen und Ihrer Einschätzung löschen? Das lässt sich nicht rückgängig machen.`)) return;
        const r = await lk('person-loeschen', { pid: p.pid });
        if (!r.ok) return fehlerAnzeigen(r);
        zurueck();
      } }, 'Person löschen')),
    el('p', { class: 'klein' }, 'Löschen z. B., wenn sich jemand doppelt angemeldet hat.'));
  teile.push(verwalten);
  if (!sus) teile.push(el('div', { class: 'karte' }, 'Die Person hat den Bogen noch nicht begonnen. Sie können trotzdem schon Ihre Einschätzung eintragen.'));
  teile.push(el('div', { class: 'legende' }, el('span', { class: 'l1' }, 'Ihre Antwort'), el('span', { class: 'l2' }, 'Antwort der Person (SuS)'),
    el('span', { class: 'l3' }, 'mindestens 2 Punkte Unterschied')), el('p', { class: 'klein' }, 'Ein Klick speichert sofort. Nochmal klicken nimmt die Antwort zurück.'));

  for (const k of kat.kriterien) {
    const sNote = sus ? sus.auswertung.kriterienNoten[k.id] : null;
    const lNote = lkb ? lkb.auswertung.kriterienNoten[k.id] : null;
    teile.push(el('div', { class: 'krit-kopf' }, el('span', {}, k.name, ' ', el('span', { class: 'klein' }, `(${alles.einst.gewichte[k.id]} %)`)),
      el('span', { class: 'klein' }, `Person: ${note(sNote)} · Sie: ${note(lNote)}`)));
    for (const f of kat.fragen.filter((x) => x.krit === k.id)) {
      const susW = sus ? sus.antworten[f.id] : undefined;
      const lkW = (p.lkAntworten || {})[f.id];
      const pk = p.punkte[f.id];
      const ab = pk && pk.sus !== null && pk.lk !== null && Math.abs(pk.sus - pk.lk) >= 2;
      teile.push(el('div', { class: 'bewertung' + (ab ? ' abweichung' : '') },
        el('div', { class: 'ft' }, el('span', { class: 'id' }, f.id), mitName(f.text, vorname(p.name))),
        segmente(f, susW, lkW, (w) => bewerten({ antworten: { [f.id]: w } }))));
    }
  }
  if (alles.einst.arbeitshaltung || Object.keys(p.ah.sus).length || Object.keys(p.ah.lk).length) {
    teile.push(el('div', { class: 'krit-kopf' }, el('span', {}, 'Arbeitshaltung (ohne Note)'),
      el('span', { class: 'klein' }, p.ah.susFertig ? 'Person: ausgefüllt' : 'Person: noch nicht ausgefüllt')));
    for (const f of kat.arbeitshaltung) {
      const susW = p.ah.sus[f.id], lkW = p.ah.lk[f.id];
      const schlecht = (w) => Number.isInteger(w) && (f.gut === -1 ? w >= 3 : w <= 1);
      teile.push(el('div', { class: 'bewertung' + (schlecht(susW) || schlecht(lkW) ? ' abweichung' : '') },
        el('div', { class: 'ft' }, el('span', { class: 'id' }, f.id), mitName(f.text, vorname(p.name))),
        segmente(f, susW, lkW, (w) => bewerten({ ah: { [f.id]: w } }))));
    }
  }
  teile.push(el('div', { style: 'margin-top:18px' }, aktionen));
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
      el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Selbsteinschätzung'),
        el('p', {}, el('a', { href: susUrl(), target: '_blank' }, susUrl())), qr(susUrl()), el('div', { class: 'reihe', style: 'margin-top:8px' }, kopieren(susUrl()))),
      el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Rückmeldung an Sie (anonym)'),
        el('p', {}, el('a', { href: fbUrl(), target: '_blank' }, fbUrl())), qr(fbUrl()), el('div', { class: 'reihe', style: 'margin-top:8px' }, kopieren(fbUrl())))),
    el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Handzettel zum Austeilen (je Klasse eine Seite A4)'),
      el('p', { class: 'klein' }, 'Mit beiden QR-Codes und einer kurzen Anleitung für die SuS. Öffnet sich in einem neuen Fenster → „Drucken / Als PDF speichern“.'),
      kl.length ? el('div', { class: 'reihe' }, ...kl.map((k) => el('button', { onclick: () => drucken('handzettel', { klasse: k.id }) }, 'Handzettel ' + k.name)),
        kl.length > 1 ? el('button', { class: 'zweit', onclick: () => drucken('handzettel', {}) }, 'Alle Klassen') : null)
        : el('p', {}, 'Tragen Sie zuerst unter „Einstellungen“ Ihre Klassen ein.')),
    el('div', { class: 'karte blau' }, el('h2', { style: 'margin-top:0' }, 'Selbst ausprobieren'),
      el('p', {}, 'In der Testansicht sehen Sie genau, was Ihre SuS sehen – mit Ihrem Namen und Ihren Klassen. Es wird nichts gespeichert.'),
      el('div', { class: 'reihe' }, el('a', { class: 'knopf', href: susUrl() + '?test', target: '_blank' }, 'Testansicht öffnen'),
        el('a', { class: 'knopf zweit', href: fbUrl() + '?test', target: '_blank' }, 'Rückmeldung testen'))),
    el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'So läuft es ab'),
      el('ol', {},
        el('li', {}, 'Handzettel austeilen oder QR-Code zeigen. Die SuS füllen den Bogen am besten zu Hause aus (ca. 12 Minuten).'),
        el('li', {}, 'Die SuS tippen ihre Klasse an und tragen ihren Vornamen ein (bei gleichem Vornamen mit Anfangsbuchstaben des Nachnamens).'),
        el('li', {}, 'Am Ende sehen sie ihre Selbsteinschätzung, tragen eine eigene Note ein und schicken ab.'),
        el('li', {}, 'Sie füllen unter „Übersicht“ → „Öffnen / bewerten“ denselben Bogen für jede Person aus.'),
        el('li', {}, 'Gesprächsbogen drucken und das Notengespräch führen. Das Ergebnisblatt können Sie den SuS mitgeben.'),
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
    el('p', {}, el('label', {}, annahme, ' ', el('strong', {}, 'Bögen und Rückmeldungen annehmen'), el('span', { class: 'klein' }, ' – ausschalten, wenn alle fertig sind; die SuS können dann nichts mehr ändern'))),
    el('p', {}, el('label', {}, ah, ' ', el('strong', {}, 'Fragen zur Arbeitshaltung stellen'), el('span', { class: 'klein' }, ' (Zuspätkommen, Unterlagen, Sitzhaltung … – zählen nicht zur Note)'))),
    el('label', { class: 'feld' }, 'Bezeichnung der Runde (steht auf Handzettel, Gesprächsbogen und Ergebnisblatt)'), runde,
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
  teile.push(el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Klassen'), kBox,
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
  const pinAlt = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, style: 'max-width:120px' });
  const pinNeu = el('input', { type: 'password', inputmode: 'numeric', maxlength: 4, style: 'max-width:120px' });
  teile.push(el('div', { class: 'karte' }, el('h2', { style: 'margin-top:0' }, 'Ihr Name und Ihre PIN'),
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
  teile.push(el('details', { class: 'karte' }, el('summary', {}, el('strong', {}, 'Erweitert: Gewichtung der Kriterien')),
    el('p', { class: 'klein' }, 'Standard: Qualität 45 % (Richtigkeit, Tiefe, Ausdruck je 15 %), Aktivität 35 %, Zuhören 10 %, Arbeitsphasen 10 %. Muss nicht 100 ergeben – gerechnet wird mit den Anteilen. Gilt für Ihre Einschätzung und für Bögen, die ab jetzt abgeschlossen werden.'),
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
  teile.push(el('details', { class: 'karte rot' }, el('summary', {}, el('strong', {}, 'Neue Runde starten (z. B. nächstes Halbjahr)')),
    el('p', {}, 'Löscht alle Bögen, Ihre Einschätzungen und die Rückmeldungen an Sie. Ihre Klassen und Einstellungen bleiben. Drucken Sie vorher die Gesprächsbögen oder laden Sie die Excel-Datei herunter, wenn Sie etwas aufheben möchten.'),
    el('label', { class: 'feld' }, 'Bezeichnung der neuen Runde'), nRunde,
    el('div', { style: 'margin-top:10px' }, el('button', { class: 'gefahr', onclick: async () => {
      const t = prompt('Zum Bestätigen bitte NEU eintippen:');
      if (t === null) return;
      if (t.trim().toUpperCase() !== 'NEU') return hinweisZeigen('Nicht bestätigt – nichts gelöscht.');
      const r = await lk('runde-neu', { name: nRunde.value });
      if (!r.ok) return fehlerAnzeigen(r);
      await neuLaden(); ansicht = 'uebersicht'; render(); hinweisZeigen('Neue Runde gestartet.');
    } }, 'Alles löschen und neue Runde starten'))));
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
      e.kontrolleFalsch ? el('p', { class: 'klein' }, `${e.kontrolleFalsch} Rückmeldung(en) mit falsch beantworteter Kontrollfrage (sind mitgezählt).`) : null,
      el('div', { class: 'raster2' },
        el('div', {}, el('h3', {}, 'Das soll so bleiben'), e.bleiben.length ? el('ul', {}, ...e.bleiben.map((t) => el('li', {}, t))) : el('p', { class: 'klein' }, '–')),
        el('div', {}, el('h3', {}, 'Das sollte sich ändern'), e.aendern.length ? el('ul', {}, ...e.aendern.map((t) => el('li', {}, t))) : el('p', { class: 'klein' }, '–'))));
    teile.push(karte);
  }
  zeige(...teile);
}

start();
