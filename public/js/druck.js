/* Druckansichten (im Browser „Drucken → Als PDF speichern“)
 *   art=gespraech   Gesprächsbogen für die Lehrkraft: je Person eine halbe Seite (zwei pro A4-Seite) mit Note aus dem
 *                   Bogen, eigener Note, Begründung, vier ausgewählten Antworten (Stärken / Darüber sprechen, Auswahl
 *                   auf dem Server: gespraechsItems im Katalog) und einer Linie für die mündliche Note
 *   art=handzettel  Handzettel für die SuS (je Klasse eine Seite) mit QR-Codes
 *   pid=…  eine Person · klasse=…  alle Personen einer Klasse (ohne: alle Klassen)
 */
import { api, el, leeren, note } from './gemeinsam.js';
import { token, lk } from './lk-gemeinsam.js';

const app = document.getElementById('app');
const leiste = document.getElementById('leiste');
const q = new URLSearchParams(location.search);
const art = q.get('art') === 'handzettel' ? 'handzettel' : 'gespraech';

async function start() {
  if (art === 'handzettel' && q.get('verwaltung')) return handzettel();
  if (!token()) {
    leeren(app).append(el('div', { class: 'karte', style: 'max-width:420px;margin:30px auto' }, 'Bitte zuerst im ', el('a', { href: '/lehrkraft/' }, 'Lehrkraft-Bereich'), ' anmelden.'));
    return;
  }
  if (art === 'handzettel') return handzettel();
  const r = q.get('pid') ? await lk(`person?pid=${encodeURIComponent(q.get('pid'))}`) : await lk(`klasse-voll?klasse=${encodeURIComponent(q.get('klasse') || '')}`);
  if (!r.ok) { leeren(app).append(el('p', { class: 'fehler' }, r.status === 401 ? 'Anmeldung abgelaufen – bitte im Lehrkraft-Bereich neu anmelden.' : 'Daten konnten nicht geladen werden.')); return; }
  const personen = r.personen || [r.person];
  document.title = 'Gesprächsbogen – ' + (personen.length === 1 ? personen[0].name : personen.length + ' Personen');
  document.body.classList.add('gespraech-druck');
  leiste.classList.add('druck-leiste');
  leiste.append(el('button', { class: 'pdf-knopf', onclick: () => window.print() }, '📄 Als PDF speichern / drucken'),
    el('span', {}, `${personen.length} Person(en) auf ${Math.ceil(personen.length / 2)} Seite(n) A4.`, el('br'),
      el('span', { class: 'klein' }, 'Im Druckfenster bei „Ziel“ „Als PDF speichern“ wählen – oder direkt den Drucker. Ränder „Standard“, Skalierung 100 %.')));
  leeren(app);
  if (!personen.length) { app.append(el('p', {}, 'Keine Personen vorhanden.')); return; }
  for (let i = 0; i < personen.length; i += 2) {
    app.append(el('div', { class: 'gb-seite' }, gespraechsbogen(personen[i], r), personen[i + 1] ? gespraechsbogen(personen[i + 1], r) : el('div', { class: 'gb gb-leer' })));
  }
  begruendungenEinpassen();
  druckfensterOeffnen();
}

// Aus der Lehrkraft-Seite geöffnet (?drucken=1): Druckfenster sofort öffnen, sobald Schrift und Bilder geladen sind
async function druckfensterOeffnen() {
  if (q.get('drucken') !== '1') return;
  try { await document.fonts.ready; } catch (e) { /* egal */ }
  setTimeout(() => window.print(), 250);
}

// Lange Begründungen schrittweise kleiner setzen (bis 7 pt), damit sie ins Feld passen; was dann noch fehlt, endet mit „…“
function begruendungenEinpassen() {
  for (const box of app.querySelectorAll('.gb-begr')) {
    const t = box.querySelector('.gb-text');
    if (t.classList.contains('leer')) continue;
    let pt = 10;
    while (box.scrollHeight > box.clientHeight + 1 && pt > 7.5) { pt -= 0.5; t.style.fontSize = pt + 'pt'; t.style.lineHeight = '1.25'; }
    if (box.scrollHeight > box.clientHeight + 1) {
      t.classList.add('gekuerzt');
      const voll = t.textContent;
      let lo = 0, hi = voll.length;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; t.textContent = voll.slice(0, m) + ' … (vollständig in der App)'; if (box.scrollHeight > box.clientHeight + 1) hi = m - 1; else lo = m; }
      t.textContent = voll.slice(0, lo) + ' … (vollständig in der App)';
    }
  }
}

const STATUS = { offen: 'Bogen angefangen, aber nicht abgeschickt', ergebnis: 'Bogen ausgefüllt, eigene Note fehlt noch', abgeschickt: '' };

