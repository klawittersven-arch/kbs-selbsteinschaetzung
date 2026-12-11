/* Druckansichten (im Browser „Drucken → Als PDF speichern“)
 *   art=gespraech   Gesprächsbogen für die Lehrkraft: Vergleich SuS ↔ Lehrkraft
 *   art=ergebnis    Ergebnisblatt für die SuS: Selbsteinschätzung, eigene Note, Feld für die mündliche Note
 *   art=handzettel  Handzettel für die SuS (je Klasse eine Seite) mit QR-Codes
 *   pid=…  eine Person · klasse=…  alle Personen einer Klasse (ohne: alle Klassen)
 */
import { el, leeren, note } from './gemeinsam.js';
import { mitName, vorname, antwortText, token, lk, diffText } from './lk-gemeinsam.js';

const app = document.getElementById('app');
const leiste = document.getElementById('leiste');
const q = new URLSearchParams(location.search);
const art = ['ergebnis', 'handzettel'].includes(q.get('art')) ? q.get('art') : 'gespraech';
let kat = null, daten = null;

const heute = new Date().toLocaleDateString('de-DE');

async function start() {
  if (!token()) {
    leeren(app).append(el('div', { class: 'karte', style: 'max-width:420px;margin:30px auto' }, 'Bitte zuerst im ', el('a', { href: '/lehrkraft/' }, 'Lehrkraft-Bereich'), ' anmelden.'));
    return;
  }
  if (art === 'handzettel') return handzettel();
  const k = await lk('katalog');
  if (!k.ok) { leeren(app).append(el('p', { class: 'fehler' }, 'Anmeldung abgelaufen – bitte im Lehrkraft-Bereich neu anmelden.')); return; }
  kat = k;
  const r = q.get('pid') ? await lk(`person?pid=${encodeURIComponent(q.get('pid'))}`) : await lk(`klasse-voll?klasse=${encodeURIComponent(q.get('klasse') || '')}`);
  if (!r.ok) { leeren(app).append(el('p', { class: 'fehler' }, 'Daten konnten nicht geladen werden.')); return; }
  daten = { ...r, personen: r.personen || [r.person] };
  document.title = (art === 'ergebnis' ? 'Ergebnisblatt' : 'Gesprächsbogen') + ' – ' + (daten.personen.length === 1 ? daten.personen[0].name : daten.personen.length + ' Personen');
  leiste.append(el('button', { onclick: () => window.print() }, 'Drucken / Als PDF speichern'),
    el('span', { class: 'klein' }, `${daten.personen.length} Person(en) · Tipp: Im Druckdialog „Als PDF speichern“ wählen.`));
  leeren(app);
  if (!daten.personen.length) app.append(el('p', {}, 'Keine Personen vorhanden.'));
  daten.personen.forEach((p, i) => app.append(art === 'ergebnis' ? ergebnisblatt(p, i) : gespraechsbogen(p, i)));
}

