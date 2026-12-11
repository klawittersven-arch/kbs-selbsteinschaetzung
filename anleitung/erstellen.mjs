/* Kurzanleitung für Lehrkräfte (eine Seite A4) als PDF:  node anleitung/erstellen.mjs
 * → public/anleitung.pdf (wird mit ausgeliefert: …/anleitung.pdf). Das Schulpasswort steht bewusst NICHT darin,
 * weil die Datei öffentlich abrufbar ist – es kommt per E-Mail. */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { browserStarten } from '../tests/hilfen.mjs';

const HIER = path.dirname(fileURLToPath(import.meta.url));
const WURZEL = path.join(HIER, '..');
const ADRESSE = 'kbs-selbsteinschaetzung.klawittersven.workers.dev';
const KONTAKT = 'Sven Klawitter (Kl) · Sven.Klawitter@Karoline-Breitinger-Schule.de';

// QR-Code mit derselben Bibliothek wie in der App
const qrQuelle = await fs.readFile(path.join(WURZEL, 'public/js/qr.js'), 'utf8');
const window = {};
new Function('window', qrQuelle)(window);
const qr = (url) => window.MMQR.svg(url);

const html = `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Kurzanleitung Selbsteinschätzung</title><style>
@page { size: A4; margin: 12mm 13mm 11mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Inter', 'DejaVu Sans', sans-serif; font-size: 9.9pt; line-height: 1.36; color: #1b2430; }
h1 { font-size: 16.5pt; margin: 0; color: #1d4f7a; line-height: 1.15; }
h2 { font-size: 11pt; margin: 0 0 3pt; color: #1d4f7a; }
p { margin: 0 0 3pt; }
.kopf { display: grid; grid-template-columns: 1fr 26mm; gap: 10pt; border-bottom: 2pt solid #1d4f7a; padding-bottom: 6pt; align-items: end; }
.kopf .unter { color: #4a5563; margin-top: 3pt; }
.qr { text-align: center; font-size: 8pt; color: #4a5563; }
.qr svg { width: 26mm; height: 26mm; display: block; border: 1pt solid #d5dce5; border-radius: 3pt; }
.kasten { border: 1.3pt solid #1d4f7a; background: #f2f6fb; border-radius: 6pt; padding: 6pt 9pt; margin: 7pt 0; }
.kasten b.url { white-space: nowrap; }
ol.schritte { list-style: none; margin: 4pt 0 0; padding: 0; counter-reset: s; }
ol.schritte > li { counter-increment: s; position: relative; padding-left: 22pt; margin-bottom: 5.5pt; }
ol.schritte > li::before { content: counter(s); position: absolute; left: 0; top: 0; width: 15pt; height: 15pt; border-radius: 50%;
  background: #1d4f7a; color: #fff; font-weight: 700; font-size: 9pt; text-align: center; line-height: 15pt; }
.zwei { display: grid; grid-template-columns: 1fr 1fr; gap: 10pt; margin-top: 6pt; }
.gut { border: 1pt solid #d5dce5; border-radius: 6pt; padding: 6pt 9pt; }
.gut ul { margin: 0; padding-left: 12pt; }
.gut li { margin-bottom: 2.5pt; }
.unten { margin-top: 7pt; border-top: 1pt solid #d5dce5; padding-top: 4pt; font-size: 9pt; color: #4a5563; }
</style></head><body>
<div class="kopf">
  <div>
    <h1>Selbsteinschätzung mündliche Mitarbeit – Kurzanleitung für Lehrkräfte</h1>
    <div class="unter">Karoline-Breitinger-Schule · Ihre SuS schätzen ihre mündliche Mitarbeit am Handy selbst ein und geben sich eine eigene Note
      mit Begründung. Sie drucken für jede Person einen kurzen Gesprächsbogen und führen damit das Notengespräch. Die Note aus dem Bogen ist <b>nicht</b> die mündliche Note, sondern die Grundlage für das Gespräch.</div>
  </div>
  <div class="qr">${qr('https://' + ADRESSE + '/lehrkraft/')}Lehrkraft-Bereich</div>
</div>

<div class="kasten">
  <b>Adresse:</b> <b class="url">${ADRESSE}/lehrkraft/</b> · <b>Schulpasswort:</b> erfahren Sie von Herrn Klawitter ·
  <b>Erst einmal anschauen?</b> Testansicht ohne Anmeldung: <b class="url">${ADRESSE}/test</b> (es wird nichts gespeichert)
</div>

<h2>So geht es</h2>
<ol class="schritte">
  <li><b>Eigenen Bereich anlegen (einmalig, ca. 3 Minuten):</b> Lehrkraft-Bereich öffnen → Schulpasswort eingeben → „Eigenen Bereich anlegen“:
    Anrede und Name (so sehen ihn die SuS: „bei Frau Haffner“), Adresse für Ihre SuS (z. B. <i>…/haffner</i>), eine <b>4-stellige PIN</b> und Ihre Klassen.
    Später melden Sie sich mit Schulpasswort, Ihrem Namen und Ihrer PIN an. Andere Lehrkräfte sehen Ihre Daten nicht.</li>
  <li><b>SuS einladen:</b> Unter „Für die SuS“ den <b>Handzettel</b> je Klasse drucken (mit QR-Codes und Anleitung) oder den QR-Code zeigen.
    Den Abgabetermin tragen Sie von Hand auf dem Handzettel ein. Mit „Testansicht öffnen“ sehen Sie vorher, was Ihre SuS sehen.</li>
  <li><b>SuS füllen aus</b> (am besten zu Hause, ca. 12 Minuten): Klasse antippen → Vorname eintragen (bei gleichem Vornamen mit Anfangsbuchstaben)
    → Fragen beantworten → Selbsteinschätzung ansehen → eigene Note mit Begründung abschicken. Übersetzung ins Englische und Französische ist eingebaut.</li>
  <li><b>Überblick:</b> Unter „Übersicht“ sehen Sie je Klasse, wer abgeschickt hat, die Note aus dem Bogen, die eigene Note und die Begründung.
    „Nach Unterschied sortieren“ zeigt, wer sich deutlich besser oder schlechter einschätzt, als der Bogen ergibt. Mit „Antworten ansehen“ sehen Sie alle Antworten einer Person.</li>
  <li><b>Notengespräch:</b> „Gesprächsbögen der Klasse drucken“ – je Person eine halbe Seite (zwei pro A4-Seite) mit Note aus dem Bogen, eigener Note, Begründung und vier ausgewählten Antworten (Stärken / Darüber sprechen).
    Unten ist eine Linie, auf der Sie die mündliche Note von Hand eintragen. Mit „⬇ Excel“ laden Sie die Übersicht herunter.</li>
  <li><b>Abschluss:</b> Unter „Einstellungen“ die Bögen schließen, wenn alle fertig sind. Im nächsten Halbjahr: „Neue Runde starten“ – Klassen und Einstellungen bleiben.</li>
</ol>

<div class="zwei">
  <div class="gut"><h2>Gut zu wissen</h2><ul>
    <li><b>Rückmeldung an Sie:</b> Die SuS können Sie über einen eigenen QR-Code anonym bewerten (Note und eigene Worte). Sie sehen jede Rückmeldung sofort unter „Rückmeldungen an mich“.</li>
    <li><b>Doppelt angemeldet?</b> „⚠ gleicher Vorname“ in der Übersicht → überzählige Person öffnen → „Person verwalten“ → löschen.</li>
    <li><b>Jemand hat nichts ausgefüllt?</b> „+ Person von Hand eintragen“ – dann ist die Person beim Drucken der Gesprächsbögen trotzdem dabei.</li>
    <li><b>Arbeitshaltung</b> (Zuspätkommen, Unterlagen, Sitzhaltung – ohne Note) lässt sich abschalten, die <b>Gewichtung</b> der Kriterien unter „Erweitert“ ändern.</li>
  </ul></div>
  <div class="gut"><h2>Datenschutz und Hilfe</h2><ul>
    <li>Gespeichert werden nur Klasse, Vorname (ggf. mit Anfangsbuchstaben), die Antworten, die eigene Note und die Begründung – keine Geburtsdaten, keine E-Mail-Adressen.</li>
    <li>Die SuS bleiben an dem Handy angemeldet, mit dem sie angefangen haben. Wer das Handy wechselt oder einen privaten Tab nutzt, muss neu anfangen.</li>
    <li>Wird Ihr Bereich etwa <b>6 Monate nicht genutzt</b>, werden alle SuS-Daten automatisch gelöscht. „Neue Runde starten“ löscht sie sofort.</li>
    <li><b>PIN vergessen</b> oder Fragen? ${KONTAKT}</li>
  </ul></div>
</div>
<div class="unten">Der Bogen hat 35 Fragen mit Note (Qualität 45 %, Aktivität 35 %, Zuhören 10 %, Arbeitsphasen 10 %), 2 Kontrollfragen und 6 Fragen zur Arbeitshaltung.
  Die Hälfte der Aussagen ist umgepolt – wer überall dieselbe Seite antippt, landet etwa bei 3,1 bis 3,7. Auffälligkeiten (Widersprüche, gleiches Muster, zu schnelles Tippen) sehen nur Sie – auch auf dem Gesprächsbogen.</div>
</body></html>`;

await fs.writeFile(path.join(HIER, 'anleitung.html'), html);
const browser = await browserStarten();
try {
  const p = await browser.newPage();
  await p.goto('file://' + path.join(HIER, 'anleitung.html'));
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(WURZEL, 'public/anleitung.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  console.log('✓ public/anleitung.pdf');
} finally { await browser.close(); }
