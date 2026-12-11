/* Durable Object „Bereich“: alles einer Lehrkraft – ihre Klassen, die Bögen ihrer SuS, ihre eigenen Einschätzungen
 * und die anonymen Rückmeldungen an sie. Jede Lehrkraft hat ein eigenes Objekt (idFromName('bereich:' + id)),
 * deshalb sieht keine Lehrkraft die Daten einer anderen.
 *
 * Schlüssel:  einst → { profil, klassen, annahme, arbeitshaltung, gewichte, runde, zuletzt }
 *             p:<pid> → Person { pid, klasse, name, vonLk, geraet, erstellt }   tok:<token> → pid
 *             b:<pid> → Bogen der Person   lk:<pid> → Einschätzung der Lehrkraft
 *             fb:<klasseId> → Summen der Rückmeldungen   fbg:<klasseId>:<prüfwert> → „dieses Handy hat schon gesendet“
 * SuS-Daten werden gelöscht, wenn der Bereich etwa 6 Monate nicht genutzt wurde (Alarm), die Einstellungen bleiben.
 */
import { DurableObject } from 'cloudflare:workers';
import {
  FRAGEN, NOTEN_FRAGEN, ARBEITSHALTUNG, FEEDBACK, KRITERIEN, GEWICHTE_STANDARD,
  frage, antwortGueltig, auswerten, auffaelligkeiten, feedbackGueltig, nachfrageGueltig, nachfragen, punkte, rueckmeldung
} from './katalog.js';
import {
  zufall, TOKEN_ZEICHEN, TOKEN_MUSTER, ID_MUSTER, GERAET_MUSTER, KLASSE_MUSTER, NAME_MUSTER, noteLesen, text,
  nameSauber, namePruefen, nameNorm, hmacSchluessel, hmacHex, rundeStandard, reihenfolgeNeu, LOESCHFRIST_MS
} from './hilfen.js';

const MAX_PERSONEN = 400;
const MAX_KLASSEN = 20;
const BOGEN_LEER = () => ({ reihenfolge: null, seed: null, antworten: {}, zuSchnell: 0, status: 'neu', ah: { antworten: {}, fertig: false } });

