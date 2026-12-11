/* Fragenkatalog „Selbsteinschätzung mündliche Mitarbeit“ (allgemeine Fassung für alle Lehrkräfte) –
 * die EINE Stelle für alle Fragen.
 *
 * Grundlage ist der Bogen aus kbs-muendlich (Herr Klawitter). Fragen, die auf einen bestimmten Unterricht
 * zugeschnitten waren (Wiederholung am Stundenanfang, Besprechung der Arbeitsblätter, „im Kopf lösen“, Snacks),
 * sind hier entfernt bzw. allgemein formuliert; R5, AK10 und P5 sind neu, damit der Bogen ausgewogen bleibt.
 *
 * Diese Datei liegt nur auf dem Server. Die Handys bekommen über /api/katalog eine Fassung OHNE Punkte und
 * OHNE Polung (siehe katalogFuerClient). Wer eine Frage ändern will, ändert sie hier – und auch in
 * public/i18n/en.json und fr.json (gleiche Kennung, z. B. „R1“). Prüfen: node tests/i18n.test.mjs
 *
 * Aufbau einer Frage:
 *   id      Kennung (bleibt fest, auch für Übersetzungen und gespeicherte Antworten)
 *   krit    Kriterium: R, T, A (Qualität), AK (Aktivität), Z (Zuhören), P (Arbeitsphasen),
 *           H (Arbeitshaltung, ohne Note), K (Kontrollfrage)
 *   typ     zust | haeuf | stunden  = feste Skala mit 5 Stufen (siehe SKALEN)
 *           wahl                    = eigene Antworten, Reihenfolge wird gemischt
 *           liste                   = eigene Antworten, feste Reihenfolge (z. B. Anzahl)
 *   pol     +1: Antwort ganz links = 0 Punkte · -1 (umgepolt): Antwort ganz links = 4 Punkte
 *   sus     Text für die SuS (Sie-Form)
 *   lk      Text für die Lehrkraft ({Name} = „Lena M.“)
 *   opt     bei wahl/liste: [{ sus, lk, p }] – p = Punkte
 *   extra   zusätzliche Antwort, die nicht zählt (z. B. „Wir hatten keine Gruppenarbeit.“)
 *   bild    Bild über der Frage (Pfad unter public/)
 *   richtig bei Kontrollfragen: Nummer der richtigen Antwort (0 = ganz links)
 */

// Sprachen für die Übersetzung (Dateien in public/i18n/<kürzel>.json) – für alle Lehrkräfte gleich
export const SPRACHEN = ['en', 'fr'];

export const SKALEN = {
  zust: ['trifft gar nicht zu', 'trifft kaum zu', 'teils, teils', 'trifft eher zu', 'trifft voll zu'],
  haeuf: ['fast nie', 'selten', 'manchmal', 'oft', 'fast immer'],
  stunden: ['in fast keiner Stunde', 'in wenigen Stunden', 'in etwa der Hälfte der Stunden', 'in den meisten Stunden', 'in fast jeder Stunde']
};

export const KRITERIEN = [
  { id: 'R', name: 'Qualität: Richtigkeit und Bezug zur Frage', kurz: 'Richtigkeit' },
  { id: 'T', name: 'Qualität: Tiefe', kurz: 'Tiefe' },
  { id: 'A', name: 'Qualität: Ausdruck und Fachsprache', kurz: 'Ausdruck' },
  { id: 'AK', name: 'Aktivität', kurz: 'Aktivität' },
  { id: 'Z', name: 'Zuhören und Aufmerksamkeit', kurz: 'Zuhören' },
  { id: 'P', name: 'Mitarbeit in Arbeitsphasen', kurz: 'Arbeitsphasen' }
];

// Gewichte in Prozent (jede Lehrkraft kann sie unter „Erweitert“ ändern): Qualität 45 %, Aktivität 35 %,
// Zuhören 10 %, Arbeitsphasen 10 %
export const GEWICHTE_STANDARD = { R: 15, T: 15, A: 15, AK: 35, Z: 10, P: 10 };