/* ---------- Gesprächsbogen (für die Lehrkraft) ---------- */
function gespraechsbogen(p, i) {
  const blatt = el('section', { class: 'blatt' + (i ? ' seitenumbruch' : '') });
  const s = p.sus, l = p.lk;
  const lkNote = l ? l.auswertung.note : null;
  const eigene = s ? s.eigene : null;
  blatt.append(el('h1', {}, 'Gesprächsbogen mündliche Mitarbeit'),
    el('p', { class: 'meta' }, el('strong', {}, p.name), ` · ${p.klasse} · ${daten.lehrkraft} · ${daten.runde} · gedruckt am ${heute}`),
    el('div', { class: 'rahmen' }, el('strong', {}, 'Einstieg: '), 'Zuerst frei erzählen lassen, ohne Bogen: „Wie schätzen Sie Ihre mündliche Mitarbeit ein?“'));

  blatt.append(el('h2', {}, 'Übersicht'), el('table', {}, el('thead', {}, el('tr', {}, el('th', { class: 'zahl' }, 'Selbsteinschätzung (Bogen)'),
    el('th', { class: 'zahl' }, 'Eigene Note'), el('th', { class: 'zahl' }, 'Lehrkraft (Bogen)'), el('th', { class: 'zahl' }, 'Abweichung¹'), el('th', {}, 'Vereinbarte Note'))),
  el('tbody', {}, el('tr', {},
    el('td', { class: 'zahl' }, s ? note(s.selbst ?? null) : '–', s && s.status === 'offen' ? el('div', { class: 'meta' }, 'nicht abgeschlossen') : null),
    el('td', { class: 'zahl' }, note(eigene)), el('td', { class: 'zahl' }, note(lkNote)),
    el('td', { class: 'zahl' }, lkNote !== null && eigene !== null ? diffText(lkNote, eigene) : '–'),
    el('td', { class: 'leer', style: 'width:35mm' }, '')))),
  el('p', { class: 'meta' }, '¹ Lehrkraft minus eigene Note: + heißt, die Person sieht sich besser als die Lehrkraft.'));

  if (s && s.begruendung) blatt.append(el('h2', {}, 'Begründung der Person'), el('p', {}, s.begruendung));
  if (s && s.warnungen.length) blatt.append(el('h2', {}, '⚠ Auffälligkeiten beim Ausfüllen'), el('ul', {}, ...s.warnungen.map((w) => el('li', {}, w))));

  const mitDaten = (s && Object.keys(s.antworten).length) || (l && Object.keys(l.antworten).length);
  if (mitDaten) {
    const zeilen = kat.kriterien.map((kr) => {
      const sn = s ? s.auswertung.kriterienNoten[kr.id] : null;
      const ln = l ? l.auswertung.kriterienNoten[kr.id] : null;
      const ab = sn !== null && ln !== null && Math.abs(sn - ln) >= 1;
      return el('tr', {}, el('td', {}, kr.name, el('span', { class: 'meta' }, ` (${daten.gewichte[kr.id]} %)`)),
        el('td', { class: 'zahl', style: ab ? 'font-weight:700' : '' }, note(sn)), el('td', { class: 'zahl', style: ab ? 'font-weight:700' : '' }, note(ln)));
    });
    blatt.append(el('h2', {}, 'Kriterien (als Note)'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Kriterium'), el('th', { class: 'zahl' }, 'Person'), el('th', { class: 'zahl' }, 'Lehrkraft'))),
      el('tbody', {}, ...zeilen)), el('p', { class: 'meta' }, 'Fett: mindestens eine Note Unterschied.'));
  }

  if (daten.arbeitshaltung || Object.keys(p.ah.sus).length || Object.keys(p.ah.lk).length) {
    blatt.append(el('h2', {}, 'Arbeitshaltung (ohne Note)'), el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Frage'), el('th', {}, 'Person'), el('th', {}, 'Lehrkraft'))),
      el('tbody', {}, ...kat.arbeitshaltung.map((f) => {
        const sw = p.ah.sus[f.id], lw = p.ah.lk[f.id];
        const schlecht = (w) => Number.isInteger(w) && (f.gut === -1 ? w >= 3 : w <= 1);
        return el('tr', { class: schlecht(sw) || schlecht(lw) ? 'ab' : '' }, el('td', {}, mitName(f.text, vorname(p.name))),
          el('td', {}, antwortText(kat, f, sw, p.name, true)), el('td', {}, antwortText(kat, f, lw, p.name, true)));
      }))));
  }

  blatt.append(el('h2', {}, 'Notizen und Vereinbarungen'), el('div', { class: 'linien' }, ...Array.from({ length: 6 }, () => el('div'))));

  if (mitDaten) {
    const teil = el('div', { class: 'seitenumbruch' }, el('h2', {}, `${p.name} – alle Fragen`),
      el('p', { class: 'meta' }, 'Markiert: mindestens 2 Punkte Unterschied zwischen Person und Lehrkraft.'));
    for (const kr of kat.kriterien) {
      const fr = kat.fragen.filter((f) => f.krit === kr.id);
      teil.append(el('table', {}, el('thead', {}, el('tr', {}, el('th', { style: 'width:48%' }, kr.name), el('th', {}, 'Person'), el('th', {}, 'Lehrkraft'))),
        el('tbody', {}, ...fr.map((f) => {
          const pk = p.punkte[f.id];
          const ab = pk && pk.sus !== null && pk.lk !== null && Math.abs(pk.sus - pk.lk) >= 2;
          return el('tr', { class: ab ? 'ab' : '' }, el('td', {}, el('span', { class: 'meta' }, f.id + ' '), mitName(f.text, vorname(p.name))),
            el('td', {}, antwortText(kat, f, s ? s.antworten[f.id] : undefined, p.name, true)),
            el('td', {}, antwortText(kat, f, (p.lkAntworten || {})[f.id], p.name, true)));
        }))));
    }
    blatt.append(teil);
  }
  return blatt;
}

