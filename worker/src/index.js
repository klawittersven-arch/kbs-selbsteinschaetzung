/* Server für die allgemeine „Selbsteinschätzung mündliche Mitarbeit“ (Cloudflare Worker + zwei Durable Objects).
 *
 * - Die Seiten (public/) liefert Cloudflare direkt aus. Adressen ohne Datei (z. B. /haffner) landen hier und
 *   bekommen die SuS-Seite – so hat jede Lehrkraft ihren eigenen Link.
 * - Verzeichnis (ein Objekt): Lehrkräfte, PIN-Prüfwerte, Anmeldungen, Verwaltungs-Passwort.
 * - Bereich (ein Objekt je Lehrkraft): Klassen, Bögen und Rückmeldungen dieser Lehrkraft.
 * - Punkte und Polung der Fragen kennt nur der Server (katalog.js); die Handys bekommen eine Fassung ohne.
 * - Testansicht (/test): rechnet nur, speichert nichts.
 */
import { katalogFuerClient, feedbackFuerClient, FRAGEN, frage, antwortGueltig, auswerten, rueckmeldung, GEWICHTE_STANDARD } from './katalog.js';
import { TOKEN_MUSTER, ID_MUSTER, text } from './hilfen.js';
import { Verzeichnis } from './verzeichnis.js';
import { Bereich } from './bereich.js';
export { Verzeichnis, Bereich };

const MAX_KOERPER = 60000;

const KOPF = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' };
function antwort(daten, status = 200) { return new Response(JSON.stringify(daten), { status, headers: KOPF }); }
const STATUS = { ungueltig: 400, abgemeldet: 401, pin: 401, schule: 401, passwort: 401, 'nicht-eingerichtet': 401, gesperrt: 429,
  unbekannt: 404, geschlossen: 409, gesperrt_bogen: 409, unvollstaendig: 409, 'schon-gesendet': 409, vergeben: 409,
  'initial-noetig': 409, 'slug-vergeben': 409, 'schon-begonnen': 409, 'schon-eingerichtet': 409, 'zu-kurz': 400, voll: 409 };
const mitStatus = (erg) => antwort(erg, erg.ok ? 200 : (STATUS[erg.grund] || 400));

async function jsonLesen(request) {
  const t = await request.text();
  if (t.length > MAX_KOERPER) return null;
  try { const j = JSON.parse(t); return j && typeof j === 'object' ? j : null; } catch (e) { return null; }
}
function bearer(request) {
  const m = /^Bearer\s+(\S+)$/.exec(request.headers.get('Authorization') || '');
  return m && TOKEN_MUSTER.test(m[1]) ? m[1] : null;
}
function passwortAus(request) {
  try { return decodeURIComponent(request.headers.get('X-Passwort') || ''); } catch (e) { return ''; }
}
const netzAus = (request) => String(request.headers.get('CF-Connecting-IP') || '').slice(0, 64);

const verzeichnis = (env) => env.VERZEICHNIS.get(env.VERZEICHNIS.idFromName('verzeichnis'));
const bereich = (env, lkId) => env.BEREICH.get(env.BEREICH.idFromName('bereich:' + lkId));

// Seite aus public/ holen (Cloudflare leitet „/x.html“ ggf. auf „/x“ um – Umleitungen hier selbst folgen)
async function seite(env, request, pfad) {
  let url = new URL(pfad, request.url);
  for (let i = 0; i < 3; i++) {
    const r = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
    if (r.status >= 300 && r.status < 400 && r.headers.get('Location')) { url = new URL(r.headers.get('Location'), url); continue; }
    if (r.status !== 200) return r;
    const h = new Headers(r.headers);
    h.set('Cache-Control', 'no-cache');
    return new Response(r.body, { status: 200, headers: h });
  }
  return new Response('Nicht gefunden', { status: 404 });
}