export const FRAGEN = [
  /* ---------- Qualität: Richtigkeit und Bezug zur Frage ---------- */
  { id: 'R1', krit: 'R', typ: 'zust', pol: -1,
    sus: 'Wenn ich bei der Besprechung meine Lösung sage, muss die Lehrkraft sie oft verbessern oder ergänzen.',
    lk: 'Wenn {Name} bei der Besprechung eine Lösung sagt, muss ich sie oft verbessern oder ergänzen.' },
  { id: 'R5', krit: 'R', typ: 'zust', pol: 1,
    sus: 'Meine Antworten im Unterricht sind meistens fachlich richtig.',
    lk: 'Die Antworten von {Name} sind meistens fachlich richtig.' },
  { id: 'R3', krit: 'R', typ: 'zust', pol: 1,
    sus: 'Meine Antworten passen genau zur Frage.',
    lk: 'Die Antworten von {Name} passen genau zur Frage.' },
  { id: 'R4', krit: 'R', typ: 'zust', pol: -1,
    sus: 'Ich erzähle oft länger von Dingen, die nicht direkt zur Frage gehören.',
    lk: '{Name} erzählt oft länger von Dingen, die nicht direkt zur Frage gehören.' },

  /* ---------- Qualität: Tiefe ---------- */
  { id: 'T1', krit: 'T', typ: 'wahl',
    sus: 'Was passt eher zu Ihnen?', lk: 'Was passt eher zu {Name}?',
    opt: [
      { sus: 'Ich sage am liebsten Fakten, die in den Unterlagen stehen.', lk: 'sagt am liebsten Fakten, die in den Unterlagen stehen', p: 2 },
      { sus: 'Ich erkläre gern, warum etwas so ist.', lk: 'erklärt gern, warum etwas so ist', p: 4 }
    ] },
  { id: 'T2', krit: 'T', typ: 'wahl',
    sus: 'Die Lehrkraft stellt eine Warum-Frage, z. B. „Warum ist das wichtig?“. Was machen Sie meistens?',
    lk: 'Bei einer Warum-Frage macht {Name} meistens Folgendes:',
    opt: [
      { sus: 'Ich warte, bis jemand anderes antwortet.', lk: 'wartet, bis jemand anderes antwortet', p: 0 },
      { sus: 'Ich lese eine passende Stelle aus meinen Unterlagen vor.', lk: 'liest eine passende Stelle aus den Unterlagen vor', p: 2 },
      { sus: 'Ich erkläre die Antwort mit eigenen Worten.', lk: 'erklärt die Antwort mit eigenen Worten', p: 3 },
      { sus: 'Ich erkläre die Antwort und verbinde sie mit etwas, das wir früher gelernt haben.', lk: 'erklärt die Antwort und verbindet sie mit früher Gelerntem', p: 4 }
    ] },
  { id: 'T3', krit: 'T', typ: 'wahl',
    sus: 'Eine Mitschülerin gibt eine Antwort. Sie denken, die Antwort ist nicht ganz richtig. Was machen Sie meistens?',
    lk: 'Ist eine Antwort im Plenum nicht ganz richtig, macht {Name} meistens Folgendes:',
    opt: [
      { sus: 'Ich sage nichts.', lk: 'sagt nichts', p: 0 },
      { sus: 'Ich sage es leise meinem Nachbarn.', lk: 'sagt es leise dem Nachbarn', p: 1 },
      { sus: 'Ich rufe sofort dazwischen.', lk: 'ruft sofort dazwischen', p: 1 },
      { sus: 'Ich melde mich und ergänze die Antwort.', lk: 'meldet sich und ergänzt die Antwort', p: 3 },
      { sus: 'Ich melde mich und erkläre ruhig, warum ich es anders sehe.', lk: 'meldet sich und erklärt ruhig, warum {Name} es anders sieht', p: 4 }
    ] },
  { id: 'T4', krit: 'T', typ: 'zust', pol: 1,
    sus: 'Ich bringe Erfahrungen aus der Praxis ein, die genau zum Thema passen.',
    lk: '{Name} bringt Erfahrungen aus der Praxis ein, die genau zum Thema passen.' },
  { id: 'T5', krit: 'T', typ: 'zust', pol: 1,
    sus: 'Bei einem Fallbeispiel erkenne ich, was wichtig ist und was unwichtig ist.',
    lk: 'Bei einem Fallbeispiel erkennt {Name}, was wichtig ist und was unwichtig ist.' },
  { id: 'T6', krit: 'T', typ: 'wahl',
    sus: 'Die Lehrkraft stellt eine schwierige Frage. Die Antwort steht nicht in den Unterlagen. Was machen Sie meistens?',
    lk: 'Bei einer schwierigen Frage, deren Antwort nicht in den Unterlagen steht, macht {Name} meistens Folgendes:',
    opt: [
      { sus: 'Ich warte, bis jemand anderes antwortet.', lk: 'wartet, bis jemand anderes antwortet', p: 0 },
      { sus: 'Ich sage, dass ich es nicht weiß.', lk: 'sagt, dass {Name} es nicht weiß', p: 1 },
      { sus: 'Ich überlege und sage eine Idee, auch wenn ich nicht sicher bin.', lk: 'überlegt und sagt eine Idee, auch wenn {Name} nicht sicher ist', p: 3 },
      { sus: 'Ich überlege, schlage eine Lösung vor und begründe sie.', lk: 'überlegt, schlägt eine Lösung vor und begründet sie', p: 4 }
    ] },

  /* ---------- Qualität: Ausdruck und Fachsprache ---------- */
  { id: 'A1', krit: 'A', typ: 'zust', pol: 1,
    sus: 'Ich benutze die Fachbegriffe, die wir im Unterricht gelernt haben.',
    lk: '{Name} benutzt die Fachbegriffe, die wir im Unterricht gelernt haben.' },
  { id: 'A2', krit: 'A', typ: 'zust', pol: -1,
    sus: 'Ich antworte meistens nur mit einem Wort oder einem halben Satz.',
    lk: '{Name} antwortet meistens nur mit einem Wort oder einem halben Satz.' },
  { id: 'A3', krit: 'A', typ: 'zust', pol: 1,
    sus: 'Die anderen verstehen, was ich meine – auch wenn mein Deutsch nicht perfekt ist.',
    lk: 'Man versteht, was {Name} meint – auch wenn das Deutsch nicht perfekt ist.' },
  { id: 'A4', krit: 'A', typ: 'wahl',
    sus: 'Sie wollen etwas sagen, aber Ihnen fällt das Fachwort nicht ein. Was machen Sie meistens?',
    lk: 'Wenn {Name} ein Fachwort fehlt, macht {Name} meistens Folgendes:',
    opt: [
      { sus: 'Ich sage dann lieber nichts.', lk: 'sagt dann lieber nichts', p: 0 },
      { sus: 'Ich sage es in meiner Sprache zu meinem Nachbarn.', lk: 'sagt es in der eigenen Sprache zum Nachbarn', p: 1 },
      { sus: 'Ich beschreibe es mit einfachen Worten.', lk: 'beschreibt es mit einfachen Worten', p: 3 },
      { sus: 'Ich beschreibe es und frage nach dem Fachwort.', lk: 'beschreibt es und fragt nach dem Fachwort', p: 4 }
    ] },
  { id: 'A5', krit: 'A', typ: 'zust', pol: -1,
    sus: 'Die Lehrkraft fragt oft nach, weil sie nicht versteht, was ich meine.',
    lk: 'Ich frage bei {Name} oft nach, weil ich nicht verstehe, was {Name} meint.' },
  { id: 'A6', krit: 'A', typ: 'wahl', bild: '/img/einstiegsbild.webp',
    bildText: 'Eine ältere Frau sitzt allein in einem Sessel am Fenster ihres Zimmers im Pflegeheim. Neben ihr steht ein Rollator.',
    sus: 'Die Lehrkraft zeigt dieses Bild und fragt: „Was sehen Sie auf dem Bild?“ Welche Antwort ist typisch für Sie?',
    lk: 'Welche Antwort ist typisch für {Name}? (Einstiegsbild: ältere Frau am Fenster, Frage: „Was sehen Sie auf dem Bild?“)',
    opt: [
      { sus: '„Eine Frau.“', lk: '„Eine Frau.“', p: 0 },
      { sus: '„Eine alte Frau am Fenster.“', lk: '„Eine alte Frau am Fenster.“', p: 1 },
      { sus: '„Auf dem Bild sitzt eine ältere Frau am Fenster.“', lk: '„Auf dem Bild sitzt eine ältere Frau am Fenster.“', p: 3 },
      { sus: '„Auf dem Bild sitzt eine ältere Frau allein in ihrem Zimmer im Pflegeheim. Ich glaube, sie ist einsam, weil niemand sie besucht.“',
        lk: '„Auf dem Bild sitzt eine ältere Frau allein in ihrem Zimmer im Pflegeheim. Ich glaube, sie ist einsam, weil niemand sie besucht.“', p: 4 }
    ] },
  { id: 'A7', krit: 'A', typ: 'zust', pol: -1,
    sus: 'Wenn ich etwas sage, heißt es oft: „Bitte lauter!“ oder „Noch einmal, bitte.“',
    lk: 'Bei {Name} muss ich oft sagen: „Bitte lauter!“ oder „Noch einmal, bitte.“' },
  { id: 'A8', krit: 'A', typ: 'zust', pol: 1,
    sus: 'Ich spreche so laut und deutlich, dass mich alle im ganzen Klassenraum gut verstehen.',
    lk: '{Name} spricht so laut und deutlich, dass alle im ganzen Klassenraum es gut verstehen.' },

  /* ---------- Aktivität ---------- */
  { id: 'AK1', krit: 'AK', typ: 'liste',
    sus: 'Wie oft melden Sie sich in einer Unterrichtsstunde (45 Minuten) freiwillig?',
    lk: 'Wie oft meldet sich {Name} in einer Unterrichtsstunde (45 Minuten) freiwillig?',
    opt: [
      { sus: '0-mal', lk: '0-mal', p: 0 },
      { sus: '1-mal', lk: '1-mal', p: 1 },
      { sus: '2- bis 3-mal', lk: '2- bis 3-mal', p: 2 },
      { sus: '4- bis 5-mal', lk: '4- bis 5-mal', p: 3 },
      { sus: 'öfter als 5-mal', lk: 'öfter als 5-mal', p: 4 }
    ] },
  { id: 'AK2', krit: 'AK', typ: 'stunden', pol: -1,
    sus: 'In wie vielen Stunden melden Sie sich gar nicht?',
    lk: 'In wie vielen Stunden meldet sich {Name} gar nicht?' },
  { id: 'AK10', krit: 'AK', typ: 'zust', pol: 1,
    sus: 'Wenn die Lehrkraft eine Frage an die Klasse stellt, melde ich mich oft, bevor sich jemand anderes meldet.',
    lk: 'Stelle ich eine Frage an die Klasse, meldet sich {Name} oft, bevor sich jemand anderes meldet.' },
  { id: 'AK5', krit: 'AK', typ: 'zust', pol: -1,
    sus: 'Meistens warte ich, bis die Lehrkraft mich drannimmt.',
    lk: '{Name} spricht meistens nur, wenn ich {Name} drannehme.' },
  { id: 'AK6', krit: 'AK', typ: 'zust', pol: -1,
    sus: 'Wenn ich nicht sicher bin, ob mein Deutsch richtig ist, sage ich lieber nichts.',
    lk: 'Wenn {Name} beim Deutsch unsicher ist, sagt {Name} lieber nichts.' },
  { id: 'AK7', krit: 'AK', typ: 'zust', pol: -1,
    sus: 'Wenn ich etwas nicht verstehe, frage ich lieber nicht nach.',
    lk: 'Wenn {Name} etwas nicht versteht, fragt {Name} nicht nach.' },
  { id: 'AK8', krit: 'AK', typ: 'wahl',
    sus: 'Was passt eher zu Ihnen?', lk: 'Was passt eher zu {Name}?',
    opt: [
      { sus: 'Ich gebe lieber kurze Antworten, bei denen ich sicher bin.', lk: 'gibt lieber kurze Antworten, bei denen {Name} sicher ist', p: 2 },
      { sus: 'Ich sage auch etwas, wenn ich noch nicht sicher bin.', lk: 'sagt auch etwas, wenn {Name} noch nicht sicher ist', p: 4 }
    ] },
  { id: 'AK9', krit: 'AK', typ: 'zust', pol: -1,
    sus: 'Am Anfang der Stunde mache ich mit. Später höre ich meistens auf.',
    lk: '{Name} macht am Anfang der Stunde mit und hört später meistens auf.' },

  /* ---------- Zuhören und Aufmerksamkeit ---------- */
  { id: 'Z1', krit: 'Z', typ: 'zust', pol: 1,
    sus: 'Wenn die Lehrkraft mich fragt, was eine Mitschülerin gerade gesagt hat, kann ich es wiedergeben.',
    lk: 'Frage ich {Name}, was jemand gerade gesagt hat, kann {Name} es wiedergeben.' },
  { id: 'Z2', krit: 'Z', typ: 'haeuf', pol: -1,
    sus: 'Während jemand im Unterricht spricht, rede ich mit meinem Nachbarn – egal in welcher Sprache.',
    lk: 'Während jemand spricht, redet {Name} mit dem Nachbarn.' },
  { id: 'Z3', krit: 'Z', typ: 'stunden', pol: -1,
    sus: 'Im Unterricht bin ich privat am Handy, z. B. WhatsApp, Instagram, TikTok, Videos.',
    lk: '{Name} ist im Unterricht privat am Handy.' },
  { id: 'Z4', krit: 'Z', typ: 'zust', pol: -1,
    sus: 'In Diskussionen ist mir wichtig, dass ich recht habe.',
    lk: 'In Diskussionen ist {Name} wichtig, recht zu haben.' },
  { id: 'Z5', krit: 'Z', typ: 'zust', pol: 1,
    sus: 'Ich kann akzeptieren, dass zwei verschiedene Antworten richtig sein können.',
    lk: '{Name} kann akzeptieren, dass zwei verschiedene Antworten richtig sein können.' },

  /* ---------- Mitarbeit in Arbeitsphasen ---------- */
  { id: 'P1', krit: 'P', typ: 'haeuf', pol: 1,
    sus: 'Bei einer Einzelarbeit mit Schreiben habe ich nach 5 Minuten schon etwas aufgeschrieben.',
    lk: 'Bei einer Einzelarbeit hat {Name} nach 5 Minuten schon etwas aufgeschrieben.' },
  { id: 'P5', krit: 'P', typ: 'zust', pol: -1,
    sus: 'In Arbeitsphasen brauche ich lange, bis ich mit der Aufgabe anfange.',
    lk: 'In Arbeitsphasen braucht {Name} lange, bis {Name} mit der Aufgabe anfängt.' },
  { id: 'P3', krit: 'P', typ: 'wahl',
    sus: 'Sie verstehen eine Aufgabe nicht. Was machen Sie meistens?',
    lk: 'Versteht {Name} eine Aufgabe nicht, macht {Name} meistens Folgendes:',
    opt: [
      { sus: 'Ich warte, bis wir die Aufgabe besprechen.', lk: 'wartet, bis die Aufgabe besprochen wird', p: 0 },
      { sus: 'Ich mache etwas anderes.', lk: 'macht etwas anderes', p: 0 },
      { sus: 'Ich lese die Aufgabe noch einmal und fange an.', lk: 'liest die Aufgabe noch einmal und fängt an', p: 3 },
      { sus: 'Ich frage meinen Nachbarn.', lk: 'fragt den Nachbarn', p: 3 },
      { sus: 'Ich frage die Lehrkraft.', lk: 'fragt die Lehrkraft', p: 4 }
    ] },
  { id: 'P4', krit: 'P', typ: 'zust', pol: 1,
    sus: 'In Gruppenarbeiten sage ich meine Ideen und arbeite mit.',
    lk: 'In Gruppenarbeiten bringt {Name} Ideen ein und arbeitet mit.',
    extra: { sus: 'Wir hatten keine Gruppenarbeit.', lk: 'Es gab keine Gruppenarbeit.' } },

  /* ---------- Kontrollfragen (nur SuS, zählen nicht zur Note) ---------- */
  { id: 'K1', krit: 'K', typ: 'zust', richtig: 1,
    sus: 'Bitte tippen Sie bei dieser Aussage „trifft kaum zu“ an.' },
  { id: 'K2', krit: 'K', typ: 'haeuf', richtig: 2,
    sus: 'Mit dieser Frage prüfen wir, ob Sie genau lesen: Bitte tippen Sie „manchmal“ an.' }
];