/* ---------- Gesprächsbogen: eine halbe Seite pro Person ---------- */
function gespraechsbogen(p, d) {
  const s = p.sus;
  const selbst = s ? (s.selbst ?? null) : null;
  const eigene = s ? s.eigene : null;
  const begr = s && s.begruendung ? s.begruendung : '';
  const status = !s ? (p.geraet ? 'Angemeldet, aber noch nichts ausgefüllt' : 'Hat den Bogen nicht ausgefüllt') : STATUS[s.status] || '';
  const items = s && s.items ? s.items : [];
  const spalte = (art, titel) => {
    const liste = items.filter((x) => x.art === art);
    return el('div', { class: 'gb-spalte ' + art }, el('div', { class: 'gb-sp-titel' }, titel),
      ...(liste.length ? liste.map((x) => el('div', { class: 'gb-item' }, el('div', { class: 'gb-frage' }, x.frage), el('div', { class: 'gb-antwort' }, x.antwort)))
        : [el('div', { class: 'gb-frage' }, '–')]));
  };
  return el('section', { class: 'gb' },
    el('div', { class: 'gb-kopf' },
      el('div', {}, el('div', { class: 'gb-titel' }, 'Gesprächsbogen mündliche Mitarbeit'), el('div', { class: 'gb-name' }, p.name)),
      el('div', { class: 'gb-meta' }, el('div', { class: 'gb-klasse' }, p.klasse), el('div', {}, d.lehrkraft), el('div', {}, d.runde))),
    el('div', { class: 'gb-noten' },
      el('div', { class: 'gb-note' }, el('div', { class: 'gb-l' }, 'Note aus dem Fragebogen'), el('div', { class: 'gb-w' }, note(selbst)),
        el('div', { class: 'gb-k' }, 'aus den Antworten berechnet')),
      el('div', { class: 'gb-note' }, el('div', { class: 'gb-l' }, 'Eigene Note'), el('div', { class: 'gb-w' }, note(eigene)),
        el('div', { class: 'gb-k' }, 'die sich die Person selbst gibt'))),
    status ? el('div', { class: 'gb-status' }, status) : null,
    el('div', { class: 'gb-begr' }, el('div', { class: 'gb-l' }, 'Begründung der Person zur eigenen Note'),
      el('div', { class: 'gb-text' + (begr ? '' : ' leer') }, begr || '– keine Begründung –')),
    items.length ? el('div', { class: 'gb-items' }, spalte('staerke', '▲ Stärken laut Bogen'), spalte('anlass', '▼ Darüber sprechen')) : null,
    // Notizlinien als einfache Striche (kein Farbverlauf – den stellen manche PDF-Vorschauen farbig dar); was nicht passt, wird abgeschnitten
    el('div', { class: 'gb-notizen' }, el('div', { class: 'gb-l' }, 'Notizen zum Gespräch'), el('div', { class: 'gb-linien' }, ...Array.from({ length: 14 }, () => el('div', { class: 'gb-linie' })))),
    el('div', { class: 'gb-fuss' },
      el('div', { class: 'gb-feld gross' }, el('span', {}, 'Mündliche Note:'), el('span', { class: 'gb-schreib' })),
      el('div', { class: 'gb-feld' }, el('span', {}, 'Datum:'), el('span', { class: 'gb-schreib' }))));
}

