/* Browser-Test der Oberflächen (Chrome, ohne Internet):  node tests/ui.test.mjs
 * Bildschirmfotos, Handzettel-PDF und Excel-Datei landen in tests/ausgabe/. */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { workerNachbauen } from './nachbau.mjs';
import { browserStarten, SCHNELLE_UHR } from './hilfen.mjs';
import { FRAGEN, ARBEITSHALTUNG, FEEDBACK } from '../worker/src/katalog.js';

const AUS = path.join(path.dirname(fileURLToPath(import.meta.url)), 'ausgabe');
await fs.mkdir(AUS, { recursive: true });
const w = await workerNachbauen();
const browser = await browserStarten();
let n = 0; const ok = (t) => { n++; console.log('✓', t); };
const foto = (seite, name, ganz = true) => seite.screenshot({ path: path.join(AUS, name + '.png'), fullPage: ganz });
const fehlerImBrowser = [];
const beobachten = (seite) => { seite.on('pageerror', (e) => fehlerImBrowser.push(String(e))); seite.on('console', (m) => { if (m.type() === 'error') fehlerImBrowser.push(m.text()); }); };
const post = async (pfad, daten, token) => (await fetch(w.url + '/api/' + pfad, { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: JSON.stringify(daten) })).json();

try {
  /* ---------- Lehrkraft legt ihren Bereich an ---------- */
  const lkKontext = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  // Das Druckfenster öffnet sich in der App sofort – im Test nur merken, dass es aufgerufen wurde (sonst stört es page.pdf)
  const DRUCK_MERKEN = () => { window.print = () => { window.__druckfenster = (window.__druckfenster || 0) + 1; }; };
  await lkKontext.addInitScript(DRUCK_MERKEN);
  const lk = await lkKontext.newPage(); beobachten(lk);
  await lk.goto(w.url + '/lehrkraft/');
  await lk.fill('input[type=password]', 'kbs');
  await lk.click('button[type=submit]');
  await lk.getByText('+ Eigenen Bereich anlegen').click();
  await foto(lk, '01_lk_bereich_anlegen_leer');
  await lk.getByPlaceholder('z. B. Haffner').fill('Haffner');
  await lk.getByPlaceholder('z. B. Haffner').blur();
  await lk.waitForFunction(() => [...document.querySelectorAll('input')].some((i) => i.value === 'haffner'));
  const pins = lk.locator('input[autocomplete=new-password]');
  await pins.nth(0).fill('1234'); await pins.nth(1).fill('1234');
  await lk.fill('textarea', '3BFP1/1\n3BFP1/2\n3BFP3/1');
  await foto(lk, '02_lk_bereich_anlegen_ausgefuellt');
  await lk.getByText('Bereich anlegen', { exact: true }).click();
  await lk.getByRole('heading', { name: /Erste Schritte/ }).waitFor();
  assert.equal(await lk.locator('.schritt.fertig').count(), 1); ok('Bereich angelegt, Checkliste „Erste Schritte“ (Klassen erledigt)');
  await foto(lk, '03a_lk_erste_schritte');
  // Hilfe-Knopf öffnet und schließt eine Erklärung
  await lk.getByRole('button', { name: 'Für die SuS' }).click();
  await lk.getByRole('heading', { name: 'Für die SuS' }).waitFor();
  assert.ok(await lk.locator('.qr svg').count() >= 2); ok('Seite „Für die SuS“ mit QR-Codes');
  await lk.locator('button.hilfe').first().click();
  await lk.locator('.hilfe-text:not([hidden])').waitFor();
  await foto(lk, '03_lk_fuer_die_sus');
  await lk.keyboard.press('Escape');
  assert.equal(await lk.locator('.hilfe-text:not([hidden])').count(), 0); ok('Hilfe (?) öffnet und schließt');
  const token = await lk.evaluate(() => JSON.parse(localStorage.getItem('se-lk-token')));

  /* ---------- SuS am Handy ---------- */
  const handy = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const susK = await browser.newContext(handy);
  await susK.addInitScript(SCHNELLE_UHR);
  const sus = await susK.newPage(); beobachten(sus);
  await sus.goto(w.url + '/haffner');
  await sus.getByText('bei').first().waitFor();
  await foto(sus, '10_sus_anmeldung');
  await sus.getByRole('button', { name: '3BFP1/1' }).click();
  await sus.getByPlaceholder('z. B. Lena M.').fill('Lena');
  await sus.getByRole('button', { name: 'Weiter' }).click();
  await sus.getByText('Hallo Lena!').waitFor(); ok('SuS meldet sich mit Vornamen an');
  await sus.getByRole('button', { name: 'English' }).click();
  await sus.locator('.uebers').first().waitFor();
  await foto(sus, '11_sus_uebersicht_englisch');
  await sus.getByRole('button', { name: 'Deutsch' }).click();
  await sus.getByRole('button', { name: 'Starten' }).click();
  await sus.getByText('Frage 1 von').waitFor();
  await foto(sus, '12_sus_frage1', false);
  // erste Frage über die Oberfläche beantworten
  await sus.locator('.antwort').nth(2).click();
  await sus.getByText('Frage 2 von').waitFor(); ok('Frage beantwortet, weiter zu Frage 2');
  // alle Fragen außer A6 über die Schnittstelle, dann A6 (Bild) in der Oberfläche
  const susToken = await sus.evaluate(() => JSON.parse(localStorage.getItem('se-token-haffner')));
  const ant = Object.fromEntries(FRAGEN.filter((f) => f.id !== 'A6').map((f) => [f.id, f.krit === 'K' ? f.richtig : Math.min(3, (f.opt ? f.opt.length : 5) - 1)]));
  assert.ok((await post('s/haffner/antwort', { antworten: ant }, susToken)).ok);
  await sus.reload();
  await sus.getByRole('button', { name: 'Weiter' }).click();
  await sus.locator('img.fragebild').waitFor();
  assert.ok(await sus.locator('img.fragebild').evaluate((i) => i.complete && i.naturalWidth > 0)); ok('Einstiegsbild bei A6 wird angezeigt');
  await foto(sus, '13_sus_frage_A6_bild');
  await sus.getByText('„Auf dem Bild sitzt eine ältere Frau am Fenster.“').click();
  // danach kommen (schon beantwortete) Fragen der Reihe nach, bis zur Arbeitshaltung
  for (let i = 0; i < FRAGEN.length; i++) {
    await sus.waitForTimeout(260);
    if (await sus.getByText('Fragen zur Arbeitshaltung').count()) break;
    await sus.locator('.antwort.gewaehlt').first().click();
  }
  await sus.getByText('Fragen zur Arbeitshaltung').waitFor();
  await foto(sus, '14_sus_arbeitshaltung_intro', false);
  await sus.getByRole('button', { name: 'Weiter' }).click();
  for (let i = 0; i < ARBEITSHALTUNG.length; i++) {
    await sus.locator('.antwort').nth(1).click();
    await sus.waitForTimeout(260);
  }
  await sus.getByText('Geschafft!').waitFor();
  await sus.getByRole('button', { name: 'Ergebnis anzeigen' }).click();
  await sus.locator('.note-gross').waitFor(); ok('Ergebnis mit Stärken und Tipps');
  await foto(sus, '15_sus_ergebnis');
  await sus.fill('textarea', 'Ich melde mich oft, aber nicht immer.');
  sus.once('dialog', (d) => d.accept());
  await sus.getByRole('button', { name: 'Abschicken' }).click();
  await sus.getByText('Danke! Ihr Bogen ist abgeschickt.').waitFor(); ok('Bogen abgeschickt');
  await foto(sus, '16_sus_abgeschickt');

  // zweite Person mit gleichem Vornamen
  const sus2K = await browser.newContext(handy);
  const sus2 = await sus2K.newPage(); beobachten(sus2);
  await sus2.goto(w.url + '/haffner');
  await sus2.getByRole('button', { name: '3BFP1/1' }).click();
  await sus2.getByPlaceholder('z. B. Lena M.').fill('Lena');
  await sus2.getByRole('button', { name: 'Weiter' }).click();
  await sus2.getByText('Diesen Namen gibt es in Ihrer Klasse schon').waitFor(); ok('gleicher Name → Hinweis');
  await foto(sus2, '17_sus_name_vergeben', false);
  await sus2.getByPlaceholder('z. B. Lena M.').fill('Lena K.');
  await sus2.getByRole('button', { name: 'Weiter' }).click();
  await sus2.getByText('Hallo Lena!').waitFor(); ok('mit Anfangsbuchstabe angemeldet');

  /* ---------- Rückmeldung (anonym) ---------- */
  const fbK = await browser.newContext(handy);
  await fbK.addInitScript(SCHNELLE_UHR);
  const fb = await fbK.newPage(); beobachten(fb);
  await fb.goto(w.url + '/haffner/rueckmeldung');
  await fb.getByRole('button', { name: '3BFP1/1' }).click();
  await fb.getByRole('button', { name: 'Rückmeldung starten' }).click();
  await fb.getByText('Frage 1 von').waitFor();
  await foto(fb, '20_rueckmeldung_frage', false);
  for (let i = 0; i < 40; i++) {
    if (await fb.getByText('Welche Note geben Sie').count()) break;
    if (await fb.getByText('Mehrere Antworten möglich.').count()) { await fb.getByRole('button', { name: 'Weiter' }).click(); }
    else { const kn = fb.locator('.antwort'); await kn.nth(Math.min(3, (await kn.count()) - 1)).click(); }
    await fb.waitForTimeout(260);
  }
  await fb.locator('input[aria-label=Note]').fill('2,0');
  await fb.locator('textarea').first().fill('Die Bilder im Unterricht');
  await fb.getByRole('button', { name: 'Absenden' }).click();
  await fb.getByText('Danke für Ihre Rückmeldung!').waitFor(); ok('Rückmeldung gesendet');

  /* ---------- weitere SuS über die Schnittstelle (für den Gesprächsbogen) ---------- */
  const k1 = (await (await fetch(w.url + '/api/s/haffner/start')).json()).klassen[0].id;
  const fertigMachen = async (name, eigene, begruendung, wert) => {
    const a = await post('s/haffner/anmelden', { klasse: k1, name });
    await fetch(w.url + '/api/s/haffner/bogen', { headers: { Authorization: 'Bearer ' + a.token } });
    await post('s/haffner/antwort', { antworten: Object.fromEntries(FRAGEN.map((f) => [f.id, f.krit === 'K' ? f.richtig : Math.min(wert, (f.opt ? f.opt.length : 5) - 1)])) }, a.token);
    await post('s/haffner/ah', { antworten: Object.fromEntries(ARBEITSHALTUNG.map((f) => [f.id, 2])) }, a.token);
    await post('s/haffner/abschliessen', {}, a.token);
    if (eigene) assert.ok((await post('s/haffner/abschicken', { eigene, begruendung }, a.token)).ok);
  };
  await fertigMachen('Ada', '1,7', 'Ich melde mich in fast jeder Stunde und sage meine Lösungen. Ich glaube, mein Deutsch ist besser geworden, und ich traue mich jetzt mehr. '.repeat(7), 4);
  await fertigMachen('Mohamed', '3,0', '', 1);
  await fertigMachen('Thi Hoa', null, '', 2);
  assert.ok((await post('lk/person-neu', { klasse: k1, name: 'Tom K.' }, token)).ok);

  /* ---------- Lehrkraft: Übersicht, Antworten ansehen, Excel, Gesprächsbögen ---------- */
  await lk.getByRole('button', { name: 'Übersicht' }).click();
  await lk.getByRole('button', { name: 'aktualisieren' }).click();
  await lk.getByText('Ich melde mich oft, aber nicht immer.').waitFor(); ok('Übersicht zeigt Begründung');
  assert.ok(await lk.getByText('⚠ gleicher Vorname').count() >= 1); ok('gleicher Vorname markiert');
  assert.equal(await lk.getByText('Öffnen / bewerten').count(), 0); ok('kein Lehrkraft-Bogen mehr');
  assert.equal(await lk.locator('button.pk').count(), 6); ok('Übersicht: eine Karte pro Person');
  assert.ok(await lk.locator('.pdf-karte').evaluate((k) => k.getBoundingClientRect().top < 200)); ok('PDF-Knopf ganz oben in der Übersicht');
  await foto(lk, '30_lk_uebersicht');
  await lk.getByRole('button', { name: /Abgeschickt \(/ }).click();
  assert.equal(await lk.locator('button.pk').count(), 3); ok('Filter „Abgeschickt“');
  await lk.getByRole('button', { name: /^Alle \(/ }).click();
  await lk.locator('button.pk', { hasText: 'Ada' }).click();
  await lk.locator('.gbw').waitFor();
  assert.ok(await lk.locator('.gbw-text').innerText().then((t) => t.startsWith('Ich melde mich in fast jeder Stunde'))); ok('Kurzansicht mit Begründung');
  assert.equal(await lk.locator('.gbw-item').count(), 4); ok('Kurzansicht mit den 4 Items');
  await foto(lk, '31_lk_person_kurz');
  await lk.getByRole('button', { name: 'Alle Antworten', exact: true }).click();
  await lk.getByRole('heading', { name: 'Antworten der Person' }).waitFor();
  assert.equal(await lk.locator('.teilnote').count(), 6); ok('Alle Antworten mit Teilnoten');
  await foto(lk, '31b_lk_person_alle');
  const vorher = await lk.locator('.pkopf h1').innerText();
  await lk.keyboard.press('ArrowRight');
  await lk.waitForFunction((v) => document.querySelector('.pkopf h1').innerText !== v, vorher);
  assert.ok(await lk.getByRole('heading', { name: 'Antworten der Person' }).count()); ok('Blättern zur nächsten Person (Ansicht bleibt)');
  await lk.getByRole('button', { name: '← Übersicht' }).click();
  await lk.locator('button.pk:focus').waitFor(); ok('zurück zur Karte der zuletzt angesehenen Person');
  const [dl] = await Promise.all([lk.waitForEvent('download'), lk.getByRole('button', { name: '⬇ Excel' }).click()]);
  const xlsx = path.join(AUS, 'export.xlsx');
  await dl.saveAs(xlsx); ok('Excel heruntergeladen');

  const [druck] = await Promise.all([lkKontext.waitForEvent('page'), lk.getByRole('button', { name: 'Als PDF speichern / drucken' }).click()]);
  await druck.locator('.gb').first().waitFor();
  await druck.waitForFunction(() => window.__druckfenster === 1); ok('Druckfenster öffnet sich sofort');
  assert.equal(await druck.locator('.gb-seite').count(), 3); ok('Gesprächsbögen: 6 Personen auf 3 Seiten');
  assert.equal(await druck.locator('.gb-items').count(), 4); assert.equal(await druck.getByText('Beim Ausfüllen aufgefallen').count(), 0);
  assert.equal(await druck.locator('.gb-item').count(), 16); ok('je ausgefüllter Bogen 4 Items (Stärken / Darüber sprechen)');
  await foto(druck, '34_gespraechsboegen_bildschirm');
  const masse = await druck.locator('.gb-begr').evaluateAll((b) => b.map((x) => [x.scrollHeight, x.clientHeight, x.querySelector('.gb-text').style.fontSize, x.textContent.length]));
  assert.ok(masse.every(([s, c]) => s <= c + 1), JSON.stringify(masse)); ok('Begründungen passen ins Feld');
  await foto(druck, '34_gespraechsboegen_bildschirm');
  await druck.emulateMedia({ media: 'print' });
  await druck.pdf({ path: path.join(AUS, 'gespraechsboegen_3BFP1-1.pdf'), format: 'A4', printBackground: true, preferCSSPageSize: true });
  await druck.close(); ok('Gesprächsbögen als PDF');

  await lk.getByRole('button', { name: 'Rückmeldungen an mich' }).click();
  await lk.getByText('Die Bilder im Unterricht').waitFor(); ok('Rückmeldung sofort sichtbar');
  await foto(lk, '32_lk_rueckmeldungen');

  await lk.getByRole('button', { name: 'Für die SuS' }).click();
  const [hz] = await Promise.all([lkKontext.waitForEvent('page'), lk.getByRole('button', { name: 'Handzettel 3BFP1/1' }).click()]);
  await hz.locator('.hz-qr svg').first().waitFor();
  await hz.emulateMedia({ media: 'print' });
  await hz.pdf({ path: path.join(AUS, 'handzettel_3BFP1-1.pdf'), format: 'A4', printBackground: true, margin: { top: '12mm', bottom: '12mm', left: '14mm', right: '14mm' } });
  await hz.close(); ok('Handzettel als PDF');

  await lk.getByRole('button', { name: 'Einstellungen' }).click();
  await lk.getByRole('heading', { name: 'Einstellungen' }).waitFor();
  await foto(lk, '33_lk_einstellungen');

  /* ---------- Testansicht ---------- */
  const tK = await browser.newContext(handy);
  await tK.addInitScript(SCHNELLE_UHR);
  const t = await tK.newPage(); beobachten(t);
  await t.goto(w.url + '/test');
  await t.getByText('Testansicht').first().waitFor();
  await t.getByRole('button', { name: '3BFP1/1' }).click();
  await t.getByPlaceholder('z. B. Lena M.').fill('Test');
  await t.getByRole('button', { name: 'Weiter' }).click();
  await t.getByText('Hallo Test!').waitFor();
  await foto(t, '40_test_uebersicht');
  await t.getByRole('button', { name: 'Starten' }).click();
  for (let i = 0; i < FRAGEN.length + ARBEITSHALTUNG.length + 2; i++) {
    if (await t.getByText('Geschafft!').count()) break;
    if (await t.getByText('Fragen zur Arbeitshaltung').count()) { await t.getByRole('button', { name: 'Weiter' }).click(); await t.waitForTimeout(100); continue; }
    const frage = await t.locator('.frage').textContent();
    const kontrolle = /tippen Sie (bei dieser Aussage )?„([^“]+)“/.exec(frage);
    if (kontrolle) await t.locator('.antwort', { hasText: kontrolle[2] }).first().click();
    else { const kn = t.locator('.antwort:not(.extra)'); await kn.nth(Math.min(2, (await kn.count()) - 1)).click(); }
    await t.waitForTimeout(240);
  }
  await t.getByRole('button', { name: 'Ergebnis anzeigen' }).click();
  await t.locator('.note-gross').waitFor(); ok('Testansicht bis zum Ergebnis');
  await foto(t, '41_test_ergebnis');
  const lkDaten = await (await fetch(w.url + '/api/lk/alles', { headers: { Authorization: 'Bearer ' + token } })).json();
  assert.ok(!lkDaten.personen.some((p) => p.name === 'Test')); ok('Testansicht hat nichts gespeichert');

  /* ---------- Verwaltung ---------- */
  const vK = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await vK.addInitScript(DRUCK_MERKEN);
  const v = await vK.newPage(); beobachten(v);
  await v.goto(w.url + '/verwaltung/');
  await v.getByText('Verwaltung einrichten').waitFor();
  const vp = v.locator('input[type=password]');
  await vp.nth(0).fill('geheim-1234'); await vp.nth(1).fill('geheim-1234');
  await v.getByRole('button', { name: 'Festlegen' }).click();
  await v.getByText('Lehrkraft-Bereiche (1)').waitFor(); ok('Verwaltung eingerichtet, Liste');
  await foto(v, '50_verwaltung');
  // Bereich für eine Kollegin anlegen und ihre Handzettel drucken
  await v.getByText('+ Bereich für eine Kollegin / einen Kollegen anlegen').click();
  await v.getByPlaceholder('z. B. Haffner').fill('Probst');
  assert.equal(await v.locator('#anlegen input[type=text]').nth(1).inputValue(), 'probst'); ok('Adresse wird vorgeschlagen');
  await v.locator('#anlegen input[inputmode=numeric]').fill('1234');
  await v.locator('#anlegen textarea').fill('3BFP1/1\n3BFP2/2\nFPLT1');
  await v.getByRole('button', { name: 'Bereich anlegen' }).click();
  await v.getByText('Bereich für Frau Probst ist angelegt.').waitFor();
  await v.getByText('Lehrkraft-Bereiche (2)').waitFor(); ok('Verwaltung legt Bereich für Kollegin an');
  await foto(v, '51_verwaltung_angelegt');
  const [vh] = await Promise.all([v.context().waitForEvent('page'), v.getByRole('button', { name: 'Handzettel aller Klassen drucken' }).click()]);
  await vh.locator('.hz-qr svg').first().waitFor();
  assert.equal(await vh.locator('section.hz').count(), 3); assert.ok(await vh.getByText('bei Frau Probst').count()); ok('Handzettel der Kollegin aus der Verwaltung');
  await vh.close();
  // Die Kollegin meldet sich an und wird gebeten, die PIN zu ändern
  const mK = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const m = await mK.newPage(); beobachten(m);
  await m.goto(w.url + '/lehrkraft/');
  await m.locator('input[type=password]').fill('KBS'); await m.getByRole('button', { name: 'Weiter' }).click();
  await m.getByRole('button', { name: 'Frau Probst' }).click();
  await m.locator('input[aria-label=PIN]').fill('1234'); await m.getByRole('button', { name: 'Anmelden' }).click();
  await m.getByText('Ihre PIN hat Herr Klawitter für Sie festgelegt.').waitFor();
  await foto(m, '52_kollegin_erster_start');
  await m.getByRole('button', { name: 'PIN ändern' }).click();
  await m.locator('input[data-pin=alt]').fill('1234'); await m.locator('input[data-pin=alt]').locator('xpath=following::input[1]').fill('5678');
  await m.getByRole('button', { name: 'PIN ändern' }).click();
  await m.getByText('PIN geändert.').waitFor();
  await m.getByRole('button', { name: 'Übersicht' }).click();
  assert.equal(await m.getByText('Ihre PIN hat Herr Klawitter für Sie festgelegt.').count(), 0); ok('Kollegin ändert PIN, Hinweis verschwindet');

  /* ---------- Startseite, unbekannte Adresse ---------- */
  const s = await (await browser.newContext(handy)).newPage(); beobachten(s);
  await s.goto(w.url + '/');
  await s.getByText('Zum Lehrkraft-Bereich').waitFor();
  await foto(s, '60_startseite');
  await s.goto(w.url + '/gibtsnicht');
  await s.getByText('Diese Adresse gibt es nicht').waitFor(); ok('unbekannte Adresse → Hinweis');

  const echt = fehlerImBrowser.filter((f) => !/Failed to load resource: the server responded with a status of 40[49]/.test(f));
  assert.deepEqual(echt, [], 'Fehler im Browser: ' + echt.join(' | ')); ok('keine Fehler in der Browser-Konsole');
  console.log(`\n${n} Prüfungen bestanden. Bilder in tests/ausgabe/`);
} catch (e) {
  console.error('\n✗ FEHLER nach', n, 'Prüfungen:', e);
  if (fehlerImBrowser.length) console.error('Browser:', fehlerImBrowser);
  process.exitCode = 1;
} finally {
  await browser.close();
  w.beenden();
}
