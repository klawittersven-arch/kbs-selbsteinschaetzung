/* Durable Object „Verzeichnis“: die Liste der Lehrkraft-Bereiche (Name, Adresse, PIN-Prüfwert), die Anmeldungen
 * der Lehrkräfte und das Verwaltungs-Passwort. SuS-Daten liegen hier nie – die stehen im Bereich der Lehrkraft.
 *
 * Schlüssel:  lk:<id> → { id, slug, anrede, name, pin, erstellt, zuletzt }   slug:<slug> → id
 *             ses:<token> → { lk, bis }   pinfehl:<id>, schulfehl:<netz>, adminfehl → Fehlversuche
 *             adminpw → Prüfwert des Verwaltungs-Passworts (falls beim ersten Öffnen festgelegt)   geheim → HMAC-Schlüssel
 */
import { DurableObject } from 'cloudflare:workers';
import {
  zufall, TOKEN_ZEICHEN, TOKEN_MUSTER, ID_MUSTER, SLUG_MUSTER, SLUG_RESERVIERT, NAME_MUSTER, PIN_MUSTER,
  nameSauber, slugAus, anzeige, gleichSicher, sha256Hex, hmacSchluessel, hmacHex, zaehlerVoll, zaehlerPlus, restMinuten
} from './hilfen.js';

const SITZUNG_MS = 30 * 86400000;                       // Lehrkraft bleibt 30 Tage angemeldet (auf diesem Gerät)
const PIN_FEHL_MAX = 5, PIN_FENSTER = 60 * 60000;       // 5 falsche PINs → Bereich 1 Stunde gesperrt
const SCHUL_FEHL_MAX = 20, SCHUL_FENSTER = 10 * 60000;  // falsches Schulpasswort je Netz
const ADMIN_FEHL_MAX = 10, ADMIN_FENSTER = 15 * 60000;
export const ADMIN_HASH_PRAEFIX = 'kbs-selbsteinschaetzung|';
const ANREDEN = ['Frau', 'Herr', ''];