// Arbeitshaltung: einmal pro Person, ohne Note
export const ARBEITSHALTUNG = [
  { id: 'H1', krit: 'H', typ: 'haeuf', gut: -1,
    sus: 'Ich komme zu spät zum Unterricht – am Morgen oder nach der Pause.',
    lk: '{Name} kommt zu spät – am Morgen oder nach der Pause.' },
  { id: 'H3', krit: 'H', typ: 'haeuf', gut: -1,
    sus: 'Im Unterricht lege ich den Kopf auf den Tisch, drehe mich weg oder hänge tief im Stuhl.',
    lk: '{Name} legt den Kopf auf den Tisch, dreht sich weg oder hängt tief im Stuhl.' },
  { id: 'H4', krit: 'H', typ: 'haeuf', gut: 1,
    sus: 'Ich habe meine Unterlagen und einen Stift dabei.',
    lk: '{Name} hat Unterlagen und Stift dabei.' },
  { id: 'H5', krit: 'H', typ: 'haeuf', gut: 1,
    sus: 'Wenn ich gefehlt habe, hole ich verpasste Inhalte selbst nach.',
    lk: 'Wenn {Name} gefehlt hat, holt {Name} Verpasstes selbst nach.',
    extra: { sus: 'Ich habe nicht gefehlt.', lk: '{Name} hat nicht gefehlt.' } },
  { id: 'H6', krit: 'H', typ: 'haeuf', gut: -1,
    sus: 'Ich gehe während des Unterrichts aus dem Raum, z. B. zur Toilette oder zum Telefonieren.',
    lk: '{Name} geht während des Unterrichts aus dem Raum.' },
  { id: 'H7', krit: 'H', typ: 'haeuf', gut: 1,
    sus: 'Ich erledige Aufgaben für zuhause (z. B. ILS) bis zur Frist.',
    lk: '{Name} erledigt Aufgaben für zuhause bis zur Frist.',
    extra: { sus: 'Wir hatten keine Aufgaben für zuhause.', lk: 'Es gab keine Aufgaben für zuhause.' } }
];

