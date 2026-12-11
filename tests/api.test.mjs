/* Ende-zu-Ende-Test der Schnittstelle (ohne Browser):  node tests/api.test.mjs */
import assert from 'node:assert/strict';
import { workerNachbauen } from './nachbau.mjs';
import { FRAGEN, ARBEITSHALTUNG, FEEDBACK, auswerten, GEWICHTE_STANDARD, gespraechsItems } from '../worker/src/katalog.js';
import { LOESCHFRIST_MS } from '../worker/src/hilfen.js';

const w = await workerNachbauen();
async function api(pfad, { methode = 'GET', daten, kopf = {}, ip } = {}) {
  const r = await fetch(w.url + '/api/' + pfad, { method: methode, headers: { 'Content-Type': 'application/json', ...kopf, ...(ip ? { 'x-test-ip': ip } : {}) },
    body: daten ? JSON.stringify(daten) : undefined });
  const j = await r.json();
  return { status: r.status, ...j };
}
const post = (pfad, daten, kopf, ip) => api(pfad, { methode: 'POST', daten, kopf, ip });
const mitToken = (t) => ({ Authorization: 'Bearer ' + t });
let n = 0; const ok = (name) => { n++; console.log('✓', name); };

// Alle Fragen beantworten (Antwort w je Frage, Kontrollfragen richtig)
const alleAntworten = (w0 = 3) => Object.fromEntries(FRAGEN.map((f) => [f.id, f.krit === 'K' ? f.richtig : Math.min(w0, (f.opt ? f.opt.length : 5) - 1)]));

