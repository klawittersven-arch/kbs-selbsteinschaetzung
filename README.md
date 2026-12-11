# Selbsteinschätzung mündliche Mitarbeit – allgemeine Fassung für alle Lehrkräfte

Webanwendung für die Karoline-Breitinger-Schule: Die SuS schätzen ihre mündliche Mitarbeit am Handy selbst ein und geben
sich eine eigene Note mit Begründung. Die Lehrkraft füllt selbst keinen Bogen aus: Sie druckt je Person einen
Gesprächsbogen (halbe Seite, zwei pro A4-Seite) mit Note aus dem Bogen, eigener Note, Begründung, vier ausgewählten
Antworten (Stärken / Darüber sprechen – passend dazu, ob sich die Person besser oder schlechter einschätzt als der Bogen)
und einer Linie für die mündliche Note. Dazu gibt es eine anonyme Rückmeldung der SuS an die Lehrkraft.

Jede Lehrkraft legt sich selbst einen eigenen Bereich an (Schulpasswort + eigene PIN) und bekommt einen eigenen Link
für ihre SuS (z. B. `/haffner`). Keine Lehrkraft sieht die Daten einer anderen.

Grundlage ist `kbs-muendlich` (die Fassung von Herrn Klawitter). Diese Anwendung ist davon völlig getrennt:
eigenes Repository, eigener Worker, eigene Daten.

| Seite | Adresse |
| --- | --- |
| Startseite | https://kbs-selbsteinschaetzung.klawittersven.workers.dev/ |
| Lehrkraft-Bereich | …/lehrkraft/ |
| SuS einer Lehrkraft | …/haffner (Adresse wählt die Lehrkraft beim Anlegen) |
| Anonyme Rückmeldung | …/haffner/rueckmeldung |
| Testansicht (speichert nichts) | …/test · mit Namen und Klassen einer Lehrkraft: …/haffner?test |
| Verwaltung (Herr Klawitter) | …/verwaltung/ |
| Kurzanleitung für Lehrkräfte | …/anleitung.pdf |

## Einrichtung (einmalig, ca. 10 Minuten – wie bei kbs-muendlich)

**1. Worker mit GitHub verbinden**

1. https://dash.cloudflare.com öffnen → links **Workers & Pages** → **Create** → **Import a repository**.
2. GitHub-Konto **klawittersven-arch**, Repository **kbs-selbsteinschaetzung** wählen.
   Fehlt es in der Liste: über „Configure GitHub App“ der Cloudflare-App Zugriff auf `kbs-selbsteinschaetzung` geben.
3. **Project name `kbs-selbsteinschaetzung`** (genau so), Build command leer, Deploy command `npx wrangler deploy`,
   Root directory `/` → **Deploy**.
4. Nach ca. 1 Minute zeigt https://kbs-selbsteinschaetzung.klawittersven.workers.dev/api/status `"ok":true`.

**2. Verwaltung sofort einrichten**

`/verwaltung/` öffnen und das Verwaltungs-Passwort festlegen (mindestens 8 Zeichen). Das geht nur ein einziges Mal –
deshalb gleich nach dem ersten Deploy erledigen. Wer das Passwort später ändern will: in Cloudflare unter
**Settings → Variables and Secrets** ein Secret `VERWALTUNG_PASSWORT` anlegen (es gilt dann statt des festgelegten).

**3. Schulpasswort**

Steht in `wrangler.jsonc` unter `"vars": { "SCHULPASSWORT": "KBS" }` (Groß-/Kleinschreibung egal). Ändern → auf GitHub
speichern → nach ca. 1 Minute gilt das neue. Es steht absichtlich nicht in der Kurzanleitung (die ist öffentlich).

## Im Alltag

- **Lehrkräfte** legen ihren Bereich selbst an: `/lehrkraft/` → Schulpasswort → „Eigenen Bereich anlegen“ (Anrede,
  Name, Adresse, 4-stellige PIN, Klassen). Danach: Handzettel je Klasse drucken („Für die SuS“), Übersicht ansehen
  („Antworten ansehen“ je Person), Gesprächsbögen drucken, Excel herunterladen, Rückmeldungen lesen.
- **SuS**: Klasse antippen → Vorname eintragen. Der Vorname allein reicht; gibt es ihn in der Klasse schon, muss der
  Anfangsbuchstabe des Nachnamens dazu. Keine PIN – der Bogen bleibt auf dem Handy (localStorage) angemeldet.
  Gleiche Vornamen sind in der Übersicht markiert (⚠), überzählige Einträge kann die Lehrkraft löschen.
  Hat die Lehrkraft eine Person von Hand eingetragen, übernimmt die Person den Eintrag, wenn sie sich mit genau
  diesem Namen anmeldet.
- **Keine Frist**: Die Lehrkraft schaltet „Bögen und Rückmeldungen annehmen“ aus, wenn alle fertig sind. Auf dem
  Handzettel ist eine Zeile für den Abgabetermin zum Ausfüllen von Hand.