// Anonymes Feedback an die Lehrkraft ({Lehrkraft} = eingestellter Name, {LehrkraftDativ} = „Herrn …“)
//
// Nachfragen: nach = [{ id, bei, text, opt, frei?, max?, hinweis? }]. Wer eine Antwort aus „bei“ wählt (Nummern der
// Antworten: zust 0 = „trifft gar nicht zu“ … 4 = „trifft voll zu“), bekommt direkt danach die Nachfrage (mehrere Antworten
// möglich, dazu freiwillig ein eigener Text). Dieselbe Nachfrage (gleiche id) kann an zwei Fragen hängen, z. B. an
// „behandelt alle fair“ UND „bevorzugt“ – sie kommt dann nur einmal, nach der ersten Frage, die sie auslöst.
const NACH_AUFGABE = { id: 'F2n', text: 'Woran liegt es meistens, wenn Sie nicht wissen, was Sie bei einer Aufgabe machen sollen?',
  opt: ['Die Aufgabe ist schwer formuliert.',
    '{Lehrkraft} erklärt die Aufgabe zu schnell.',
    'Es sind zu viele Teilaufgaben auf einmal.',
    'Ich verstehe die Fachwörter nicht.',
    'Es ist zu laut, und ich höre die Erklärung nicht gut.',
    'Ich traue mich nicht nachzufragen.',
    'Ich war abgelenkt (z. B. Handy oder Gespräche).'],
  frei: 'Anderer Grund (freiwillig):' };
const NACH_UNFAIR = { id: 'F3n', text: 'Wobei erleben Sie das als ungerecht?',
  opt: ['Wer im Unterricht drankommt.',
    'Noten und Bewertungen.',
    'Regeln gelten nicht für alle gleich (z. B. Zuspätkommen, Handy, Essen).',
    'Wer Hilfe oder Aufmerksamkeit bekommt.',
    'Mit manchen spricht {Lehrkraft} freundlicher als mit anderen.'],
  frei: 'Was genau? (freiwillig)' };
const TEMPO_WANN = ['Wenn {Lehrkraft} etwas erklärt.',
  'In Arbeitsphasen (allein oder in der Gruppe).',
  'Bei der Besprechung der Aufgaben.',
  'Bei Diskussionen.'];

export const FEEDBACK = [
  { id: 'F1', typ: 'zust', pol: 1, text: '{Lehrkraft} erklärt Aufgaben so, dass ich weiß, was ich tun soll.',
    nach: [{ ...NACH_AUFGABE, bei: [0, 1, 2] }] },
  { id: 'F2', typ: 'zust', pol: -1, text: 'Ich weiß oft nicht, was ich bei einer Aufgabe machen soll.',
    nach: [{ ...NACH_AUFGABE, bei: [2, 3, 4] }] },
  { id: 'F3', typ: 'zust', pol: 1, text: '{Lehrkraft} behandelt alle fair.',
    nach: [{ ...NACH_UNFAIR, bei: [0, 1, 2] }] },
  { id: 'F4', typ: 'zust', pol: -1, text: 'Manche Schülerinnen und Schüler werden von {LehrkraftDativ} bevorzugt.',
    nach: [{ ...NACH_UNFAIR, bei: [2, 3, 4] }] },
  { id: 'F5', typ: 'liste', text: 'Ich habe mich durch eine Äußerung von {LehrkraftDativ} verletzt oder beleidigt gefühlt.',
    opt: ['nie', 'einmal', 'mehrmals', 'oft'],
    // bei „einmal“, „mehrmals“ oder „oft“; längerer Freitext, damit die SuS schildern können, was passiert ist
    nach: [{ id: 'F5n', bei: [1, 2, 3], text: 'In welcher Situation war das?',
      opt: ['Ich wurde vor der Klasse kritisiert, und das war mir peinlich.',
        'Der Ton war unfreundlich oder zu laut.',
        'Es ging um meine Leistung (z. B. eine Antwort oder eine Note).',
        'Es ging um meine Sprache oder mein Deutsch.',
        'Es ging um meine Herkunft, meine Religion oder mein Aussehen.',
        'Es war ein Witz oder Ironie, den ich nicht lustig fand.',
        'Ich wurde ermahnt (z. B. wegen Zuspätkommen oder Handy) und fand das ungerecht.'],
      frei: 'Was ist passiert? Was hat Sie verletzt? Was hätte geholfen? (freiwillig)', max: 800 }] },
  { id: 'F6', typ: 'zust', pol: 1, text: 'Ich traue mich, im Unterricht Fragen zu stellen.',
    nach: [{ id: 'F6n', bei: [0, 1, 2], text: 'Was hält Sie davon ab, im Unterricht Fragen zu stellen?',
      opt: ['Ich habe Angst, dass die Klasse über mich lacht oder schlecht redet.',
        'Ich habe Angst, wie {Lehrkraft} reagiert (z. B. genervt oder unfreundlich).',
        'Ich will nicht zeigen, dass ich etwas nicht verstanden habe.',
        'Es ist schwer für mich, die Frage auf Deutsch zu sagen.',
        'Ich weiß oft nicht genau, was ich fragen soll.',
        'Es ist zu laut, oder es gibt keinen passenden Moment.',
        'Ich frage lieber Mitschülerinnen und Mitschüler.',
        'Ich habe meistens keine Fragen.'],
      frei: 'Anderer Grund (freiwillig):' }] },
  { id: 'F7', typ: 'liste', text: 'Das Tempo im Unterricht ist für mich …',
    opt: ['viel zu langsam', 'etwas zu langsam', 'genau richtig', 'etwas zu schnell', 'viel zu schnell'],
    nach: [{ id: 'F7l', bei: [0, 1], text: 'Wann ist es Ihnen zu langsam?', opt: TEMPO_WANN, frei: 'Anderes (freiwillig):' },
      { id: 'F7s', bei: [3, 4], text: 'Wann ist es Ihnen zu schnell?', opt: TEMPO_WANN, frei: 'Anderes (freiwillig):' }] },
  { id: 'F8', typ: 'zust', pol: 1, text: 'Die Materialien (z. B. Arbeitsblätter, Texte) sind sprachlich gut zu verstehen.',
    nach: [{ id: 'F8n', bei: [0, 1, 2], text: 'Was ist an den Materialien schwer?',
      opt: ['Die Fachwörter.', 'Die langen Sätze.', 'Die Aufgabenstellung.', 'Es ist zu viel Text.', 'Es ist zu wenig Platz zum Schreiben.'],
      frei: 'Anderes (freiwillig):' }] },
  { id: 'F16', typ: 'zust', pol: 1, text: 'Ich lerne im Unterricht bei {LehrkraftDativ} viel.' },
  { id: 'F12', typ: 'zust', pol: -1, text: 'Im Unterricht ist es oft so unruhig, dass ich mich schlecht konzentrieren kann.',
    nach: [{ id: 'F12n', bei: [2, 3, 4], text: 'Was stört Sie am meisten?',
      opt: ['Nebengespräche.', 'Handys.', 'Zuspätkommen oder Rein und Raus während des Unterrichts.', 'Essen im Unterricht.', 'Lautes Lachen oder Witze.'],
      frei: 'Anderes (freiwillig):' },
    { id: 'F12p', bei: [2, 3, 4], text: 'Wann ist es am unruhigsten?',
      opt: ['Am Anfang der Stunde.', 'In Arbeitsphasen.', 'Bei der Besprechung.', 'Am Ende der Stunde.'] }] },
  { id: 'F13', typ: 'zust', pol: 1, text: '{Lehrkraft} bleibt ruhig, wenn es Streit oder Unruhe gibt.' },
  { id: 'F14', typ: 'zust', pol: 1, text: 'Ich weiß, wie meine mündliche Note entsteht.' },
  { id: 'F15', typ: 'zust', richtig: 2, kontrolle: true, text: 'Bitte tippen Sie hier „teils, teils“ an.' }
];