try {
  /* ---------- Katalog, Testansicht ---------- */
  const kat = await api('katalog');
  const roh = JSON.stringify(kat);
  assert.ok(!roh.includes('"p":') && !roh.includes('"pol"') && !roh.includes('"richtig":')); ok('Katalog für Handys ohne Punkte/Polung');
  assert.ok(kat.fragen.find((f) => f.id === 'A6').bild); ok('A6 hat das Einstiegsbild');

  assert.equal((await post('test/auswerten', { antworten: { R1: 2 } })).status, 409); ok('Testansicht: unvollständig abgelehnt');
  const ta = await post('test/auswerten', { antworten: alleAntworten(3) });
  assert.equal(ta.selbst, auswerten(alleAntworten(3), GEWICHTE_STANDARD).note); assert.ok(ta.rueckmeldung); ok('Testansicht rechnet (' + ta.selbst + ')');
  const objekteVorher = w.env.BEREICH.objekte.size + w.env.VERZEICHNIS.objekte.size;

  /* ---------- Lehrkraft: Schulpasswort, anlegen, anmelden ---------- */
  assert.equal((await post('lk/schule', { schule: 'falsch' })).status, 401); ok('falsches Schulpasswort abgelehnt');
  let s = await post('lk/schule', { schule: 'kbs' }); assert.ok(s.ok); assert.deepEqual(s.lehrkraefte, []); ok('Schulpasswort ohne Groß/klein, Liste leer');
  assert.equal(w.env.BEREICH.objekte.size, 0); assert.equal(objekteVorher, 0); ok('Testansicht hat nichts gespeichert');
  assert.equal((await post('lk/anlegen', { schule: 'KBS', anrede: 'Frau', name: 'Haffner', pin: '12' })).status, 400); ok('PIN muss 4 Ziffern haben');
  assert.equal((await post('lk/anlegen', { schule: 'KBS', anrede: 'Frau', name: 'Test', slug: 'test', pin: '1234' })).status, 400); ok('reservierte Adresse abgelehnt');
  const vor = await post('lk/vorschlag', { schule: 'KBS', name: 'Katharina Haffner' }); assert.equal(vor.slug, 'haffner'); ok('Adressvorschlag aus dem Nachnamen');
  const h = await post('lk/anlegen', { schule: 'KBS', anrede: 'Frau', name: 'Haffner', pin: '1234', klassen: ['3BFP1/1', '3BFP1/2', '3BFP1/1', ''] });
  assert.ok(h.ok, JSON.stringify(h)); assert.equal(h.lehrkraft.slug, 'haffner'); assert.equal(h.lehrkraft.lehrkraftDativ, 'Frau Haffner'); ok('Bereich Frau Haffner angelegt');
  const H = mitToken(h.token);
  const lk = (pfad, daten, T = H) => (daten ? post('lk/' + pfad, daten, T) : api('lk/' + pfad, { kopf: T }));
  let alles = await lk('alles'); assert.deepEqual(alles.einst.klassen.map((k) => k.name), ['3BFP1/1', '3BFP1/2']); ok('Klassen beim Anlegen übernommen (ohne Doppelte)');
  assert.equal(alles.einst.annahme, true); assert.equal(alles.einst.arbeitshaltung, true);
  const k1 = alles.einst.klassen[0].id, k2 = alles.einst.klassen[1].id;

  const m2 = await post('lk/anlegen', { schule: 'KBS', anrede: 'Herr', name: 'Klaus Haffner', pin: '9999', klassen: ['3BFP2/1'] });
  assert.equal(m2.lehrkraft.slug, 'haffner2'); assert.equal(m2.lehrkraft.lehrkraftDativ, 'Herrn Klaus Haffner'); ok('zweite Adresse haffner2, Dativ „Herrn …“');
  assert.equal((await post('lk/anlegen', { schule: 'KBS', anrede: 'Herr', name: 'X Y', slug: 'haffner', pin: '1111' })).status, 409); ok('vergebene Adresse abgelehnt');
  const M = mitToken(m2.token);

  s = await post('lk/schule', { schule: 'KBS' }); assert.equal(s.lehrkraefte.length, 2); assert.ok(!JSON.stringify(s).includes('"pin"')); ok('Liste ohne PIN-Prüfwerte');
  for (let i = 0; i < 5; i++) assert.equal((await post('lk/anmelden', { schule: 'KBS', id: h.lehrkraft.id, pin: '0000' })).status, 401);
  assert.equal((await post('lk/anmelden', { schule: 'KBS', id: h.lehrkraft.id, pin: '1234' })).status, 429); ok('5 falsche PINs → Bereich gesperrt');
  const m3 = await post('lk/anmelden', { schule: 'KBS', id: m2.lehrkraft.id, pin: '9999' }); assert.ok(m3.token); ok('Anmeldung mit PIN');
  assert.equal((await api('lk/alles', { kopf: mitToken('x'.repeat(32)) })).status, 401); ok('falsches Token abgelehnt');

  /* ---------- SuS ---------- */
  assert.equal((await api('s/gibtsnicht/start')).status, 404); ok('unbekannte Adresse → 404');
  const st = await api('s/haffner/start'); assert.equal(st.lehrkraft, 'Frau Haffner'); assert.equal(st.klassen.length, 2); ok('SuS-Start zeigt Lehrkraft und Klassen');
  const an = (name, klasse = k1) => post('s/haffner/anmelden', { klasse, name });
  const lena = await an('Lena'); assert.ok(lena.token); ok('Anmeldung nur mit Vorname');
  assert.equal((await an('lena')).grund, 'vergeben'); ok('genau gleicher Name → vergeben');
  const lenaM = await an('Lena M.'); assert.ok(lenaM.token); ok('„Lena M.“ zusätzlich möglich');
  assert.equal((await an('lena m')).grund, 'vergeben');
  assert.ok((await an('Lena K.', k2)).token);
  assert.equal((await an('Lena', k2)).grund, 'initial-noetig'); ok('gleicher Vorname ohne Buchstaben → Anfangsbuchstabe nötig');
  assert.ok((await an('Lena S.', k2)).token); ok('mit Anfangsbuchstabe möglich');
  assert.equal((await an('<script>')).status, 400); ok('ungültiger Name abgelehnt');

  const L = mitToken(lena.token);
  const sus = (pfad, daten, T = L) => (daten ? post('s/haffner/' + pfad, daten, T) : api('s/haffner/' + pfad, { kopf: T }));
  let ich = await sus('ich'); assert.equal(ich.name, 'Lena'); assert.equal(ich.lehrkraftDativ, 'Frau Haffner'); assert.equal(ich.bogen.status, 'neu'); ok('ich');
  let b = await sus('bogen'); assert.equal(b.reihenfolge.length, FRAGEN.length); assert.ok(b.ahNoetig); ok('Bogen angelegt, Arbeitshaltung nötig');
  assert.equal((await sus('antwort', { antworten: { R1: 9 } })).status, 400); ok('ungültige Antwort abgelehnt');
  assert.equal((await sus('abschliessen', {})).status, 409); ok('unvollständig → nicht abschließbar');
  assert.ok((await sus('antwort', { antworten: alleAntworten(3), zuSchnell: 2 })).ok);
  assert.equal((await sus('abschliessen', {})).status, 409); ok('ohne Arbeitshaltung nicht abschließbar');
  assert.ok((await sus('ah', { antworten: Object.fromEntries(ARBEITSHALTUNG.map((f) => [f.id, 1])) })).fertig);
  const ab = await sus('abschliessen', {}); assert.equal(ab.selbst, auswerten(alleAntworten(3)).note); assert.ok(ab.rueckmeldung.tipps); ok('Ergebnis ' + ab.selbst);
  assert.equal((await sus('antwort', { antworten: { R1: 1 } })).status, 409); ok('nach dem Ergebnis keine Änderung');
  assert.equal((await sus('abschicken', { eigene: '2,55' })).status, 400);
  assert.ok((await sus('abschicken', { eigene: '2,5', begruendung: 'Ich melde mich oft.' })).ok); ok('eigene Note abgeschickt');
  assert.equal((await sus('neu', {})).status, 409); ok('nach Antworten kein Neu-Anmelden');

  /* ---------- Lehrkraft: Übersicht, Antworten ansehen, Person eintragen ---------- */
  alles = await lk('alles');
  const pl = alles.personen.find((p) => p.name === 'Lena');
  assert.equal(pl.status, 'abgeschickt'); assert.equal(pl.eigene, 2.5); assert.equal(pl.selbst, ab.selbst); assert.equal(pl.begruendung, 'Ich melde mich oft.'); ok('Übersicht zeigt Stand, beide Noten, Begründung');
  assert.equal((await lk('alles', null, mitToken(m3.token))).personen.length, 0); ok('andere Lehrkraft sieht keine fremden SuS');
  assert.equal((await lk('bewerten', { pid: pl.pid, antworten: { R1: 1 } })).status, 404); ok('Lehrkraft-Bogen gibt es nicht mehr');
  const pers = await lk('person?pid=' + pl.pid); assert.ok(pers.person.sus.auswertung.note); assert.ok(!('lk' in pers.person)); ok('Person-Ansicht (nur Antworten der Person)');
  {
    // Bogen ab.selbst, eigene 2,5 → Unterschied ≥ 1 → 1 Stärke + 3 Gesprächsanlässe, nie zwei aus demselben Kriterium, keine Grenzfälle
    const it = pers.person.sus.items, d = Math.round((ab.selbst - 2.5) * 10) / 10;
    assert.equal(it.length, 4);
    const nS = it.filter((x) => x.art === 'staerke').length;
    assert.equal(nS, d >= 1 ? 1 : d <= -1 ? 3 : 2);
    const krit = it.map((x) => FRAGEN.find((f) => f.id === x.id).krit);
    assert.equal(new Set(krit).size, 4);
    assert.ok(!it.some((x) => ['P1', 'Z4', 'T4', 'T5', 'A3', 'AK6'].includes(x.id)));
    assert.ok(it.every((x) => x.frage && x.antwort));
    ok(`4 Items für den Gesprächsbogen (${nS} Stärke(n), Unterschied ${d})`);
    const it2 = gespraechsItems(alleAntworten(3), 3.0, 3.0);
    assert.equal(it2.filter((x) => x.art === 'staerke').length, 2); ok('ohne Unterschied: 2 Stärken + 2 Anlässe');
    const it3 = gespraechsItems(alleAntworten(1), 4.5, 6.0);
    assert.equal(it3.filter((x) => x.art === 'staerke').length, 3); ok('schlechter eingeschätzt: 3 Stärken + 1 Anlass');
  }
  const kv = await lk('klasse-voll?klasse=' + k1); assert.ok(kv.personen.length >= 2); assert.equal(kv.lehrkraft, 'Frau Haffner'); assert.ok(kv.runde); ok('Daten für Gesprächsbögen');
  assert.ok((await lk('freigeben', { pid: pl.pid })).ok); ich = await sus('ich'); assert.equal(ich.bogen.status, 'offen'); ok('Bogen wieder freigegeben');

  const tom = await lk('person-neu', { klasse: k1, name: 'Tom K.' }); assert.ok(tom.pid); ok('Person von Hand eingetragen');
  assert.equal((await lk('person-neu', { klasse: k1, name: 'tom k' })).status, 409);
  const tomS = await an('Tom K.'); assert.ok(tomS.token); ok('SuS übernimmt den eingetragenen Namen');
  alles = await lk('alles'); assert.equal(alles.personen.filter((p) => p.name === 'Tom K.').length, 1); assert.ok(alles.personen.find((p) => p.name === 'Tom K.').geraet);
  assert.equal((await an('Tom K.')).grund, 'vergeben'); ok('danach nicht noch einmal übernehmbar');
  // Neu anmelden (Tippfehler): eingetragene Person wird wieder frei
  assert.ok((await sus('neu', {}, mitToken(tomS.token))).ok);
  assert.ok((await an('Tom K.')).token); ok('Neu-Anmelden gibt den Namen wieder frei');
  const tipp = await an('Mohamed'); assert.ok((await sus('neu', {}, mitToken(tipp.token))).ok);
  alles = await lk('alles'); assert.ok(!alles.personen.some((p) => p.name === 'Mohamed')); ok('Neu-Anmelden ohne Antworten löscht den Eintrag');

  /* ---------- Arbeitshaltung aus ---------- */
  assert.ok((await lk('einstellungen', { arbeitshaltung: false })).ok);
  const ada = await an('Ada'); const A = mitToken(ada.token);
  b = await sus('bogen', null, A); assert.equal(b.ahNoetig, false);
  await sus('antwort', { antworten: alleAntworten(1) }, A);
  assert.ok((await sus('abschliessen', {}, A)).ok); ok('ohne Arbeitshaltung abschließbar, wenn ausgeschaltet');

  /* ---------- Gewichtung ---------- */
  assert.equal((await lk('einstellungen', { gewichte: { R: 0, T: 0, A: 0, AK: 0, Z: 0, P: 0 } })).status, 400);
  const g = await lk('einstellungen', { gewichte: { R: 10, T: 10, A: 10, AK: 50, Z: 10, P: 10 } }); assert.equal(g.einst.gewichte.AK, 50);
  assert.equal((await lk('einstellungen', { gewichteStandard: true })).einst.gewichte.AK, 35); ok('Gewichtung ändern und zurücksetzen');

  /* ---------- Rückmeldung an die Lehrkraft ---------- */
  const fbA = Object.fromEntries(FEEDBACK.map((f) => [f.id, f.kontrolle ? f.richtig : 1]));
  fbA.F6n = [0, 2];
  const geraet = 'A'.repeat(24);
  assert.equal((await api(`s/haffner/fb/status?klasse=${k1}&geraet=${geraet}`)).gesendet, false);
  assert.ok((await post('s/haffner/fb/senden', { klasse: k1, geraet, antworten: fbA, note: '2,3', bleiben: 'Bilder', aendern: '', nachTexte: { F6n: 'laut' } })).ok);
  assert.equal((await post('s/haffner/fb/senden', { klasse: k1, geraet, antworten: fbA })).grund, 'schon-gesendet'); ok('Rückmeldung einmal je Handy und Klasse');
  const fb = await lk('feedback'); assert.equal(fb.eintraege[0].n, 1); assert.equal(fb.eintraege[0].noten['2.3'], 1); assert.ok(fb.eintraege[0].nach.F6n); ok('Rückmeldung sofort sichtbar');
  assert.ok(fb.fragen.some((f) => f.id === 'F16')); ok('neue Frage „Ich lerne viel“ dabei');

  /* ---------- Annahme aus ---------- */
  assert.ok((await lk('einstellungen', { annahme: false })).ok);
  assert.equal((await an('Neu')).grund, 'geschlossen'); assert.equal((await sus('antwort', { antworten: { R1: 1 } })).grund, 'geschlossen');
  assert.equal((await post('s/haffner/fb/senden', { klasse: k1, geraet: 'B'.repeat(24), antworten: fbA })).grund, 'geschlossen'); ok('Annahme aus: alles geschlossen');
  assert.ok((await lk('einstellungen', { annahme: true })).ok);

  /* ---------- Export ---------- */
  const ex = await lk('export'); assert.ok(ex.personen.length >= 3); assert.ok(ex.personen.every((p) => p.klasse && !('lehrkraft' in p))); ok('Export-Daten');

  /* ---------- Klassen ändern ---------- */
  const kl = await lk('klassen', { klassen: [{ id: k1, name: '3BFP1/1' }, { name: '3BFP1/3' }] });
  assert.ok(kl.ok); alles = await lk('alles'); assert.ok(!alles.personen.some((p) => p.klasse === k2)); ok('entfernte Klasse: Personen gelöscht');
  assert.equal((await lk('klassen', { klassen: [{ name: '3BFP1/1' }, { name: '3BFP1/1' }] })).status, 400); ok('doppelte Klassen abgelehnt');

  /* ---------- Name ändern ---------- */
  assert.ok((await lk('profil', { anrede: 'Frau', name: 'Dr. Haffner' })).ok);
  assert.equal((await api('s/haffner/start')).lehrkraft, 'Frau Dr. Haffner'); ok('Name geändert, Adresse bleibt');
  assert.equal((await lk('pin', { alt: '0000', neu: '2222' })).status, 401);

  /* ---------- automatische Löschung nach ~6 Monaten ---------- */
  const roh2 = w.objekt('BEREICH', 'bereich:' + h.lehrkraft.id);
  const e0 = await roh2.s.get('einst'); e0.zuletzt = Date.now() - LOESCHFRIST_MS - 1000; await roh2.s.put('einst', e0);
  await roh2.alarm();
  alles = await lk('alles'); assert.equal(alles.personen.length, 0); assert.equal(alles.einst.klassen.length, 2);
  assert.equal((await lk('feedback')).eintraege.length, 0); ok('Alarm löscht SuS-Daten, Klassen bleiben');

  /* ---------- Neue Runde ---------- */
  await an('Kim'); assert.equal((await lk('alles')).personen.length, 1);
  const rn = await lk('runde-neu', { name: '2. Halbjahr 2026/27' }); assert.equal(rn.einst.runde.name, '2. Halbjahr 2026/27');
  assert.equal((await lk('alles')).personen.length, 0); ok('neue Runde löscht SuS-Daten');

  /* ---------- Verwaltung ---------- */
  assert.equal((await api('v/status')).eingerichtet, false);
  assert.equal((await api('v/liste', { kopf: { 'X-Passwort': 'irgendwas' } })).grund, 'nicht-eingerichtet');
  assert.equal((await post('v/einrichten', { passwort: 'kurz' })).status, 400);
  assert.ok((await post('v/einrichten', { passwort: 'geheim-1234' })).ok);
  assert.equal((await post('v/einrichten', { passwort: 'anderes-1234' })).status, 409); ok('Verwaltungs-Passwort nur einmal festlegbar');
  const V = { 'X-Passwort': 'geheim-1234' };
  assert.equal((await api('v/liste', { kopf: { 'X-Passwort': 'falsch' } })).status, 401);
  const vl = await api('v/liste', { kopf: V }); assert.equal(vl.lehrkraefte.length, 2); assert.ok(vl.lehrkraefte[0].stats); ok('Verwaltung: Liste mit Kennzahlen');
  assert.ok(!JSON.stringify(vl).includes('Lena')); ok('Verwaltung sieht keine SuS-Namen');
  assert.ok((await post('v/pin', { id: h.lehrkraft.id, pin: '4321' }, V)).ok);
  assert.equal((await lk('alles')).status, 401); ok('PIN zurückgesetzt, alte Anmeldungen ungültig');
  assert.ok((await post('lk/anmelden', { schule: 'KBS', id: h.lehrkraft.id, pin: '4321' })).token); ok('Anmeldung mit neuer PIN (Sperre aufgehoben)');
  {
    // Bereich für eine Kollegin über die Verwaltung anlegen
    assert.equal((await post('v/anlegen', { anrede: 'Frau', name: 'Probst', slug: 'probst', pin: '1234', klassen: ['3BFP1/1'] }, { 'X-Passwort': 'falsch' })).status, 401);
    const va = await post('v/anlegen', { anrede: 'Frau', name: 'Probst', slug: 'probst', pin: '1234', klassen: ['3BFP1/1', '3BFP2/2', 'FPLT1'] }, V);
    assert.ok(va.ok, JSON.stringify(va)); assert.ok(!va.token); assert.equal(va.lehrkraft.lehrkraftDativ, 'Frau Probst'); ok('Verwaltung legt Bereich für Kollegin an (ohne Anmeldung)');
    assert.equal((await post('v/anlegen', { anrede: 'Frau', name: 'Probst', slug: 'probst', pin: '1234' }, V)).grund, 'slug-vergeben'); ok('Adresse doppelt → Vorschlag');
    const st = await api('s/probst/start'); assert.deepEqual(st.klassen.map((k) => k.name), ['3BFP1/1', '3BFP2/2', 'FPLT1']); ok('Klassen der Kollegin für die SuS sichtbar');
    const hz = await api('v/handzettel?id=' + va.lehrkraft.id, { kopf: V }); assert.equal(hz.einst.klassen.length, 3); assert.equal(hz.lehrkraft.slug, 'probst'); assert.ok(hz.einst.runde.name);
    assert.equal((await api('v/handzettel?id=' + va.lehrkraft.id, { kopf: { 'X-Passwort': 'falsch' } })).status, 401); ok('Handzettel-Daten nur für die Verwaltung');
    const an = await post('lk/anmelden', { schule: 'KBS', id: va.lehrkraft.id, pin: '1234' });
    const MT = { Authorization: 'Bearer ' + an.token };
    assert.equal((await api('lk/alles', { kopf: MT })).lehrkraft.pinVonVerwaltung, true); ok('Kollegin meldet sich an, wird um neue PIN gebeten');
    assert.ok((await post('lk/pin', { alt: '1234', neu: '8642' }, MT)).ok);
    assert.equal((await api('lk/alles', { kopf: MT })).lehrkraft.pinVonVerwaltung, false); ok('nach eigener PIN kein Hinweis mehr');
    assert.ok((await post('v/loeschen', { id: va.lehrkraft.id }, V)).ok);
  }
  assert.ok((await post('v/loeschen', { id: m2.lehrkraft.id }, V)).ok);
  assert.equal((await api('s/haffner2/start')).status, 404); assert.equal((await post('lk/schule', { schule: 'KBS' })).lehrkraefte.length, 1); ok('Bereich gelöscht');

  console.log(`\n${n} Prüfungen bestanden.`);
} catch (e) {
  console.error('\n✗ FEHLER nach', n, 'Prüfungen:', e);
  process.exitCode = 1;
} finally {
  w.beenden();
}