export class Bereich extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.ctx = ctx; this.env = env; }
  get s() { return this.ctx.storage; }

  async hmac(t, laenge = 32) {
    if (!this._schluessel) this._schluessel = await hmacSchluessel(this.s);
    return hmacHex(this._schluessel, t, laenge);
  }

  async einst() {
    const e = (await this.s.get('einst')) || {};
    return {
      profil: e.profil || null,
      klassen: e.klassen || [],
      annahme: e.annahme !== false,
      arbeitshaltung: e.arbeitshaltung !== false,
      gewichte: { ...GEWICHTE_STANDARD, ...(e.gewichte || {}) },
      runde: e.runde || { name: rundeStandard(), start: Date.now() },
      zuletzt: e.zuletzt || null
    };
  }
  async einstSpeichern(neu) { await this.s.put('einst', neu); }

  // Nutzung merken (höchstens stündlich gespeichert) und die automatische Löschung nach ~6 Monaten neu planen
  async genutzt() {
    const e = (await this.s.get('einst')) || {};
    const jetzt = Date.now();
    if (e.zuletzt && jetzt - e.zuletzt < 3600000) return;
    e.zuletzt = jetzt;
    await this.s.put('einst', e);
    await this.s.setAlarm(jetzt + LOESCHFRIST_MS);
  }

  async alarm() {
    const e = (await this.s.get('einst')) || {};
    const jetzt = Date.now();
    if (e.zuletzt && jetzt - e.zuletzt < LOESCHFRIST_MS - 3600000) { await this.s.setAlarm(e.zuletzt + LOESCHFRIST_MS); return; }
    await this.susDatenLoeschen();
    e.geloeschtAutomatisch = jetzt;
    await this.s.put('einst', e);
  }

  async alleSchluessel(praefix) { return [...(await this.s.list({ prefix: praefix })).keys()]; }
  async loeschen(keys) { for (let i = 0; i < keys.length; i += 100) await this.s.delete(keys.slice(i, i + 100)); }

  // Alle SuS-Daten weg (Personen, Bögen, Einschätzungen, Anmeldungen, Rückmeldungen) – Einstellungen und Klassen bleiben
  async susDatenLoeschen() {
    for (const p of ['p:', 'b:', 'lk:', 'tok:', 'fb:', 'fbg:']) await this.loeschen(await this.alleSchluessel(p));
  }

  async personen() { return [...(await this.s.list({ prefix: 'p:' })).values()]; }

  /* ===================== Profil und Verwaltung ===================== */
  async profilSetzen(profil, klassenNamen) {
    const e = (await this.s.get('einst')) || {};
    e.profil = { anrede: profil.anrede, name: profil.name, slug: profil.slug, lehrkraft: profil.lehrkraft, lehrkraftDativ: profil.lehrkraftDativ };
    if (Array.isArray(klassenNamen) && !e.klassen) {
      e.klassen = [];
      for (const n of klassenNamen) {
        const name = text(n, 20);
        if (KLASSE_MUSTER.test(name) && !e.klassen.some((k) => k.name === name) && e.klassen.length < MAX_KLASSEN) e.klassen.push({ id: zufall(6), name });
      }
    }
    if (!e.runde) e.runde = { name: rundeStandard(), start: Date.now() };
    await this.s.put('einst', e);
    await this.genutzt();
    return { ok: true };
  }

  async stats() {
    const e = await this.einst();
    const ps = await this.personen();
    let abgeschickt = 0;
    for (const p of ps) { const b = await this.s.get('b:' + p.pid); if (b && b.status === 'abgeschickt') abgeschickt++; }
    let rueckmeldungen = 0;
    for (const agg of (await this.s.list({ prefix: 'fb:' })).values()) rueckmeldungen += agg.n || 0;
    return { klassen: e.klassen.length, personen: ps.length, abgeschickt, rueckmeldungen, zuletzt: e.zuletzt, annahme: e.annahme };
  }

  async allesLoeschen() { await this.s.deleteAlarm(); await this.s.deleteAll(); return { ok: true }; }

  /* ===================== SuS ===================== */
  async start() {
    const e = await this.einst();
    return { ok: true, ...this.profilFuerSus(e), annahme: e.annahme, klassen: e.klassen.map((k) => ({ id: k.id, name: k.name })) };
  }

  profilFuerSus(e) {
    const p = e.profil || {};
    return { lehrkraft: p.lehrkraft || 'Ihre Lehrkraft', lehrkraftDativ: p.lehrkraftDativ || 'Ihrer Lehrkraft', slug: p.slug || '' };
  }

  async anmelden(klasseId, name) {
    const e = await this.einst();
    if (!e.annahme) return { ok: false, grund: 'geschlossen' };
    const klasse = e.klassen.find((k) => k.id === klasseId);
    const n = nameSauber(name);
    if (!klasse || !NAME_MUSTER.test(n) || n.length < 2) return { ok: false, grund: 'ungueltig' };
    const ps = await this.personen();
    const inKlasse = ps.filter((p) => p.klasse === klasse.id);
    // Von der Lehrkraft schon eingetragen und noch an keinem Handy angemeldet? Dann übernimmt die Person diesen Eintrag.
    const vorgemerkt = inKlasse.find((p) => nameNorm(p.name) === nameNorm(n) && p.vonLk && !p.geraet);
    let person;
    if (vorgemerkt) {
      person = { ...vorgemerkt, geraet: true };
    } else {
      const fehler = namePruefen(n, inKlasse.map((p) => p.name));
      if (fehler) return { ok: false, grund: fehler };
      if (ps.length >= MAX_PERSONEN) return { ok: false, grund: 'voll' };
      person = { pid: zufall(10), klasse: klasse.id, name: n, geraet: true, erstellt: Date.now() };
    }
    const token = zufall(32, TOKEN_ZEICHEN);
    await this.s.put({ ['p:' + person.pid]: person, ['tok:' + token]: person.pid });
    await this.genutzt();
    return { ok: true, token, name: person.name, klasse: klasse.name };
  }

  async sitzung(token) {
    if (!TOKEN_MUSTER.test(String(token || ''))) return null;
    const pid = await this.s.get('tok:' + token);
    if (!pid) return null;
    const person = await this.s.get('p:' + pid);
    if (!person) return null;
    const e = await this.einst();
    const klasse = e.klassen.find((k) => k.id === person.klasse);
    if (!klasse) return null;
    const b = (await this.s.get('b:' + pid)) || BOGEN_LEER();
    return { e, person, klasse, b, schl: 'b:' + pid };
  }

  zusammenfassung(b) {
    const beantwortet = FRAGEN.filter((f) => b.antworten[f.id] !== undefined).length;
    return { status: b.status, beantwortet, gesamt: FRAGEN.length, selbst: b.selbst ?? null, eigene: b.eigene ?? null };
  }

  async ich(token) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    return { ok: true, name: z.person.name, klasse: z.klasse.name, offen: z.e.annahme, bogen: this.zusammenfassung(z.b),
      ...this.profilFuerSus(z.e), runde: z.e.runde.name };
  }

  // Bogen holen (und beim ersten Mal anlegen)
  async bogen(token) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    const { b, e } = z;
    if (!b.reihenfolge) {
      if (!e.annahme) return { ok: false, grund: 'geschlossen' };
      Object.assign(b, { reihenfolge: reihenfolgeNeu(), seed: zufall(8), status: 'offen', start: Date.now() });
      await this.s.put(z.schl, b);
      await this.genutzt();
    }
    const ahNoetig = e.arbeitshaltung && !b.ah.fertig;
    const rm = b.status !== 'offen' ? rueckmeldung(b.antworten, e.gewichte) : null;
    return { ok: true, reihenfolge: b.reihenfolge, seed: b.seed, antworten: b.antworten, status: b.status, rueckmeldung: rm,
      selbst: b.selbst ?? null, eigene: b.eigene ?? null, begruendung: b.begruendung || '',
      ahNoetig, ahAntworten: e.arbeitshaltung ? b.ah.antworten : {}, offen: e.annahme };
  }

  async antworten(token, antworten, zuSchnell) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    if (!z.e.annahme) return { ok: false, grund: 'geschlossen' };
    const { b } = z;
    if (b.status !== 'offen') return { ok: false, grund: b.status === 'neu' ? 'ungueltig' : 'gesperrt_bogen' };
    if (!antworten || typeof antworten !== 'object') return { ok: false, grund: 'ungueltig' };
    for (const [id, wert] of Object.entries(antworten)) {
      const f = frage(id);
      if (!f || f.krit === 'H' || !antwortGueltig(f, wert, 'sus')) return { ok: false, grund: 'ungueltig', frage: id };
      b.antworten[id] = wert;
    }
    const n = Number(zuSchnell);
    if (Number.isInteger(n) && n > 0 && n < 100) b.zuSchnell = (b.zuSchnell || 0) + n;
    b.geaendert = Date.now();
    await this.s.put(z.schl, b);
    await this.genutzt();
    return { ok: true };
  }

  async arbeitshaltung(token, antworten) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    if (!z.e.annahme) return { ok: false, grund: 'geschlossen' };
    const { b } = z;
    if (b.status !== 'offen') return { ok: false, grund: 'gesperrt_bogen' };
    if (!antworten || typeof antworten !== 'object') return { ok: false, grund: 'ungueltig' };
    for (const [id, wert] of Object.entries(antworten)) {
      const f = frage(id);
      if (!f || f.krit !== 'H' || !antwortGueltig(f, wert, 'sus')) return { ok: false, grund: 'ungueltig', frage: id };
      b.ah.antworten[id] = wert;
    }
    b.ah.fertig = ARBEITSHALTUNG.every((f) => b.ah.antworten[f.id] !== undefined);
    await this.s.put(z.schl, b);
    return { ok: true, fertig: b.ah.fertig };
  }

  async abschliessen(token) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    const { b, e } = z;
    if (b.status === 'neu') return { ok: false, grund: 'ungueltig' };
    if (b.status === 'offen') {
      if (!e.annahme) return { ok: false, grund: 'geschlossen' };
      if (FRAGEN.some((f) => b.antworten[f.id] === undefined)) return { ok: false, grund: 'unvollstaendig' };
      if (e.arbeitshaltung && !b.ah.fertig) return { ok: false, grund: 'unvollstaendig' };
      b.selbst = auswerten(b.antworten, e.gewichte).note;
      b.status = 'ergebnis';
      b.ende = Date.now();
      await this.s.put(z.schl, b);
    }
    return { ok: true, selbst: b.selbst, status: b.status, rueckmeldung: rueckmeldung(b.antworten, e.gewichte) };
  }

  async abschicken(token, eigene, begruendung) {
    const z = await this.sitzung(token);
    if (!z) return { ok: false, grund: 'abgemeldet' };
    const { b } = z;
    if (b.status === 'abgeschickt') return { ok: true };
    if (b.status !== 'ergebnis') return { ok: false, grund: 'unvollstaendig' };
    if (!z.e.annahme) return { ok: false, grund: 'geschlossen' };
    const note = noteLesen(eigene);
    if (note === null) return { ok: false, grund: 'ungueltig' };
    b.eigene = note;
    b.begruendung = text(begruendung, 1500);
    b.status = 'abgeschickt';
    b.abgeschickt = Date.now();
    await this.s.put(z.schl, b);
    await this.genutzt();
    return { ok: true };
  }

  // Falsch angemeldet (z. B. Tippfehler im Namen)? Solange noch keine Antwort gegeben ist, darf man sich neu anmelden.
  async neuAnmelden(token) {
    const z = await this.sitzung(token);
    if (!z) return { ok: true };
    if (Object.keys(z.b.antworten).length || Object.keys(z.b.ah.antworten).length) return { ok: false, grund: 'schon-begonnen' };
    await this.s.delete('tok:' + token);
    const andere = [...(await this.s.list({ prefix: 'tok:' })).values()].includes(z.person.pid);
    if (andere) return { ok: true };
    // Von der Lehrkraft eingetragene Personen bleiben (wieder frei zum Übernehmen); selbst angelegte verschwinden,
    // solange die Lehrkraft noch nichts für sie eingetragen hat
    if (z.person.vonLk) await this.s.put('p:' + z.person.pid, { ...z.person, geraet: false });
    else if (!(await this.s.get('lk:' + z.person.pid))) await this.s.delete(['p:' + z.person.pid, 'b:' + z.person.pid]);
    return { ok: true };
  }

  /* ===================== Anonyme Rückmeldung an die Lehrkraft ===================== */
  async fbStart() {
    const e = await this.einst();
    return { ok: true, ...this.profilFuerSus(e), offen: e.annahme, klassen: e.klassen.map((k) => ({ id: k.id, name: k.name })) };
  }

  async fbStatus(klasseId, geraet) {
    const e = await this.einst();
    if (!e.klassen.some((k) => k.id === klasseId) || !GERAET_MUSTER.test(String(geraet || ''))) return { ok: false, grund: 'ungueltig' };
    const h = await this.hmac('fb|' + geraet, 12);
    return { ok: true, gesendet: !!(await this.s.get(`fbg:${klasseId}:${h}`)) };
  }

  async fbSenden(b) {
    const e = await this.einst();
    if (!e.annahme) return { ok: false, grund: 'geschlossen' };
    const klasse = e.klassen.find((k) => k.id === String(b.klasse || ''));
    const geraet = String(b.geraet || '');
    if (!klasse || !GERAET_MUSTER.test(geraet)) return { ok: false, grund: 'ungueltig' };
    const a = b.antworten || {};
    for (const f of FEEDBACK) if (!feedbackGueltig(f, a[f.id])) return { ok: false, grund: 'ungueltig', frage: f.id };
    const leer = b.note === null || b.note === undefined || b.note === '';
    const note = leer ? null : noteLesen(b.note);
    if (!leer && note === null) return { ok: false, grund: 'ungueltig' };
    const h = await this.hmac('fb|' + geraet, 12);
    const marke = `fbg:${klasse.id}:${h}`;
    if (await this.s.get(marke)) return { ok: false, grund: 'schon-gesendet' };
    const schl = 'fb:' + klasse.id;
    // Texte an zufälliger Stelle einfügen, damit die Reihenfolge nichts verrät
    const rein = (liste, t) => { if (!t) return; const z = new Uint32Array(1); crypto.getRandomValues(z); liste.splice(z[0] % (liste.length + 1), 0, t); };
    const agg = (await this.s.get(schl)) || { n: 0, zaehler: {}, noten: {}, bleiben: [], aendern: [], kontrolleFalsch: 0, nach: {} };
    agg.n += 1;
    const nachTexte = b.nachTexte && typeof b.nachTexte === 'object' ? b.nachTexte : {};
    agg.nach = agg.nach || {};
    for (const { n, ausloeser } of nachfragen()) {
      if (!ausloeser.some((x) => x.bei.includes(a[x.f.id])) || !nachfrageGueltig(n, a[n.id])) continue;
      const z = agg.nach[n.id] || (agg.nach[n.id] = { gefragt: 0, z: {}, texte: [] });
      z.gefragt += 1;
      for (const w of a[n.id]) z.z[w] = (z.z[w] || 0) + 1;
      rein(z.texte, text(nachTexte[n.id], n.max || 300));
    }
    for (const f of FEEDBACK) {
      if (f.kontrolle) { if (a[f.id] !== f.richtig) agg.kontrolleFalsch += 1; continue; }
      const z = agg.zaehler[f.id] || (agg.zaehler[f.id] = {});
      const k = String(a[f.id]);
      z[k] = (z[k] || 0) + 1;
    }
    if (note !== null) { const k = note.toFixed(1); agg.noten[k] = (agg.noten[k] || 0) + 1; }
    rein(agg.bleiben, text(b.bleiben, 800));
    rein(agg.aendern, text(b.aendern, 800));
    await this.s.put({ [schl]: agg, [marke]: 1 });
    await this.genutzt();
    return { ok: true };
  }

  /* ===================== Lehrkraft ===================== */
  async lkAlles() {
    const e = await this.einst();
    await this.genutzt();
    const personen = [];
    for (const p of await this.personen()) {
      const b = (await this.s.get('b:' + p.pid)) || BOGEN_LEER();
      const lk = (await this.s.get('lk:' + p.pid)) || { antworten: {}, ah: { antworten: {} } };
      personen.push({
        pid: p.pid, name: p.name, klasse: p.klasse, vonLk: !!p.vonLk, geraet: !!p.geraet,
        ...this.zusammenfassung(b), begruendung: b.begruendung || '',
        warnungen: b.status !== 'neu' ? auffaelligkeiten(b.antworten, b.zuSchnell).length : 0,
        ahFertig: !!b.ah.fertig,
        lehrkraft: Object.keys(lk.antworten).length ? auswerten(lk.antworten, e.gewichte).note : null,
        lkBeantwortet: NOTEN_FRAGEN.filter((f) => lk.antworten[f.id] !== undefined).length
      });
    }
    personen.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { ok: true, einst: e, personen, gesamtFragen: NOTEN_FRAGEN.length };
  }

  async personVoll(p, e) {
    const b = (await this.s.get('b:' + p.pid)) || BOGEN_LEER();
    const lk = (await this.s.get('lk:' + p.pid)) || { antworten: {}, ah: { antworten: {} } };
    const klasse = e.klassen.find((k) => k.id === p.klasse);
    const pkt = {};
    for (const f of NOTEN_FRAGEN) pkt[f.id] = { sus: punkte(f, b.antworten[f.id]), lk: punkte(f, lk.antworten[f.id]) };
    const begonnen = b.status !== 'neu';
    return {
      pid: p.pid, name: p.name, klasse: klasse ? klasse.name : '', klasseId: p.klasse, vonLk: !!p.vonLk, geraet: !!p.geraet,
      sus: begonnen ? { antworten: b.antworten, status: b.status, selbst: b.selbst ?? null, eigene: b.eigene ?? null,
        rueckmeldung: b.status !== 'offen' ? rueckmeldung(b.antworten, e.gewichte) : null,
        begruendung: b.begruendung || '', auswertung: auswerten(b.antworten, e.gewichte),
        warnungen: auffaelligkeiten(b.antworten, b.zuSchnell), beantwortet: FRAGEN.filter((f) => b.antworten[f.id] !== undefined).length } : null,
      lk: Object.keys(lk.antworten).length ? { antworten: lk.antworten, auswertung: auswerten(lk.antworten, e.gewichte) } : null,
      lkAntworten: lk.antworten,
      punkte: pkt,
      ah: { sus: b.ah.antworten || {}, susFertig: !!b.ah.fertig, lk: (lk.ah && lk.ah.antworten) || {} }
    };
  }

  async lkPerson(pid) {
    const p = ID_MUSTER.test(String(pid || '')) ? await this.s.get('p:' + pid) : null;
    if (!p) return { ok: false, grund: 'unbekannt' };
    const e = await this.einst();
    return { ok: true, runde: e.runde.name, ...this.profilFuerSus(e), arbeitshaltung: e.arbeitshaltung, gewichte: e.gewichte, person: await this.personVoll(p, e) };
  }

  async lkKlasseVoll(klasseId) {
    const e = await this.einst();
    const liste = (await this.personen()).filter((p) => !klasseId || p.klasse === klasseId).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const personen = [];
    for (const p of liste) personen.push(await this.personVoll(p, e));
    return { ok: true, runde: e.runde.name, ...this.profilFuerSus(e), arbeitshaltung: e.arbeitshaltung, gewichte: e.gewichte, personen };
  }

  // Für den Excel-Export: alle Personen mit Kennzahlen
  async lkExport() {
    const e = await this.einst();
    const aus = [];
    for (const p of await this.personen()) {
      const v = await this.personVoll(p, e);
      aus.push({ klasse: v.klasse, name: v.name, status: v.sus ? v.sus.status : 'neu', selbst: v.sus ? v.sus.selbst : null,
        eigene: v.sus ? v.sus.eigene : null, begruendung: v.sus ? v.sus.begruendung : '',
        lehrkraft: v.lk ? v.lk.auswertung.note : null, warnungen: v.sus ? v.sus.warnungen.length : 0,
        kriterienSus: v.sus ? v.sus.auswertung.kriterienNoten : null, kriterienLk: v.lk ? v.lk.auswertung.kriterienNoten : null });
    }
    aus.sort((a, b) => (a.klasse + '|' + a.name).localeCompare(b.klasse + '|' + b.name, 'de'));
    return { ok: true, runde: e.runde.name, ...this.profilFuerSus(e), kriterien: KRITERIEN, personen: aus };
  }

  async lkEinstellungen(b) {
    const e = (await this.s.get('einst')) || {};
    if (b.annahme !== undefined) e.annahme = !!b.annahme;
    if (b.arbeitshaltung !== undefined) e.arbeitshaltung = !!b.arbeitshaltung;
    if (b.rundeName !== undefined) {
      const n = text(b.rundeName, 40);
      if (!n) return { ok: false, grund: 'ungueltig' };
      e.runde = { ...(e.runde || { start: Date.now() }), name: n };
    }
    if (b.gewichte) {
      const g = {};
      for (const k of KRITERIEN) {
        const w = Number(b.gewichte[k.id]);
        if (!Number.isFinite(w) || w < 0 || w > 100) return { ok: false, grund: 'ungueltig' };
        g[k.id] = Math.round(w * 10) / 10;
      }
      if (!Object.values(g).some((w) => w > 0)) return { ok: false, grund: 'ungueltig' };
      e.gewichte = g;
    }
    if (b.gewichteStandard) delete e.gewichte;
    await this.s.put('einst', e);
    return { ok: true, einst: await this.einst() };
  }

  // Klassen speichern: [{ id?, name }] – entfernte Klassen verlieren ihre Personen, Bögen und Rückmeldungen
  async lkKlassen(liste) {
    if (!Array.isArray(liste) || liste.length > MAX_KLASSEN) return { ok: false, grund: 'ungueltig' };
    const e = (await this.s.get('einst')) || {};
    const alt = e.klassen || [];
    const neu = [];
    for (const k of liste) {
      const name = text(k && k.name, 20);
      if (!KLASSE_MUSTER.test(name) || neu.some((x) => x.name === name)) return { ok: false, grund: 'ungueltig', klasse: name };
      const id = k.id && alt.some((x) => x.id === k.id) ? k.id : zufall(6);
      neu.push({ id, name });
    }
    const weg = alt.filter((k) => !neu.some((x) => x.id === k.id)).map((k) => k.id);
    for (const kid of weg) {
      for (const p of (await this.personen()).filter((x) => x.klasse === kid)) await this.personEntfernen(p.pid);
      await this.loeschen([...(await this.alleSchluessel(`fbg:${kid}:`)), 'fb:' + kid]);
    }
    e.klassen = neu;
    await this.s.put('einst', e);
    return { ok: true, einst: await this.einst() };
  }

  async personEntfernen(pid) {
    await this.s.delete(['p:' + pid, 'b:' + pid, 'lk:' + pid]);
    const weg = [];
    for (const [k, v] of await this.s.list({ prefix: 'tok:' })) if (v === pid) weg.push(k);
    await this.loeschen(weg);
  }

  // Person von Hand eintragen (z. B. wer den Bogen nicht ausgefüllt hat) – sie kann ihn später am Handy übernehmen
  async lkPersonNeu(klasseId, name) {
    const e = await this.einst();
    const klasse = e.klassen.find((k) => k.id === klasseId);
    const n = nameSauber(name);
    if (!klasse || !NAME_MUSTER.test(n) || n.length < 2) return { ok: false, grund: 'ungueltig' };
    const ps = await this.personen();
    if (ps.some((p) => p.klasse === klasse.id && nameNorm(p.name) === nameNorm(n))) return { ok: false, grund: 'vergeben' };
    if (ps.length >= MAX_PERSONEN) return { ok: false, grund: 'voll' };
    const p = { pid: zufall(10), klasse: klasse.id, name: n, vonLk: true, geraet: false, erstellt: Date.now() };
    await this.s.put('p:' + p.pid, p);
    return { ok: true, pid: p.pid };
  }

  async lkPersonAendern(pid, b) {
    const p = ID_MUSTER.test(String(pid || '')) ? await this.s.get('p:' + pid) : null;
    if (!p) return { ok: false, grund: 'unbekannt' };
    const e = await this.einst();
    if (b.name !== undefined) {
      const n = nameSauber(b.name);
      if (!NAME_MUSTER.test(n) || n.length < 2) return { ok: false, grund: 'ungueltig' };
      p.name = n;
    }
    if (b.klasse !== undefined) {
      if (!e.klassen.some((k) => k.id === b.klasse)) return { ok: false, grund: 'ungueltig' };
      p.klasse = b.klasse;
    }
    const ps = (await this.personen()).filter((x) => x.pid !== pid && x.klasse === p.klasse);
    if (ps.some((x) => nameNorm(x.name) === nameNorm(p.name))) return { ok: false, grund: 'vergeben' };
    await this.s.put('p:' + pid, p);
    return { ok: true };
  }

  async lkPersonLoeschen(pid) {
    if (!ID_MUSTER.test(String(pid || ''))) return { ok: false, grund: 'ungueltig' };
    await this.personEntfernen(pid);
    return { ok: true };
  }

  async lkBewerten(b) {
    const pid = String(b.pid || '');
    const p = ID_MUSTER.test(pid) ? await this.s.get('p:' + pid) : null;
    if (!p) return { ok: false, grund: 'unbekannt' };
    const schl = 'lk:' + pid;
    const lk = (await this.s.get(schl)) || { antworten: {}, ah: { antworten: {} } };
    for (const [id, wert] of Object.entries(b.antworten || {})) {
      const f = frage(id);
      if (!f || f.krit === 'K' || f.krit === 'H') return { ok: false, grund: 'ungueltig', frage: id };
      if (wert === null) { delete lk.antworten[id]; continue; }
      if (!antwortGueltig(f, wert, 'lk')) return { ok: false, grund: 'ungueltig', frage: id };
      lk.antworten[id] = wert;
    }
    for (const [id, wert] of Object.entries(b.ah || {})) {
      const f = frage(id);
      if (!f || f.krit !== 'H') return { ok: false, grund: 'ungueltig', frage: id };
      if (wert === null) { delete lk.ah.antworten[id]; continue; }
      if (!antwortGueltig(f, wert, 'lk')) return { ok: false, grund: 'ungueltig', frage: id };
      lk.ah.antworten[id] = wert;
    }
    await this.s.put(schl, lk);
    await this.genutzt();
    return { ok: true, person: await this.personVoll(p, await this.einst()) };
  }

  // Bogen wieder öffnen (z. B. nach einem Gespräch): Antworten bleiben, Ergebnis und eigene Note werden zurückgesetzt
  async lkFreigeben(pid) {
    const b = ID_MUSTER.test(String(pid || '')) ? await this.s.get('b:' + pid) : null;
    if (!b || b.status === 'neu') return { ok: false, grund: 'unbekannt' };
    b.status = 'offen';
    delete b.selbst; delete b.eigene; delete b.begruendung; delete b.ende; delete b.abgeschickt;
    await this.s.put('b:' + pid, b);
    return { ok: true };
  }

  async lkFeedback() {
    const e = await this.einst();
    const eintraege = [];
    for (const [k, agg] of await this.s.list({ prefix: 'fb:' })) {
      const klasse = e.klassen.find((x) => x.id === k.slice(3));
      eintraege.push({ klasse: klasse ? klasse.name : '(entfernte Klasse)', n: agg.n, zaehler: agg.zaehler, nach: agg.nach || {}, noten: agg.noten,
        bleiben: agg.bleiben, aendern: agg.aendern, kontrolleFalsch: agg.kontrolleFalsch });
    }
    eintraege.sort((a, b) => a.klasse.localeCompare(b.klasse, 'de'));
    return { ok: true, ...this.profilFuerSus(e), fragen: FEEDBACK, eintraege };
  }

  // Neue Runde (z. B. neues Halbjahr): alle SuS-Daten löschen, Klassen und Einstellungen bleiben
  async lkRundeNeu(name) {
    const n = text(name, 40) || rundeStandard();
    await this.susDatenLoeschen();
    const e = (await this.s.get('einst')) || {};
    e.runde = { name: n, start: Date.now() };
    await this.s.put('einst', e);
    return { ok: true, einst: await this.einst() };
  }
}