// Alle Nachfragen einmal (je id), mit den Fragen, die sie auslösen: [{ n, ausloeser: [{ f, bei }] }]
export function nachfragen() {
  const m = new Map();
  for (const f of FEEDBACK) for (const n of f.nach || []) {
    if (!m.has(n.id)) m.set(n.id, { n, ausloeser: [] });
    m.get(n.id).ausloeser.push({ f, bei: n.bei });
  }
  return [...m.values()];
}

// Worterklärungen zum Antippen (m = Wortformen, die im Text erkannt werden)
export const GLOSSAR = [
  { w: 'freiwillig', m: ['freiwillig'], e: 'Sie melden sich selbst. Niemand hat Sie gefragt.' },
  { w: 'Besprechung', m: ['Besprechung', 'besprechen'], e: 'Wir sprechen gemeinsam über die Lösungen.' },
  { w: 'Unterlagen', m: ['Unterlagen'], e: 'Arbeitsblätter, Hefte, Bücher und Notizen aus dem Unterricht' },
  { w: 'Arbeitsphase', m: ['Arbeitsphasen', 'Arbeitsphase'], e: 'Zeit im Unterricht, in der Sie allein oder in einer Gruppe an einer Aufgabe arbeiten' },
  { w: 'Einzelarbeit', m: ['Einzelarbeit'], e: 'Sie arbeiten allein an einer Aufgabe.' },
  { w: 'Gruppenarbeit', m: ['Gruppenarbeiten', 'Gruppenarbeit'], e: 'Sie arbeiten mit anderen zusammen an einer Aufgabe.' },
  { w: 'Fachbegriff', m: ['Fachbegriffe', 'Fachbegriff', 'Fachwort'], e: 'ein Wort aus dem Fach, das man im Unterricht lernt' },
  { w: 'Praxis', m: ['Praxis'], e: 'Ihre Arbeit im Ausbildungsbetrieb' },
  { w: 'ergänzen', m: ['ergänzen', 'ergänze'], e: 'etwas dazusagen, das noch fehlt' },
  { w: 'Diskussion', m: ['Diskussionen', 'Diskussion'], e: 'Mehrere Personen sagen ihre Meinung und ihre Gründe.' },
  { w: 'akzeptieren', m: ['akzeptieren'], e: 'etwas gelten lassen, auch wenn man es selbst anders sieht' },
  { w: 'Fallbeispiel', m: ['Fallbeispiel'], e: 'eine Geschichte über einen Menschen, an der wir im Unterricht lernen' },
  { w: 'Selbsteinschätzung', m: ['Selbsteinschätzung'], e: 'Sie sagen selbst, wie gut Sie etwas machen.' },
  { w: 'Äußerung', m: ['Äußerung'], e: 'etwas, das jemand sagt' },
  { w: 'bevorzugen', m: ['bevorzugt'], e: 'jemanden besser behandeln als andere' },
  { w: 'Tempo', m: ['Tempo'], e: 'wie schnell es im Unterricht vorangeht' },
  { w: 'unruhig', m: ['unruhig'], e: 'laut, viele reden oder bewegen sich' }
];

/* ---------- Rechnen (nur Server) ---------- */

const FRAGE = new Map([...FRAGEN, ...ARBEITSHALTUNG].map((f) => [f.id, f]));
export const frage = (id) => FRAGE.get(id);
export const NOTEN_FRAGEN = FRAGEN.filter((f) => f.krit !== 'K');
export const KONTROLL_FRAGEN = FRAGEN.filter((f) => f.krit === 'K');

export function anzahlAntworten(f) {
  if (f.opt) return f.opt.length;
  return SKALEN[f.typ].length;
}

// Punkte (0–4) für eine Antwort; null = zählt nicht („x“ = Zusatzantwort, „nb“ = kann ich nicht beurteilen)
export function punkte(f, wert) {
  if (!Number.isInteger(wert)) return null;
  if (f.opt) return f.opt[wert] ? f.opt[wert].p : null;
  if (wert < 0 || wert > 4) return null;
  return f.pol === -1 ? 4 - wert : wert;
}

// Gültige Antwort?  SuS: Zahl oder „x“ (wenn es eine Zusatzantwort gibt); Lehrkraft zusätzlich „nb“
export function antwortGueltig(f, wert, rolle = 'sus') {
  if (wert === 'x') return !!f.extra;
  if (wert === 'nb') return rolle === 'lk';
  return Number.isInteger(wert) && wert >= 0 && wert < anzahlAntworten(f);
}

const runden1 = (x) => Math.round(x * 10) / 10;

// Note aus den Antworten: Durchschnitt je Kriterium, gewichtet, Note = 6,0 − 1,25 · G
export function auswerten(antworten, gewichte = GEWICHTE_STANDARD) {
  const je = {};
  for (const k of KRITERIEN) je[k.id] = { summe: 0, anzahl: 0 };
  for (const f of NOTEN_FRAGEN) {
    const p = punkte(f, antworten[f.id]);
    if (p === null) continue;
    je[f.krit].summe += p;
    je[f.krit].anzahl += 1;
  }
  const kriterien = {};
  let gSumme = 0, wSumme = 0;
  for (const k of KRITERIEN) {
    const { summe, anzahl } = je[k.id];
    const wert = anzahl ? summe / anzahl : null;
    kriterien[k.id] = wert === null ? null : Math.round(wert * 100) / 100; // 0–4, zwei Stellen
    if (wert !== null) { gSumme += wert * (gewichte[k.id] || 0); wSumme += gewichte[k.id] || 0; }
  }
  if (!wSumme) return { note: null, g: null, kriterien };
  const g = gSumme / wSumme;
  const note = Math.min(6, Math.max(1, runden1(6 - 1.25 * g)));
  return { note, g: Math.round(g * 100) / 100, kriterien,
    kriterienNoten: Object.fromEntries(Object.entries(kriterien).map(([k, w]) => [k, w === null ? null : Math.min(6, Math.max(1, runden1(6 - 1.25 * w)))])) };
}

