/* Erzeugt eine Liste aller Fragen zum Durchsehen (HTML, zum Drucken oder als PDF speichern).
 *   node werkzeuge/fragenliste.mjs [Pfad zum alten katalog.js zum Vergleich] > fragenliste.html
 * Mit Vergleichsdatei werden neue, geänderte und entfernte Fragen markiert.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import * as K from '../worker/src/katalog.js';

const altPfad = process.argv[2];
const alt = altPfad ? await import(pathToFileURL(path.resolve(altPfad)).href) : null;

const WURZEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bildDaten = (p) => 'data:image/webp;base64,' + fs.readFileSync(path.join(WURZEL, 'public', p)).toString('base64');
const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const lkName = (t) => String(t).replace(/\{LehrkraftDativ\}/g, 'Frau X').replace(/\{Lehrkraft\}/g, 'Frau X');

function status(neuF, altListe, vergleich) {
  if (!alt) return '';
  const a = altListe.find((x) => x.id === neuF.id);
  if (!a) return '<span class="b neu">neu</span>';
  return vergleich(a, neuF) ? '' : '<span class="b geaendert">geändert</span>';
}
const gleichFrage = (a, b) => a.sus === b.sus && JSON.stringify((a.opt || []).map((o) => [o.sus, o.p])) === JSON.stringify((b.opt || []).map((o) => [o.sus, o.p]))
  && JSON.stringify(a.extra || null) === JSON.stringify(b.extra || null) && a.pol === b.pol;
const gleichFb = (a, b) => a.text === b.text && JSON.stringify(a.opt || null) === JSON.stringify(b.opt || null)
  && JSON.stringify((a.nach || []).map((n) => [n.text, n.opt])) === JSON.stringify((b.nach || []).map((n) => [n.text, n.opt]));

function antworten(f) {
  if (f.opt) {
    return '<ol class="opt">' + f.opt.map((o) => `<li>${esc(o.sus)} <span class="p">${o.p} P.</span></li>`).join('') + '</ol>'
      + (f.typ === 'wahl' ? '<div class="klein">Reihenfolge wird für jede Person gemischt.</div>' : '');
  }
  const skala = K.SKALEN[f.typ];
  const pkt = skala.map((_, i) => (f.pol === -1 ? 4 - i : i));
  return '<div class="skala">' + skala.map((s, i) => `<span>${esc(s)}${f.krit === 'H' || f.krit === 'K' ? '' : ` <b>${pkt[i]}</b>`}</span>`).join('') + '</div>'
    + (f.pol === -1 ? '<div class="klein">umgepolt: Zustimmung ist hier schlecht</div>' : '');
}

let html = '';
const teil = (t) => { html += t; };

teil(`<h1>Selbsteinschätzung mündliche Mitarbeit – allgemeiner Bogen</h1>
<p class="klein">Stand: ${new Date().toLocaleDateString('de-DE')} · ${K.NOTEN_FRAGEN.length} Fragen mit Note, ${K.FRAGEN.length - K.NOTEN_FRAGEN.length} Kontrollfragen,
${K.ARBEITSHALTUNG.length} Fragen zur Arbeitshaltung (ohne Note, abschaltbar), ${K.FEEDBACK.length} Fragen in der Rückmeldung an die Lehrkraft.
Punkte: 0–4 je Frage, Note = 6,0 − 1,25 × gewichteter Durchschnitt. Gewichtung (Standard): Qualität 45 % (Richtigkeit, Tiefe, Ausdruck je 15 %),
Aktivität 35 %, Zuhören 10 %, Arbeitsphasen 10 %. Die Fragen erscheinen in zufälliger Reihenfolge.</p>`);

if (alt) {
  const weg = [...alt.FRAGEN, ...alt.ARBEITSHALTUNG].filter((a) => ![...K.FRAGEN, ...K.ARBEITSHALTUNG].some((f) => f.id === a.id));
  const wegFb = alt.FEEDBACK.filter((a) => !K.FEEDBACK.some((f) => f.id === a.id));
  teil(`<div class="kasten"><h2>Entfernt (aus Herrn Klawitters Bogen)</h2><ul>${[...weg.map((a) => `<li><b>${a.id}</b> ${esc(a.sus)}</li>`),
    ...wegFb.map((a) => `<li><b>${a.id}</b> (Rückmeldung an die Lehrkraft) ${esc(a.text)}</li>`)].join('')}</ul></div>`);
}

for (const kr of K.KRITERIEN) {
  teil(`<h2>${esc(kr.name)} <span class="klein">(${K.GEWICHTE_STANDARD[kr.id]} %)</span></h2>`);
  for (const f of K.FRAGEN.filter((x) => x.krit === kr.id)) {
    teil(`<div class="frage"><div class="kopf"><b>${f.id}</b> ${status(f, alt ? alt.FRAGEN : [], gleichFrage)}</div>
      ${f.bild ? `<img src="${bildDaten(f.bild)}" alt="${esc(f.bildText)}">` : ''}
      <div class="text">${esc(f.sus)}</div>${antworten(f)}
      ${f.extra ? `<div class="klein">Zusatzantwort (zählt nicht): „${esc(f.extra.sus)}“</div>` : ''}</div>`);
  }
}
teil('<h2>Kontrollfragen (zählen nicht, zeigen nur, ob genau gelesen wurde)</h2>');
for (const f of K.KONTROLL_FRAGEN) teil(`<div class="frage"><div class="kopf"><b>${f.id}</b></div><div class="text">${esc(f.sus)}</div></div>`);
teil('<h2>Arbeitshaltung (ohne Note, einmal pro Person – die Lehrkraft kann diesen Teil ausschalten)</h2>');
for (const f of K.ARBEITSHALTUNG) {
  teil(`<div class="frage"><div class="kopf"><b>${f.id}</b> ${status(f, alt ? alt.ARBEITSHALTUNG : [], gleichFrage)}</div><div class="text">${esc(f.sus)}</div>${antworten(f)}
    ${f.extra ? `<div class="klein">Zusatzantwort: „${esc(f.extra.sus)}“</div>` : ''}</div>`);
}

teil('<h2>Stärken und Tipps auf der Ergebnisseite (bis zu zwei Stärken und zwei Tipps aus den eigenen Antworten)</h2><table><tr><th>Bereich</th><th>Stärke</th><th>Tipp</th></tr>');
for (const g of K.RUECKMELDUNG) teil(`<tr><td><b>${g.id}</b><div class="klein">${g.fragen.join(', ')}</div></td><td>${esc(g.staerke)}</td><td>${esc(g.tipp)}</td></tr>`);
teil('</table>');

teil('<h2>Rückmeldung an die Lehrkraft (anonym, „Frau X“ steht für den Namen der Lehrkraft)</h2>');
for (const f of K.FEEDBACK) {
  teil(`<div class="frage"><div class="kopf"><b>${f.id}</b> ${status(f, alt ? alt.FEEDBACK : [], gleichFb)}</div><div class="text">${esc(lkName(f.text))}</div>
    ${f.opt ? '<div class="skala">' + f.opt.map((o) => `<span>${esc(o)}</span>`).join('') + '</div>' : `<div class="skala">${K.SKALEN.zust.map((s) => `<span>${esc(s)}</span>`).join('')}</div>`}
    ${(f.nach || []).map((n) => `<div class="nach">↳ Nachfrage bei „${n.bei.map((i) => (f.opt || K.SKALEN.zust)[i]).join('“, „')}“: <b>${esc(lkName(n.text))}</b>
      <ul>${n.opt.map((o) => `<li>${esc(lkName(o))}</li>`).join('')}</ul>${n.frei ? `<div class="klein">dazu Freitext: ${esc(n.frei)}</div>` : ''}</div>`).join('')}</div>`);
}
teil('<div class="frage"><div class="text">Am Ende: Note für die Lehrkraft (1,0–6,0) · „Das soll so bleiben“ · „Das sollte sich ändern“ (beides freiwillig)</div></div>');

console.log(`<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Fragenliste – allgemeiner Bogen</title><style>
body{font:14px/1.45 system-ui,sans-serif;max-width:900px;margin:24px auto;padding:0 16px;color:#1b1b1b}
h1{font-size:22px}h2{font-size:17px;margin-top:28px;border-bottom:2px solid #1d4f7a;padding-bottom:4px}
.frage{border:1px solid #ddd;border-radius:8px;padding:10px 12px;margin:8px 0;break-inside:avoid}
.kopf{margin-bottom:4px}.text{font-weight:600;margin-bottom:6px}
.skala{display:flex;flex-wrap:wrap;gap:6px}.skala span{border:1px solid #ccc;border-radius:12px;padding:2px 8px;font-size:12px}
.skala b{color:#1d4f7a}.opt{margin:4px 0 4px 18px;padding:0}.p{color:#1d4f7a;font-size:12px;white-space:nowrap}
.klein{font-size:12px;color:#555}.b{font-size:11px;border-radius:10px;padding:1px 7px;color:#fff}.neu{background:#1f7a4d}.geaendert{background:#c26a00}
.kasten{background:#fff6e6;border:1px solid #e5c58a;border-radius:8px;padding:6px 14px}
.nach{margin:6px 0 0 10px;font-size:13px}.nach ul{margin:2px 0 2px 18px;padding:0}
img{max-width:320px;border-radius:6px;display:block;margin:4px 0 8px}
table{border-collapse:collapse;width:100%;font-size:13px}td,th{border:1px solid #ddd;padding:5px 7px;vertical-align:top;text-align:left}
@media print{body{margin:0}h2{break-after:avoid}}
</style></head><body>${html}</body></html>`);
