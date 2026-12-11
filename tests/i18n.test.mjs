/* Prüft, ob jede Übersetzung vollständig ist und zu den Fragen passt:  node tests/i18n.test.mjs */
import fs from 'node:fs';
import { FRAGEN, ARBEITSHALTUNG, FEEDBACK, GLOSSAR, SKALEN, SPRACHEN, RUECKMELDUNG, nachfragen } from '../worker/src/katalog.js';
const ui = (f) => [...fs.readFileSync(f, 'utf8').matchAll(/^\s{2}(\w+): '/gm)].map((m) => m[1]);
const UI = [...new Set([...ui('public/js/sus.js'), ...ui('public/js/feedback.js')])]
  .filter((k) => !['erinnerungFach', 'erinnerungAllg', 'abschickenHinweis', 'titel', 'fbTitel', 'fbKeineNamen'].includes(k));
let fehler = 0;
const melde = (s, t) => { fehler++; console.log(`✗ ${s}: ${t}`); };
for (const s of SPRACHEN) {
  const j = JSON.parse(fs.readFileSync(`public/i18n/${s}.json`, 'utf8'));
  for (const k of UI) if (!j.ui[k]) melde(s, 'ui.' + k);
  for (const [k, v] of Object.entries(SKALEN)) if (!j.skalen[k] || j.skalen[k].length !== v.length) melde(s, 'skalen.' + k);
  for (const f of [...FRAGEN, ...ARBEITSHALTUNG]) {
    if (!j.fragen[f.id]) melde(s, 'fragen.' + f.id);
    if (f.opt && (!j.opt[f.id] || j.opt[f.id].length !== f.opt.length)) melde(s, 'opt.' + f.id);
    if (f.extra && !j.extra[f.id]) melde(s, 'extra.' + f.id);
    if (f.sus.includes('{Fachbegriff}') && !j.fragen[f.id].includes('{Fachbegriff}')) melde(s, 'Platzhalter in ' + f.id);
  }
  for (const f of FEEDBACK) {
    if (!j.fb[f.id]) melde(s, 'fb.' + f.id);
    if (f.opt && (!j.fbopt[f.id] || j.fbopt[f.id].length !== f.opt.length)) melde(s, 'fbopt.' + f.id);
    if (f.extra && !j.fbextra[f.id]) melde(s, 'fbextra.' + f.id);
  }
  for (const { n: d } of nachfragen()) {
    const n = j.fbnach && j.fbnach[d.id];
    if (!n || !n.text || (d.frei && !n.frei) || !n.opt || n.opt.length !== d.opt.length || (d.hinweis && !n.hinweis)) { melde(s, 'fbnach.' + d.id); continue; }
    d.opt.forEach((o, i) => { if (o.includes('{Lehrkraft}') !== n.opt[i].includes('{Lehrkraft}')) melde(s, `Platzhalter in fbnach.${d.id}[${i}]`); });
  }
  for (const g of GLOSSAR) if (!j.glossar[g.w]) melde(s, 'glossar.' + g.w);
  for (const g of RUECKMELDUNG) if (!j.rm || !j.rm[g.id] || !j.rm[g.id].staerke || !j.rm[g.id].tipp) melde(s, 'rm.' + g.id);
  const ueberzaehlig = Object.keys(j.fragen).filter((id) => ![...FRAGEN, ...ARBEITSHALTUNG].some((f) => f.id === id));
  if (ueberzaehlig.length) melde(s, 'überzählig: ' + ueberzaehlig.join(', '));
  console.log(`${s}: ${j.name} geprüft`);
}
console.log(fehler ? `\n${fehler} Lücke(n).` : '\nAlle Übersetzungen vollständig.');
process.exitCode = fehler ? 1 : 0;