// Auffälligkeiten für die Lehrkraft (⚠ im Gesprächsbogen)
export function auffaelligkeiten(antworten, zuSchnell = 0) {
  const a = antworten || {};
  const z = (id) => (Number.isInteger(a[id]) ? a[id] : -1);
  const liste = [];
  for (const k of KONTROLL_FRAGEN) {
    if (a[k.id] !== undefined && a[k.id] !== k.richtig) liste.push(`Kontrollfrage ${k.id} falsch beantwortet`);
  }
  if (z('R3') >= 3 && z('R4') >= 3) liste.push('Widerspruch R3/R4: „Antworten passen genau zur Frage“ und „erzähle oft länger von anderen Dingen“');
  if (z('AK1') >= 2 && z('AK2') >= 3) liste.push('Widerspruch AK1/AK2: meldet sich oft, aber in den meisten Stunden gar nicht');
  if (z('AK1') >= 3 && z('AK5') >= 3) liste.push('Widerspruch AK1/AK5: meldet sich sehr oft, wartet aber meistens, bis drangenommen');
  if (z('AK10') >= 3 && z('AK5') >= 3) liste.push('Widerspruch AK10/AK5: meldet sich oft als Erste/r, wartet aber meistens, bis drangenommen');
  if (z('P1') >= 3 && z('P5') >= 3) liste.push('Widerspruch P1/P5: schreibt früh etwas auf, braucht aber lange, bis er/sie anfängt');
  if (z('Z1') === 4 && z('Z2') >= 3) liste.push('Widerspruch Z1/Z2: kann immer wiedergeben, redet aber oft nebenher');
  const zust = NOTEN_FRAGEN.filter((f) => f.typ === 'zust' && Number.isInteger(a[f.id]));
  if (zust.length >= 8) {
    const zaehl = [0, 0, 0, 0, 0];
    for (const f of zust) zaehl[a[f.id]]++;
    const max = Math.max(...zaehl);
    if (max / zust.length >= 0.8) liste.push(`Gleiches Muster: bei ${max} von ${zust.length} Zustimmungsfragen „${SKALEN.zust[zaehl.indexOf(max)]}“`);
  }
  if (zuSchnell >= 5) liste.push(`${zuSchnell}-mal schneller getippt, als man lesen kann`);
  return liste;
}

/* ---------- Vier Items für den Gesprächsbogen ----------
 * Auswahl „passend zum Unterschied“: Gibt sich die Person eine mindestens 1,0 bessere Note, als der Bogen ergibt,
 * kommen 1 Stärke + 3 Gesprächsanlässe auf den Bogen (woher kommt die Note aus dem Bogen?); gibt sie sich eine
 * mindestens 1,0 schlechtere Note, 3 Stärken + 1 Gesprächsanlass (zum Ermutigen); sonst 2 + 2.
 * Stärke = Antwort mit 3–4 Punkten, Gesprächsanlass = 0–1 Punkte (Punkte schon umgepolt). Extremere Antworten
 * zuerst, bei Gleichstand Kernfragen, dann das stärker gewichtete Kriterium. Nie zwei Items aus demselben Kriterium
 * (nur wenn sonst nichts übrig ist). Grenzfälle kommen nie auf den Bogen.
 * KURZ: knappe Fassung jeder Frage für den Bogen (Aussagen in Ich-Form, damit „trifft voll zu“ dazu passt).
 */
const KERNFRAGEN = new Set(['AK1', 'AK2', 'AK10', 'AK5', 'R5', 'R1', 'T2', 'A1', 'A2', 'A8', 'Z1', 'Z2']);
const GRENZFAELLE = new Set(['P1', 'Z4', 'T4', 'T5', 'A3', 'AK6']);
export const KURZ = {
  R1: '„Meine Lösung muss die Lehrkraft oft verbessern.“',
  R5: '„Meine Antworten sind meistens fachlich richtig.“',
  R3: '„Meine Antworten passen genau zur Frage.“',
  R4: '„Ich erzähle oft von Dingen, die nicht zur Frage gehören.“',
  T1: 'Was passt eher zu Ihnen?',
  T2: 'Warum-Frage – was machen Sie meistens?',
  T3: 'Antwort einer Mitschülerin ist nicht ganz richtig – was tun Sie?',
  T4: '„Ich bringe passende Erfahrungen aus der Praxis ein.“',
  T5: '„Beim Fallbeispiel erkenne ich, was wichtig ist.“',
  T6: 'Schwierige Frage, Antwort steht nicht in den Unterlagen – was tun Sie?',
  A1: '„Ich benutze die Fachbegriffe aus dem Unterricht.“',
  A2: '„Ich antworte meist nur mit einem Wort oder halben Satz.“',
  A3: '„Die anderen verstehen, was ich meine.“',
  A4: 'Das Fachwort fällt Ihnen nicht ein – was tun Sie?',
  A5: '„Die Lehrkraft fragt oft nach, weil sie mich nicht versteht.“',
  A6: 'Bild beschreiben – welche Antwort ist typisch?',
  A7: '„Oft heißt es: ‚Bitte lauter!‘ oder ‚Noch einmal, bitte.‘“',
  A8: '„Mich verstehen alle im ganzen Klassenraum gut.“',
  AK1: 'Wie oft melden Sie sich pro Stunde freiwillig?',
  AK2: 'In wie vielen Stunden melden Sie sich gar nicht?',
  AK10: '„Ich melde mich oft, bevor sich jemand anderes meldet.“',
  AK5: '„Meistens warte ich, bis ich drangenommen werde.“',
  AK6: '„Wenn ich beim Deutsch unsicher bin, sage ich lieber nichts.“',
  AK7: '„Wenn ich etwas nicht verstehe, frage ich lieber nicht nach.“',
  AK8: 'Was passt eher zu Ihnen?',
  AK9: '„Am Anfang der Stunde mache ich mit, später höre ich auf.“',
  Z1: '„Ich kann wiedergeben, was eine Mitschülerin gesagt hat.“',
  Z2: '„Während jemand spricht, rede ich mit meinem Nachbarn.“',
  Z3: '„Im Unterricht bin ich privat am Handy.“',
  Z4: '„In Diskussionen ist mir wichtig, dass ich recht habe.“',
  Z5: '„Ich kann akzeptieren, dass zwei Antworten richtig sein können.“',
  P1: '„Bei Einzelarbeit habe ich nach 5 Minuten etwas aufgeschrieben.“',
  P5: '„In Arbeitsphasen brauche ich lange, bis ich anfange.“',
  P3: 'Sie verstehen eine Aufgabe nicht – was tun Sie?',
  P4: '„In Gruppenarbeiten sage ich meine Ideen und arbeite mit.“'
};
const KURZ_ANTWORT = {
  'T2:3': '„Ich erkläre die Antwort und verbinde sie mit früher Gelerntem.“',
  'A6:3': '„… allein in ihrem Zimmer im Pflegeheim. Ich glaube, sie ist einsam …“'
};

function itemAntwort(f, wert) {
  if (!f.opt) return SKALEN[f.typ][wert];
  const t = KURZ_ANTWORT[`${f.id}:${wert}`] || f.opt[wert].sus;
  return f.typ === 'wahl' && !t.startsWith('„') ? `„${t}“` : t;
}