/* ---------- Handzettel (für die SuS) ---------- */
async function handzettel() {
  // aus der Verwaltung (Herr Klawitter) für den Bereich einer Kollegin – sonst für den eigenen Bereich
  let r;
  if (q.get('verwaltung')) {
    let pw = '';
    try { pw = sessionStorage.getItem('se-v-pw') || ''; } catch (e) { /* */ }
    r = await api('v/handzettel?id=' + encodeURIComponent(q.get('verwaltung')), { passwort: pw });
    if (!r.ok) { leeren(app).append(el('p', { class: 'fehler' }, 'Bitte die Handzettel über die Verwaltungsseite öffnen (dort angemeldet).')); return; }
  } else {
    r = await lk('alles');
    if (!r.ok) { leeren(app).append(el('p', { class: 'fehler' }, 'Anmeldung abgelaufen – bitte im Lehrkraft-Bereich neu anmelden.')); return; }
  }
  const lkr = r.lehrkraft;
  const klassen = r.einst.klassen.filter((k) => !q.get('klasse') || k.id === q.get('klasse'));
  const susUrl = location.origin + '/' + lkr.slug;
  const fbUrl = susUrl + '/rueckmeldung';
  const ohneProtokoll = (u) => u.replace(/^https?:\/\//, '');
  document.title = 'Handzettel – ' + (klassen.length === 1 ? klassen[0].name : 'alle Klassen');
  document.body.classList.add('handzettel-druck');
  leiste.classList.add('druck-leiste');
  leiste.append(el('button', { class: 'pdf-knopf', onclick: () => window.print() }, '📄 Als PDF speichern / drucken'),
    el('span', { class: 'klein' }, `${klassen.length} Seite(n) · Tipp: Im Druckdialog „Als PDF speichern“ wählen, Ränder „Standard“.`));
  leeren(app);
  const qrSvg = (url) => (window.MMQR ? window.MMQR.svg(url) : '');
  klassen.forEach((k, i) => {
    app.append(el('section', { class: 'hz' + (i ? ' seitenumbruch' : '') },
      el('div', { class: 'hz-kopf' },
        el('div', {}, el('h1', {}, 'Selbsteinschätzung: Ihre mündliche Mitarbeit'),
          el('div', { class: 'hz-unter' }, `${r.einst.runde.name} · bei ${lkr.lehrkraftDativ}`)),
        el('div', { class: 'hz-klasse' }, k.name)),
      el('div', { class: 'hz-frist' }, el('div', { class: 'hz-ausruf' }, '!'),
        el('div', {}, el('div', { class: 'hz-gross' }, 'Bitte abschicken bis: ', el('span', { class: 'hz-linie' }, '')),
          el('div', {}, 'Warten Sie nicht bis zum letzten Abend.'))),
      el('div', { class: 'hz-block' }, el('h2', {}, 'Worum geht es?'),
        el('ul', { class: 'hz-zweck' },
          el('li', { html: 'Sie schätzen selbst ein, wie Sie <b>seit Beginn des Schuljahres</b> mündlich mitarbeiten.' }),
          el('li', { html: 'Am Ende sehen Sie Ihre <b>Selbsteinschätzung. Das ist noch nicht Ihre Note.</b>' }),
          el('li', {}, `Danach sprechen Sie mit ${lkr.lehrkraftDativ} über Ihre mündliche Note.`))),
      el('div', { class: 'hz-block hz-ablauf' },
        el('div', {}, el('h2', {}, 'So geht es'),
          el('ol', { class: 'hz-schritte' },
            el('li', { html: '<b>Öffnen:</b> QR-Code scannen – am besten zu Hause in Ruhe (ca. 12 Minuten).' }),
            el('li', { html: `<b>Anmelden:</b> Ihre Klasse antippen (<b>${escHtml(k.name)}</b>) → Ihren <b>Vornamen</b> eintragen. Hat jemand in Ihrer Klasse den gleichen Vornamen, ergänzen Sie den Anfangsbuchstaben des Nachnamens (z. B. „Lena M.“).` }),
            el('li', { html: '<b>Fragen beantworten:</b> Lesen Sie jede Frage genau und antworten Sie ehrlich – es gibt kein Richtig oder Falsch. Pausen sind möglich.' }),
            el('li', { html: '<b>Abschicken:</b> Sie sehen Ihre Selbsteinschätzung. Tragen Sie die Note ein, die Sie sich selbst geben (z. B. 3,1), schreiben Sie freiwillig, warum – und tippen Sie auf <b>„Abschicken“</b>.' }))),
        el('div', { class: 'hz-qr', html: qrSvg(susUrl) + '<strong>Selbsteinschätzung</strong>' })),
      el('div', { class: 'hz-wichtig', html: '<b>Wichtig:</b> Füllen Sie den Bogen an <b>einem</b> Handy aus und <b>nicht in einem privaten Tab</b> (Inkognito). Ihre Antworten bleiben auf diesem Handy gespeichert – an einem anderen Gerät kommen Sie nicht mehr an Ihren Bogen.' }),
      el('div', { class: 'hz-sprachen', html: '<b>Übersetzung / Translation / Traduction:</b> <span>English</span> <span>Français</span><span class="hz-erkl">Oben in der Anwendung eine Sprache antippen. Der deutsche Text bleibt immer sichtbar.</span>' }),
      el('div', { class: 'hz-feedback' },
        el('div', {}, el('h2', {}, `Freiwillig: Bewerten Sie ${lkr.lehrkraftDativ} – anonym`),
          el('p', { html: `Danach können Sie ${escHtml(lkr.lehrkraftDativ)} über einen <b>eigenen QR-Code</b> eine Rückmeldung zum Unterricht geben – mit einer Note und eigenen Worten. Sie melden sich dafür nicht an; Name und Uhrzeit werden nicht gespeichert.` })),
        el('div', { class: 'hz-qr klein-qr', html: qrSvg(fbUrl) + '<strong>Rückmeldung</strong>' })),
      el('div', { class: 'hz-unten' },
        el('div', {}, el('b', {}, 'Ohne QR-Code: '), el('span', { class: 'hz-url' }, ohneProtokoll(susUrl)), ' · Rückmeldung: ', el('span', { class: 'hz-url' }, ohneProtokoll(fbUrl))),
        el('div', {}, `Probleme? Sprechen Sie ${lkr.lehrkraftDativ} an.`))));
  });
  druckfensterOeffnen();
}

function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

start();