export class Verzeichnis extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.ctx = ctx; this.env = env; }
  get s() { return this.ctx.storage; }

  async hmac(t, laenge = 32) {
    if (!this._schluessel) this._schluessel = await hmacSchluessel(this.s);
    return hmacHex(this._schluessel, t, laenge);
  }

  oeffentlich(e) { return { id: e.id, slug: e.slug, anrede: e.anrede, name: e.name, ...anzeige(e.anrede, e.name), pinVonVerwaltung: !!e.pinVonVerwaltung }; }

  /* ----- Schulpasswort („KBS“) ----- */
  async schulePruefen(passwort, netz) {
    const jetzt = Date.now();
    const schl = 'schulfehl:' + (await this.hmac('ip|' + (netz || '?'), 8));
    const z = await this.s.get(schl);
    if (zaehlerVoll(z, SCHUL_FEHL_MAX, SCHUL_FENSTER, jetzt)) return { ok: false, grund: 'gesperrt', minuten: restMinuten(z, SCHUL_FENSTER, jetzt) };
    const soll = String(this.env.SCHULPASSWORT || 'KBS').trim().toLowerCase();
    if (await gleichSicher(String(passwort || '').trim().toLowerCase(), soll)) return { ok: true };
    await this.s.put(schl, zaehlerPlus(z, SCHUL_FENSTER, jetzt));
    return { ok: false, grund: 'schule' };
  }

  async eintraege() { return [...(await this.s.list({ prefix: 'lk:' })).values()]; }

  async liste() {
    const l = (await this.eintraege()).map((e) => this.oeffentlich(e));
    l.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return { ok: true, lehrkraefte: l };
  }

  async slugFrei(slug) { return SLUG_MUSTER.test(slug) && !SLUG_RESERVIERT.has(slug) && !(await this.s.get('slug:' + slug)); }

  async slugVorschlag(name) {
    const basis = slugAus(name) || 'lehrkraft';
    if (await this.slugFrei(basis)) return basis;
    for (let i = 2; i < 100; i++) if (await this.slugFrei(basis + i)) return basis + i;
    return basis + zufall(4);
  }

  async sitzungNeu(id) {
    const token = zufall(32, TOKEN_ZEICHEN);
    await this.s.put('ses:' + token, { lk: id, bis: Date.now() + SITZUNG_MS });
    return token;
  }

  // Bereich anlegen – von der Lehrkraft selbst (mit Anmeldung) oder über die Verwaltung für eine Kollegin
  // (dann ohne Anmeldung; die PIN ist als „von der Verwaltung vergeben“ markiert, bis die Lehrkraft sie ändert)
  async anlegen(b, { vonVerwaltung = false } = {}) {
    const anrede = ANREDEN.includes(b.anrede) ? b.anrede : null;
    const name = nameSauber(b.name);
    if (anrede === null || !NAME_MUSTER.test(name) || name.length < 2) return { ok: false, grund: 'ungueltig', feld: 'name' };
    if (!PIN_MUSTER.test(String(b.pin || ''))) return { ok: false, grund: 'ungueltig', feld: 'pin' };
    let slug = String(b.slug || '').trim().toLowerCase();
    if (!slug) slug = await this.slugVorschlag(name);
    if (!SLUG_MUSTER.test(slug) || SLUG_RESERVIERT.has(slug)) return { ok: false, grund: 'ungueltig', feld: 'slug' };
    if (await this.s.get('slug:' + slug)) return { ok: false, grund: 'slug-vergeben', vorschlag: await this.slugVorschlag(slug) };
    if ((await this.eintraege()).length >= 300) return { ok: false, grund: 'voll' };
    const id = zufall(10);
    const e = { id, slug, anrede, name, pin: await this.hmac('pin|' + id + '|' + b.pin), erstellt: Date.now(), zuletzt: vonVerwaltung ? null : Date.now() };
    if (vonVerwaltung) e.pinVonVerwaltung = true;
    await this.s.put({ ['lk:' + id]: e, ['slug:' + slug]: id });
    if (vonVerwaltung) return { ok: true, lehrkraft: this.oeffentlich(e) };
    return { ok: true, token: await this.sitzungNeu(id), lehrkraft: this.oeffentlich(e) };
  }

  async anmelden(id, pin, netz) {
    if (!ID_MUSTER.test(String(id || ''))) return { ok: false, grund: 'ungueltig' };
    const e = await this.s.get('lk:' + id);
    if (!e) return { ok: false, grund: 'unbekannt' };
    const jetzt = Date.now();
    const z = await this.s.get('pinfehl:' + id);
    if (zaehlerVoll(z, PIN_FEHL_MAX, PIN_FENSTER, jetzt)) return { ok: false, grund: 'gesperrt', minuten: restMinuten(z, PIN_FENSTER, jetzt) };
    if (!PIN_MUSTER.test(String(pin || '')) || e.pin !== (await this.hmac('pin|' + id + '|' + pin))) {
      const neu = zaehlerPlus(z, PIN_FENSTER, jetzt);
      await this.s.put('pinfehl:' + id, neu);
      return { ok: false, grund: 'pin', rest: Math.max(0, PIN_FEHL_MAX - neu.anzahl) };
    }
    if (z) await this.s.delete('pinfehl:' + id);
    e.zuletzt = jetzt;
    await this.s.put('lk:' + id, e);
    return { ok: true, token: await this.sitzungNeu(id), lehrkraft: this.oeffentlich(e) };
  }

  // Lehrkraft zu einer Anmeldung (Bearer-Token) – oder null
  async sitzung(token) {
    if (!TOKEN_MUSTER.test(String(token || ''))) return null;
    const ses = await this.s.get('ses:' + token);
    if (!ses) return null;
    if (ses.bis < Date.now()) { await this.s.delete('ses:' + token); return null; }
    const e = await this.s.get('lk:' + ses.lk);
    if (!e) { await this.s.delete('ses:' + token); return null; }
    return this.oeffentlich(e);
  }

  async abmelden(token) { if (TOKEN_MUSTER.test(String(token || ''))) await this.s.delete('ses:' + token); return { ok: true }; }

  async sitzungenLoeschen(id) {
    const weg = [];
    for (const [k, v] of await this.s.list({ prefix: 'ses:' })) if (v.lk === id || v.bis < Date.now()) weg.push(k);
    for (let i = 0; i < weg.length; i += 100) await this.s.delete(weg.slice(i, i + 100));
  }

  async profilAendern(id, b) {
    const e = await this.s.get('lk:' + id);
    if (!e) return { ok: false, grund: 'unbekannt' };
    const anrede = ANREDEN.includes(b.anrede) ? b.anrede : null;
    const name = nameSauber(b.name);
    if (anrede === null || !NAME_MUSTER.test(name) || name.length < 2) return { ok: false, grund: 'ungueltig' };
    e.anrede = anrede; e.name = name;
    await this.s.put('lk:' + id, e);
    return { ok: true, lehrkraft: this.oeffentlich(e) };
  }

  async pinAendern(id, alt, neu) {
    const e = await this.s.get('lk:' + id);
    if (!e) return { ok: false, grund: 'unbekannt' };
    if (!PIN_MUSTER.test(String(neu || ''))) return { ok: false, grund: 'ungueltig' };
    if (e.pin !== (await this.hmac('pin|' + id + '|' + alt))) return { ok: false, grund: 'pin' };
    e.pin = await this.hmac('pin|' + id + '|' + neu);
    delete e.pinVonVerwaltung;
    await this.s.put('lk:' + id, e);
    return { ok: true };
  }

  // Adresse eines Bereichs auflösen (für die SuS-Seiten)
  async aufloesen(slug) {
    const id = SLUG_MUSTER.test(String(slug || '')) ? await this.s.get('slug:' + slug) : null;
    const e = id ? await this.s.get('lk:' + id) : null;
    return e ? this.oeffentlich(e) : null;
  }

  /* ----- Verwaltung (Herr Klawitter) ----- */
  async adminEingerichtet() {
    return !!(this.env.VERWALTUNG_PASSWORT || /^[0-9a-f]{64}$/i.test(String(this.env.VERWALTUNG_PASSWORT_HASH || '')) || (await this.s.get('adminpw')));
  }

  async adminPruefen(passwort) {
    const jetzt = Date.now();
    const z = await this.s.get('adminfehl');
    if (zaehlerVoll(z, ADMIN_FEHL_MAX, ADMIN_FENSTER, jetzt)) return { ok: false, grund: 'gesperrt', minuten: restMinuten(z, ADMIN_FENSTER, jetzt) };
    const pw = String(passwort || '');
    let richtig = false;
    if (pw && this.env.VERWALTUNG_PASSWORT) richtig = await gleichSicher(pw, this.env.VERWALTUNG_PASSWORT);
    else if (pw && this.env.VERWALTUNG_PASSWORT_HASH) richtig = await gleichSicher(await sha256Hex(ADMIN_HASH_PRAEFIX + pw), String(this.env.VERWALTUNG_PASSWORT_HASH).trim().toLowerCase());
    else if (pw) { const gesp = await this.s.get('adminpw'); richtig = !!gesp && gesp === (await this.hmac('admin|' + pw)); }
    if (richtig) return { ok: true };
    if (!(await this.adminEingerichtet())) return { ok: false, grund: 'nicht-eingerichtet' };
    await this.s.put('adminfehl', zaehlerPlus(z, ADMIN_FENSTER, jetzt));
    return { ok: false, grund: 'passwort' };
  }

  // Beim allerersten Öffnen der Verwaltung legt Herr Klawitter das Passwort selbst fest
  async adminEinrichten(passwort) {
    if (await this.adminEingerichtet()) return { ok: false, grund: 'schon-eingerichtet' };
    const pw = String(passwort || '');
    if (pw.length < 8) return { ok: false, grund: 'zu-kurz' };
    await this.s.put('adminpw', await this.hmac('admin|' + pw));
    return { ok: true };
  }

  async adminListe() {
    const l = (await this.eintraege()).map((e) => ({ ...this.oeffentlich(e), erstellt: e.erstellt, zuletztAngemeldet: e.zuletzt }));
    l.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    return l;
  }

  async adminPinSetzen(id, pin) {
    const e = await this.s.get('lk:' + id);
    if (!e) return { ok: false, grund: 'unbekannt' };
    if (!PIN_MUSTER.test(String(pin || ''))) return { ok: false, grund: 'ungueltig' };
    e.pin = await this.hmac('pin|' + id + '|' + pin);
    e.pinVonVerwaltung = true;
    await this.s.put('lk:' + id, e);
    await this.s.delete('pinfehl:' + id);
    await this.sitzungenLoeschen(id);
    return { ok: true };
  }

  async adminLoeschen(id) {
    const e = await this.s.get('lk:' + id);
    if (!e) return { ok: false, grund: 'unbekannt' };
    await this.s.delete(['lk:' + id, 'slug:' + e.slug, 'pinfehl:' + id]);
    await this.sitzungenLoeschen(id);
    return { ok: true };
  }
}