export function gespraechsItems(antworten, selbst, eigene, gewichte = GEWICHTE_STANDARD) {
  const a = antworten || {};
  const kand = NOTEN_FRAGEN.map((f, i) => ({ f, i, p: GRENZFAELLE.has(f.id) ? null : punkte(f, a[f.id]) })).filter((x) => x.p !== null);
  let nS = 2, nA = 2;
  if (Number.isFinite(selbst) && Number.isFinite(eigene)) {
    const d = runden1(selbst - eigene);
    if (d >= 1) { nS = 1; nA = 3; } else if (d <= -1) { nS = 3; nA = 1; }
  }
  const rang = (x, y) => (KERNFRAGEN.has(x.f.id) ? 0 : 1) - (KERNFRAGEN.has(y.f.id) ? 0 : 1) || (gewichte[y.f.krit] || 0) - (gewichte[x.f.krit] || 0) || x.i - y.i;
  const listen = {
    S: kand.filter((x) => x.p >= 3).sort((x, y) => y.p - x.p || rang(x, y)),
    A: kand.filter((x) => x.p <= 1).sort((x, y) => x.p - y.p || rang(x, y)),
    M: kand.filter((x) => x.p === 2).sort(rang) // Reserve (teils, teils) – kommt als Gesprächsanlass auf den Bogen
  };
  const gewaehlt = [];
  const nimm = (quelle, art, kritEinmal) => {
    const x = listen[quelle].find((c) => !gewaehlt.some((g) => g.x === c) && (!kritEinmal || !gewaehlt.some((g) => g.x.f.krit === c.f.krit)));
    if (x) gewaehlt.push({ x, art });
    return !!x;
  };
  // abwechselnd auswählen, die größere Gruppe beginnt (z. B. Anlass, Stärke, Anlass, Anlass)
  const plan = [];
  for (let s = nS, an = nA, gross = nA >= nS ? 'A' : 'S'; s + an > 0;) {
    const naechste = plan.length % 2 === 0 ? gross : (gross === 'A' ? 'S' : 'A');
    const art = (naechste === 'A' ? an : s) > 0 ? naechste : (naechste === 'A' ? 'S' : 'A');
    plan.push(art);
    if (art === 'A') an--; else s--;
  }
  const fehlt = plan.filter((art) => !nimm(art, art, true));
  for (const art of fehlt) {
    const andere = art === 'A' ? 'S' : 'A';
    nimm(andere, andere, true) || nimm('M', 'A', true) || nimm(art, art, false) || nimm(andere, andere, false) || nimm('M', 'A', false);
  }
  const reihe = (art) => gewaehlt.filter((g) => g.art === art).map(({ x }) => ({
    id: x.f.id, art: art === 'S' ? 'staerke' : 'anlass', frage: KURZ[x.f.id] || x.f.sus, antwort: itemAntwort(x.f, a[x.f.id])
  }));
  return [...reihe('S'), ...reihe('A')];
}

/* ---------- Fassung für die Handys (ohne Punkte, ohne Polung) ---------- */

// Die Lehrkraft sieht die Fragen so, wie die SuS sie gesehen haben (sie füllt selbst keinen Bogen aus –
// die „lk“-Texte im Katalog werden zurzeit nicht verwendet).
const ohnePunkte = (f) => {
  const aus = { id: f.id, krit: f.krit === 'K' ? 'K' : (f.krit === 'H' ? 'H' : 'N'), typ: f.typ, text: f.sus };
  if (f.opt) aus.opt = f.opt.map((o) => o.sus);
  if (f.extra) aus.extra = f.extra.sus;
  if (f.bild) { aus.bild = f.bild; aus.bildText = f.bildText || ''; }
  return aus;
};

/* ---------- Rückmeldung an die SuS nach einem Bogen ----------
 * Jede Gruppe fasst Fragen zu einem Verhalten zusammen. Aus den eigenen Antworten werden bis zu zwei Stärken
 * (Gruppen mit hohem Wert) und bis zu zwei Tipps (Gruppen, deren Verbesserung am meisten bringt) gewählt.
 * Übersetzungen: public/i18n/<sprache>.json unter „rm“ (gleiche Kennung).
 */
export const RUECKMELDUNG = [
  { id: 'R_genau', krit: 'R', fragen: ['R1', 'R3', 'R4'],
    staerke: 'Ihre Antworten passen genau zur Frage.',
    tipp: 'Hören Sie genau zu, was gefragt ist, und antworten Sie genau darauf. Kurz und richtig ist besser als lang.' },
  { id: 'R_richtig', krit: 'R', fragen: ['R5'],
    staerke: 'Ihre Antworten sind meistens fachlich richtig.',
    tipp: 'Schauen Sie sich vor der Stunde 10 Minuten lang Ihre Unterlagen aus den letzten Stunden an. Dann sind Ihre Antworten öfter richtig.' },
  { id: 'T_warum', krit: 'T', fragen: ['T1', 'T2', 'T6'],
    staerke: 'Sie erklären auch, warum etwas so ist – nicht nur, was in den Unterlagen steht.',
    tipp: 'Sagen Sie nicht nur Fakten. Erklären Sie mit eigenen Worten, warum etwas so ist. Eine Idee ist besser als nichts.' },
  { id: 'T_ergaenzen', krit: 'T', fragen: ['T3'],
    staerke: 'Wenn eine Antwort nicht ganz stimmt, melden Sie sich und ergänzen sie.',
    tipp: 'Eine Antwort stimmt nicht ganz? Melden Sie sich und ergänzen Sie sie – statt nichts zu sagen oder dazwischenzurufen.' },
  { id: 'T_praxis', krit: 'T', fragen: ['T4', 'T5'],
    staerke: 'Sie bringen passende Erfahrungen aus der Praxis ein und erkennen, was in einem Fall wichtig ist.',
    tipp: 'Erzählen Sie von Ihrer Praxis, wenn es zum Thema passt, zum Beispiel: „Ich habe in der Praxis erlebt, dass …“.' },
  { id: 'A_fach', krit: 'A', fragen: ['A1', 'A4'],
    staerke: 'Sie benutzen Fachbegriffe. Und wenn Ihnen ein Wort fehlt, beschreiben Sie es.',
    tipp: 'Benutzen Sie die Fachbegriffe aus dem Unterricht. Fehlt Ihnen ein Wort, beschreiben Sie es mit einfachen Worten.' },
  { id: 'A_saetze', krit: 'A', fragen: ['A2', 'A6'],
    staerke: 'Sie antworten in ganzen Sätzen.',
    tipp: 'Antworten Sie in ganzen Sätzen. Nicht nur „Eine Frau.“, sondern: „Auf dem Bild sitzt eine ältere Frau am Fenster.“' },
  { id: 'A_klar', krit: 'A', fragen: ['A3', 'A5'],
    staerke: 'Die anderen verstehen gut, was Sie meinen.',
    tipp: 'Überlegen Sie kurz, bevor Sie sprechen: Was ist mein wichtigster Satz? Sagen Sie ihn kurz und klar.' },
  { id: 'A_laut', krit: 'A', fragen: ['A7', 'A8'],
    staerke: 'Sie sprechen laut und deutlich.',
    tipp: 'Sprechen Sie laut und deutlich – so, dass alle im ganzen Klassenraum Sie gut verstehen. Schauen Sie dabei in die Klasse.' },
  { id: 'AK_melden', krit: 'AK', fragen: ['AK1', 'AK2', 'AK5', 'AK10'],
    staerke: 'Sie melden sich von sich aus und sagen Ihre Lösungen.',
    tipp: 'Nehmen Sie sich vor: In jeder Stunde melde ich mich mindestens zweimal von selbst – zum Beispiel, wenn wir Aufgaben besprechen.' },
  { id: 'AK_dranbleiben', krit: 'AK', fragen: ['AK9'],
    staerke: 'Sie machen bis zum Ende der Stunde mit.',
    tipp: 'Bleiben Sie bis zum Ende der Stunde dabei. Melden Sie sich auch in der zweiten Hälfte.' },
  { id: 'AK_mut', krit: 'AK', fragen: ['AK6', 'AK8'],
    staerke: 'Sie trauen sich, etwas zu sagen, auch wenn Sie nicht ganz sicher sind.',
    tipp: 'Trauen Sie sich: Sagen Sie Ihre Idee auch, wenn Sie nicht ganz sicher sind oder Ihr Deutsch nicht perfekt ist. Fehler gehören zum Lernen.' },
  { id: 'AK_fragen', krit: 'AK', fragen: ['AK7'],
    staerke: 'Sie fragen nach, wenn Sie etwas nicht verstehen.',
    tipp: 'Fragen Sie nach, wenn Sie etwas nicht verstehen. Oft haben andere die gleiche Frage.' },
  { id: 'Z_zuhoeren', krit: 'Z', fragen: ['Z1', 'Z2'],
    staerke: 'Sie hören zu, wenn andere sprechen.',
    tipp: 'Hören Sie zu, wenn andere sprechen – ohne Nebengespräche. Dann können Sie gut an ihre Antworten anknüpfen.' },
  { id: 'Z_handy', krit: 'Z', fragen: ['Z3'],
    staerke: 'Sie lassen sich im Unterricht nicht vom Handy ablenken.',
    tipp: 'Legen Sie das Handy im Unterricht weg – außer wir arbeiten damit.' },
  { id: 'Z_offen', krit: 'Z', fragen: ['Z4', 'Z5'],
    staerke: 'Sie lassen andere Meinungen gelten.',
    tipp: 'Hören Sie sich in Diskussionen die anderen Meinungen an. Oft können zwei Antworten richtig sein.' },
  { id: 'P_schreiben', krit: 'P', fragen: ['P1'],
    staerke: 'In der Einzelarbeit schreiben Sie Ihre Lösungen selbst auf.',
    tipp: 'Schreiben Sie in der Einzelarbeit Ihre eigene Lösung auf – auch wenn sie noch nicht perfekt ist. Bei der Besprechung sehen Sie dann, was Sie schon können.' },
  { id: 'P_anfangen', krit: 'P', fragen: ['P3', 'P5'],
    staerke: 'In Arbeitsphasen fangen Sie schnell an – und wenn Sie eine Aufgabe nicht verstehen, fragen Sie nach.',
    tipp: 'Fangen Sie in Arbeitsphasen sofort an. Sie verstehen eine Aufgabe nicht? Lesen Sie sie noch einmal – oder fragen Sie nach.' },
  { id: 'P_gruppe', krit: 'P', fragen: ['P4'],
    staerke: 'In Gruppenarbeiten sagen Sie Ihre Ideen.',
    tipp: 'Sagen Sie in Gruppenarbeiten Ihre Ideen. Ihre Gruppe braucht Sie.' }
];