// Testansicht: Bogen auswerten, ohne etwas zu speichern
function testAuswerten(b) {
  const a = b && typeof b.antworten === 'object' && b.antworten ? b.antworten : {};
  for (const [id, wert] of Object.entries(a)) {
    const f = frage(id);
    if (!f || f.krit === 'H' || !antwortGueltig(f, wert, 'sus')) return { ok: false, grund: 'ungueltig', frage: id };
  }
  if (FRAGEN.some((f) => a[f.id] === undefined)) return { ok: false, grund: 'unvollstaendig' };
  return { ok: true, selbst: auswerten(a, GEWICHTE_STANDARD).note, rueckmeldung: rueckmeldung(a, GEWICHTE_STANDARD) };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pfad = url.pathname;

    /* ---------- Seiten ---------- */
    if (!pfad.startsWith('/api/')) {
      // /test, /test/rueckmeldung, /<adresse>, /<adresse>/rueckmeldung → SuS-Seiten (jede Lehrkraft hat ihren Link)
      const m = /^\/([a-z][a-z0-9-]{1,29})(\/rueckmeldung)?\/?$/.exec(pfad);
      if (m && env.ASSETS) return seite(env, request, m[2] ? '/rueckmeldung.html' : '/sus.html');
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response('Nicht gefunden', { status: 404 });
    }

    const p = pfad.slice(5);
    const q = (k) => url.searchParams.get(k) || '';
    const post = request.method === 'POST';
    try {
      // ----- ohne Anmeldung -----
      if (p === '' || p === 'status') {
        return antwort({ dienst: 'Selbsteinschätzung mündliche Mitarbeit (allgemein)', ok: true });
      }
      if (p === 'katalog') return antwort({ ok: true, ...katalogFuerClient('sus') });
      if (p === 'fb/katalog') return antwort({ ok: true, ...feedbackFuerClient() });
      if (p === 'test/auswerten' && post) return mitStatus(testAuswerten(await jsonLesen(request)));

      // ----- SuS: /api/s/<adresse>/<aktion> -----
      let m = /^s\/([a-z][a-z0-9-]{1,29})\/(.+)$/.exec(p);
      if (m) {
        const lk = await verzeichnis(env).aufloesen(m[1]);
        if (!lk) return mitStatus({ ok: false, grund: 'unbekannt', was: 'lehrkraft' });
        const d = bereich(env, lk.id);
        const a = m[2];
        if (a === 'start') return mitStatus(await d.start());
        if (a === 'fb/start') return mitStatus(await d.fbStart());
        if (a === 'fb/status') return mitStatus(await d.fbStatus(q('klasse'), q('geraet')));
        const b = post ? await jsonLesen(request) : {};
        if (post && !b) return mitStatus({ ok: false, grund: 'ungueltig' });
        if (a === 'fb/senden' && post) return mitStatus(await d.fbSenden(b));
        if (a === 'anmelden' && post) return mitStatus(await d.anmelden(String(b.klasse || ''), String(b.name || '')));
        const token = bearer(request);
        if (!token) return mitStatus({ ok: false, grund: 'abgemeldet' });
        if (a === 'ich') return mitStatus(await d.ich(token));
        if (a === 'bogen') return mitStatus(await d.bogen(token));
        if (!post) return mitStatus({ ok: false, grund: 'ungueltig' });
        if (a === 'antwort') return mitStatus(await d.antworten(token, b.antworten, b.zuSchnell));
        if (a === 'ah') return mitStatus(await d.arbeitshaltung(token, b.antworten));
        if (a === 'abschliessen') return mitStatus(await d.abschliessen(token));
        if (a === 'abschicken') return mitStatus(await d.abschicken(token, b.eigene, b.begruendung));
        if (a === 'neu') return mitStatus(await d.neuAnmelden(token));
        return mitStatus({ ok: false, grund: 'unbekannt' });
      }

      // ----- Lehrkraft -----
      if (p.startsWith('lk/')) {
        const v = verzeichnis(env);
        const r = p.slice(3);
        const b = post ? await jsonLesen(request) : {};
        if (post && !b) return mitStatus({ ok: false, grund: 'ungueltig' });
        // Anmeldung mit Schulpasswort („KBS“): Liste der Bereiche, neuen Bereich anlegen, mit PIN anmelden
        if (['schule', 'anlegen', 'anmelden', 'vorschlag'].includes(r)) {
          if (!post) return mitStatus({ ok: false, grund: 'ungueltig' });
          const s = await v.schulePruefen(String(b.schule || ''), netzAus(request));
          if (!s.ok) return mitStatus(s);
          if (r === 'schule') return mitStatus(await v.liste());
          if (r === 'vorschlag') return antwort({ ok: true, slug: await v.slugVorschlag(String(b.name || '')) });
          if (r === 'anlegen') {
            const e = await v.anlegen(b);
            if (!e.ok) return mitStatus(e);
            const klassen = Array.isArray(b.klassen) ? b.klassen.map((k) => text(k, 20)).filter(Boolean) : [];
            await bereich(env, e.lehrkraft.id).profilSetzen(e.lehrkraft, klassen);
            return antwort(e);
          }
          return mitStatus(await v.anmelden(String(b.id || ''), String(b.pin || ''), netzAus(request)));
        }
        // alles Weitere mit Anmeldung (Bearer-Token)
        const token = bearer(request);
        const lk = token ? await v.sitzung(token) : null;
        if (!lk) return mitStatus({ ok: false, grund: 'abgemeldet' });
        const d = bereich(env, lk.id);
        if (!post) {
          if (r === 'alles') return antwort({ ...(await d.lkAlles()), lehrkraft: lk });
          if (r === 'katalog') return antwort({ ok: true, ...katalogFuerClient('lk') });
          if (r === 'person') return mitStatus(await d.lkPerson(q('pid')));
          if (r === 'klasse-voll') return mitStatus(await d.lkKlasseVoll(q('klasse')));
          if (r === 'export') return mitStatus(await d.lkExport());
          if (r === 'feedback') return mitStatus(await d.lkFeedback());
          return mitStatus({ ok: false, grund: 'unbekannt' });
        }
        if (r === 'abmelden') return mitStatus(await v.abmelden(token));
        if (r === 'profil') {
          const e = await v.profilAendern(lk.id, b);
          if (e.ok) await d.profilSetzen(e.lehrkraft);
          return mitStatus(e);
        }
        if (r === 'pin') return mitStatus(await v.pinAendern(lk.id, String(b.alt || ''), String(b.neu || '')));
        if (r === 'einstellungen') return mitStatus(await d.lkEinstellungen(b));
        if (r === 'klassen') return mitStatus(await d.lkKlassen(b.klassen));
        if (r === 'person-neu') return mitStatus(await d.lkPersonNeu(String(b.klasse || ''), String(b.name || '')));
        if (r === 'person-aendern') return mitStatus(await d.lkPersonAendern(String(b.pid || ''), b));
        if (r === 'person-loeschen') return mitStatus(await d.lkPersonLoeschen(String(b.pid || '')));
        if (r === 'freigeben') return mitStatus(await d.lkFreigeben(String(b.pid || '')));
        if (r === 'runde-neu') return mitStatus(await d.lkRundeNeu(String(b.name || '')));
        return mitStatus({ ok: false, grund: 'unbekannt' });
      }

      // ----- Verwaltung (Herr Klawitter) -----
      if (p.startsWith('v/')) {
        const v = verzeichnis(env);
        const r = p.slice(2);
        if (r === 'status') return antwort({ ok: true, eingerichtet: await v.adminEingerichtet() });
        const b = post ? await jsonLesen(request) : {};
        if (post && !b) return mitStatus({ ok: false, grund: 'ungueltig' });
        if (r === 'einrichten' && post) return mitStatus(await v.adminEinrichten(String(b.passwort || '')));
        const pr = await v.adminPruefen(passwortAus(request));
        if (!pr.ok) return mitStatus(pr);
        if (r === 'liste') {
          const l = await v.adminListe();
          for (const e of l) e.stats = await bereich(env, e.id).stats();
          return antwort({ ok: true, lehrkraefte: l });
        }
        // Daten für die Handzettel eines Bereichs (nur Name, Adresse, Klassen, Runde – keine SuS-Daten)
        if (r === 'handzettel' && !post) {
          const lkE = ID_MUSTER.test(q('id')) ? (await v.adminListe()).find((x) => x.id === q('id')) : null;
          if (!lkE) return mitStatus({ ok: false, grund: 'unbekannt' });
          const e = await bereich(env, lkE.id).einst();
          return antwort({ ok: true, lehrkraft: lkE, einst: { klassen: e.klassen, runde: e.runde } });
        }
        if (!post) return mitStatus({ ok: false, grund: 'unbekannt' });
        // Bereich für eine Kollegin / einen Kollegen anlegen (mit Klassen und PIN)
        if (r === 'anlegen') {
          const e = await v.anlegen(b, { vonVerwaltung: true });
          if (!e.ok) return mitStatus(e);
          const klassen = Array.isArray(b.klassen) ? b.klassen.map((k) => text(k, 20)).filter(Boolean) : [];
          await bereich(env, e.lehrkraft.id).profilSetzen(e.lehrkraft, klassen);
          return antwort(e);
        }
        const id = String(b.id || '');
        if (!ID_MUSTER.test(id)) return mitStatus({ ok: false, grund: 'ungueltig' });
        if (r === 'pin') return mitStatus(await v.adminPinSetzen(id, String(b.pin || '')));
        if (r === 'loeschen') {
          const e = await v.adminLoeschen(id);
          if (e.ok) await bereich(env, id).allesLoeschen();
          return mitStatus(e);
        }
        return mitStatus({ ok: false, grund: 'unbekannt' });
      }
      return mitStatus({ ok: false, grund: 'unbekannt' });
    } catch (e) {
      return antwort({ ok: false, grund: 'fehler', text: String(e && e.message || e) }, 500);
    }
  }
};