- **Arbeitshaltung** (ohne Note) kann jede Lehrkraft abschalten, die **Gewichtung** unter „Erweitert“ ändern.
- **Neue Runde** (z. B. nächstes Halbjahr): löscht alle SuS-Daten des Bereichs, Klassen und Einstellungen bleiben.
- **Bereich für eine Kollegin anlegen** (wenn sie möglichst wenig selbst tun soll): in der Verwaltung
  „+ Bereich für eine Kollegin / einen Kollegen anlegen“ – Anrede, Name, Adresse, PIN und Klassen eintragen, danach
  „Handzettel aller Klassen drucken“. Die Kollegin meldet sich mit Schulpasswort und dieser PIN an und wird beim
  Anmelden gebeten, die PIN zu ändern (ebenso nach „PIN zurücksetzen“).
- **PIN vergessen**: in der Verwaltung „PIN zurücksetzen“ (alle Anmeldungen dieser Lehrkraft werden beendet).
- **Rückmeldungen an die Lehrkraft** sind sofort sichtbar, schon ab der ersten (in kleinen Klassen also nicht ganz
  anonym – so gewollt; den SuS wird nur gesagt, dass Name und Uhrzeit nicht gespeichert werden).

## Datenschutz

- Gespeichert werden (in Durable Objects bei Cloudflare): je Lehrkraft Name, Adresse, PIN-Prüfwert (HMAC, nicht die PIN);
  je SuS Klasse, Vorname (ggf. mit Anfangsbuchstaben), Antworten, eigene Note, Begründung. Keine Geburtsdaten, keine
  E-Mail-Adressen. Cloudflare-Protokolle sind abgeschaltet.
- Jede Lehrkraft hat ein eigenes Speicher-Objekt (`Bereich`); ohne ihre PIN kommt niemand an ihre Daten. Die
  Verwaltung sieht nur Kennzahlen (Anzahl Personen, Bögen, Rückmeldungen), keine Namen oder Antworten.
- **Automatische Löschung**: Wird ein Bereich etwa 6 Monate nicht genutzt, löscht ein Alarm alle SuS-Daten (der
  Bereich mit Klassen und Einstellungen bleibt).
- Die Daten liegen im Cloudflare-Konto von Herrn Klawitter. Vor einer Nutzung durch viele Kolleginnen und Kollegen mit
  der Schulleitung bzw. der/dem Datenschutzbeauftragten absprechen.

## Fragen ändern

- Alle Fragen, Punkte und die Auswertung: `worker/src/katalog.js` (die Handys bekommen eine Fassung ohne Punkte).
- Übersetzungen (Englisch, Französisch): `public/i18n/en.json`, `public/i18n/fr.json` – gleiche Kennungen.
  Prüfen: `node tests/i18n.test.mjs`.
- Liste aller Fragen zum Durchsehen: `node werkzeuge/fragenliste.mjs > fragenliste.html`
  (mit Vergleich zu kbs-muendlich: `node werkzeuge/fragenliste.mjs ../kbs-muendlich/worker/src/katalog.js > fragenliste.html`).
- Kurzanleitung neu erzeugen: `node anleitung/erstellen.mjs` → `public/anleitung.pdf`.

## Tests (ohne Internet, ohne wrangler)

```
node tests/api.test.mjs    # Schnittstelle von Anfang bis Ende (Bereiche, Anmeldung, Bögen, Rückmeldung, Verwaltung, Löschung)
node tests/i18n.test.mjs   # Übersetzungen vollständig?
node tests/ui.test.mjs     # Browser-Test (Chrome): Bildschirmfotos, Handzettel-PDF, Excel in tests/ausgabe/
node tests/nachbau.mjs     # lokaler Server auf http://127.0.0.1:8787 (Schulpasswort: KBS)
```

## Aufbau

- `public/` – Seiten: Startseite `index.html`, SuS `sus.html` (für `/<adresse>` und `/test`), Rückmeldung
  `rueckmeldung.html`, `lehrkraft/` (mit `druck.html` für Gesprächsbogen und Handzettel), `verwaltung/`,
  `js/`, `css/`, `i18n/`, `img/` (Einstiegsbild für Frage A6, mit ChatGPT erstellt)
- `worker/src/index.js` – Worker: liefert für `/<adresse>` die SuS-Seite aus und verteilt `/api/…`
- `worker/src/verzeichnis.js` – Durable Object „Verzeichnis“: Lehrkräfte, PINs, Anmeldungen, Verwaltung
- `worker/src/bereich.js` – Durable Object „Bereich“ (eins je Lehrkraft): Klassen, Bögen, Rückmeldungen
- `worker/src/katalog.js` – alle Fragen, Punkte, Auswertung · `worker/src/hilfen.js` – kleine Hilfen
- `wrangler.jsonc` – Cloudflare-Konfiguration