/* ---------- Ergebnisblatt (für die SuS) ---------- */
function ergebnisblatt(p, i) {
  const blatt = el('section', { class: 'blatt' + (i ? ' seitenumbruch' : '') });
  const s = p.sus;
  blatt.append(
    el('h1', {}, 'Ihre mündliche Mitarbeit – Ergebnis'),
    el('p', { class: 'meta' }, el('strong', {}, p.name), ` · ${p.klasse} · bei ${daten.lehrkraftDativ} · ${daten.runde}`),
    el('table', { style: 'margin-top:14px' }, el('thead', {}, el('tr', {}, el('th', { class: 'zahl' }, 'Ihre Selbsteinschätzung (Bogen)'),
      el('th', { class: 'zahl' }, 'Ihre eigene Note'), el('th', { class: 'zahl' }, 'Mündliche Note'))),
    el('tbody', {}, el('tr', {}, el('td', { class: 'zahl' }, s ? note(s.selbst) : '–'), el('td', { class: 'zahl' }, s ? note(s.eigene) : '–'),
      el('td', { class: 'leer', style: 'width:50mm' }, '')))),
    el('p', { style: 'margin-top:14px' }, `Die mündliche Note hat ${daten.lehrkraft} im Gespräch mit Ihnen festgelegt. Die Selbsteinschätzung aus dem Bogen ist nicht die Note – sie war die Grundlage für das Gespräch.`),
    el('h2', {}, 'Notizen'), el('div', { class: 'linien' }, ...Array.from({ length: 4 }, () => el('div'))),
    el('table', { style: 'margin-top:18mm;border:none' }, el('tbody', {}, el('tr', {},
      el('td', { style: 'border:none;border-top:1px solid #000;width:45%' }, 'Datum'), el('td', { style: 'border:none;width:10%' }, ''),
      el('td', { style: 'border:none;border-top:1px solid #000;width:45%' }, 'Unterschrift Lehrkraft')))));
  return blatt;
}

/* ---------- Handzettel (für die SuS) ---------- */
async function handzettel() {
  const r = await lk('alles');
  if (!r.ok) { leeren(app).append(el('p', { class: 'fehler' }, 'Anmeldung abgelaufen – bitte im Lehrkraft-Bereich neu anmelden.')); return; }
  const lkr = r.lehrkraft;
  const klassen = r.einst.klassen.filter((k) => !q.get('klasse') || k.id === q.get('klasse'));
  const susUrl = location.origin + '/' + lkr.slug;
  const fbUrl = susUrl + '/rueckmeldung';
  const ohneProtokoll = (u) => u.replace(/^https?:\/\//, '');
  document.title = 'Handzettel – ' + (klassen.length === 1 ? klassen[0].name : 'alle Klassen');
  document.body.classList.add('handzettel-druck');
  leiste.append(el('button', { onclick: () => window.print() }, 'Drucken / Als PDF speichern'),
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
          el('li', {}, `${lkr.lehrkraft} füllt den gleichen Bogen für Sie aus. Danach sprechen Sie über Ihre Note.`))),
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
}

function escHtml(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

start();