// Stärken: Wert ab 3 (von 4); sonst „Darauf können Sie aufbauen“ ab 2. Tipps: Wert unter 3, sortiert nach
// (fehlende Punkte)² × √(Gewicht einer Frage im Kriterium) × ⁴√(Fragen der Gruppe): die deutlichste Schwäche zuerst,
// bei ähnlicher Schwäche das, was für das Ergebnis mehr zählt (z. B. Aktivität).
export function rueckmeldung(antworten, gewichte = GEWICHTE_STANDARD) {
  const a = antworten || {};
  const anzahl = {};
  for (const f of NOTEN_FRAGEN) if (punkte(f, a[f.id]) !== null) anzahl[f.krit] = (anzahl[f.krit] || 0) + 1;
  const gruppen = [];
  for (const g of RUECKMELDUNG) {
    const pk = g.fragen.map((id) => punkte(frage(id), a[id])).filter((p) => p !== null);
    if (!pk.length) continue;
    const wert = pk.reduce((x, y) => x + y, 0) / pk.length;
    const gew = gewichte[g.krit] || 0;
    gruppen.push({ id: g.id, krit: g.krit, wert, rang: wert + gew / 100 + pk.length / 100,
      gewinn: (4 - wert) ** 2 * Math.sqrt(gew / (anzahl[g.krit] || 1)) * Math.sqrt(Math.sqrt(pk.length)) });
  }
  // bis zu n Gruppen: möglichst aus verschiedenen Kriterien und nicht aus den Kriterien in „meiden“
  const waehle = (liste, n, meiden = []) => {
    const aus = [];
    const nimm = (bed) => { for (const g of liste) if (aus.length < n && !aus.includes(g) && bed(g)) aus.push(g); };
    nimm((g) => !meiden.includes(g.krit) && !aus.some((x) => x.krit === g.krit));
    nimm((g) => !aus.some((x) => x.krit === g.krit));
    nimm(() => true);
    return aus;
  };
  // zuerst die Tipps (was am meisten bringt), dann die Stärken – möglichst aus anderen Kriterien als die Tipps
  const tipps = waehle(gruppen.filter((g) => g.wert < 3).sort((x, y) => y.gewinn - x.gewinn), 2);
  const tippKrit = tipps.map((g) => g.krit);
  let basis = 'stark';
  let staerken = waehle(gruppen.filter((g) => g.wert >= 3).sort((x, y) => y.rang - x.rang), 2, tippKrit);
  if (!staerken.length) { basis = 'ansatz'; staerken = waehle(gruppen.filter((g) => g.wert >= 2).sort((x, y) => y.rang - x.rang), 1, tippKrit); }
  if (!staerken.length) basis = 'keine';
  return { basis, staerken: staerken.map((g) => g.id), tipps: tipps.map((g) => g.id) };
}

export function katalogFuerClient(rolle = 'sus') {
  const fragen = (rolle === 'lk' ? NOTEN_FRAGEN : FRAGEN).map((f) => {
    const o = ohnePunkte(f);
    if (rolle === 'lk') o.krit = f.krit; // die Lehrkraft-Seite gruppiert nach Kriterium
    return o;
  });
  const aus = {
    skalen: SKALEN,
    fragen,
    arbeitshaltung: ARBEITSHALTUNG.map((f) => (rolle === 'lk' ? { ...ohnePunkte(f), gut: f.gut } : ohnePunkte(f))),
    glossar: GLOSSAR,
    rueckmeldung: Object.fromEntries(RUECKMELDUNG.map((g) => [g.id, { staerke: g.staerke, tipp: g.tipp }]))
  };
  if (rolle === 'lk') aus.kriterien = KRITERIEN;
  return aus;
}

export function feedbackFuerClient() {
  return {
    skalen: { zust: SKALEN.zust },
    fragen: FEEDBACK.map((f) => ({ id: f.id, typ: f.typ, text: f.text, opt: f.opt, extra: f.extra, nach: f.nach })),
    glossar: GLOSSAR
  };
}

// Nachfrage (mehrere Antworten): Liste verschiedener Nummern der Antworten, darf leer sein
export function nachfrageGueltig(n, wert) {
  return Array.isArray(wert) && wert.length <= n.opt.length && new Set(wert).size === wert.length &&
    wert.every((w) => Number.isInteger(w) && w >= 0 && w < n.opt.length);
}

export function feedbackGueltig(f, wert) {
  if (wert === 'x') return !!f.extra;
  const n = f.opt ? f.opt.length : 5;
  return Number.isInteger(wert) && wert >= 0 && wert < n;
}
