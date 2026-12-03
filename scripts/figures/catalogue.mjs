// Der Katalog aller Artikelgrafiken.
// Biersorten und Vergleiche entstehen aus den Tabellen der jeweiligen Seite,
// damit Bild und Text dieselben Zahlen zeigen. Alles Uebrige ist hier
// ausgeschrieben und nennt seine Quelle.

import { readFileSync, readdirSync } from 'node:fs';
import { styleProfile, duelProfile, publishedSlugs, pageFile, readBody, tables } from './content.mjs';
import { colorRangeFromWords, ebcColor as ebcColorOf, T } from './svg.mjs';

const stats = JSON.parse(readFileSync('data/beer-market-statistics.json', 'utf8'));
const stat = (slug) => stats.find((entry) => entry.slug === slug);

const dec = (value) => String(value).replace('.', ',');
const pct = (from, to) => (from === to ? `${dec(from)} %` : `${dec(from)} bis ${dec(to)} %`);
const BB = 'Quelle: Deutscher Brauer-Bund, Deutsche Brauwirtschaft in Zahlen 2025. Abruf November 2026.';
const OWN = 'Werte aus der Steckbrief-Tabelle dieser Seite. Stilangaben sind Spannen, keine Markenwerte.';

function bitterLabel(score) {
  if (score === null) return 'ohne Angabe';
  const [from, to] = score;
  const name = (value) => (value < 1.2 ? 'sehr mild' : value < 2.2 ? 'mild' : value < 3.4 ? 'moderat' : value < 4.4 ? 'deutlich' : 'kräftig');
  // "deutlich bis deutlich" waere Unsinn: fallen beide Enden in dieselbe
  // Stufe, nennt die Grafik sie nur einmal.
  return name(from) === name(to) ? name(from) : `${name(from)} bis ${name(to)}`;
}

// --------------------------------------------------------------- Biersorten
// Jede Sortenseite, die es gibt. Frueher stand hier eine Liste mit elf
// Namen -- genau die damals veroeffentlichten Seiten. Als die uebrigen
// achtzehn freigeschaltet wurden, gingen sie ohne Grafik live, weil niemand
// die Liste nachgezogen hatte. Aus dem Ordner gelesen kann das nicht
// passieren. Was davon erscheint, entscheidet weiterhin publishedSlugs()
// am Ende dieser Datei; styleProfile() ueberspringt Seiten ohne Steckbrief.
const STYLE_PAGES = readdirSync('content/biersorten', { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

function styleFigures() {
  const out = [];
  for (const name of STYLE_PAGES) {
    const slug = `/biersorten/${name}/`;
    const profile = styleProfile(slug);
    if (!profile) continue;
    const colorRange = colorRangeFromWords(profile.colorWords);
    const alcoholFree = name === 'alkoholfreies-bier';
    const alcohol = alcoholFree ? [0, 0.5] : profile.alcohol;
    const alcoholValue = alcoholFree ? '0,0 bis 0,5 % vol' : (profile.alcohol ? `${pct(profile.alcohol[0], profile.alcohol[1])} vol` : 'ohne Angabe');

    // Die Achse endete immer bei 10 %. Fuer die weit ueberwiegende Mehrheit
    // passt das, aber Eisbock reicht bis 14 und Imperial Stout bis 12: Dort
    // lief der Balken bis zum Rand und blieb dort stehen, waehrend daneben
    // "4 bis 12 % vol" stand. Wer nur auf den Balken sieht, liest 10.
    const alcoholMax = alcohol && alcohol[1] > 10 ? 15 : 10;
    const alcoholTicks = alcoholMax === 15 ? [0, 5, 10, 15] : [0, 2.5, 5, 7.5, 10];

    const metrics = [
      {
        label: 'Alkoholgehalt',
        value: alcoholValue,
        range: alcohol,
        min: 0, max: alcoholMax, ticks: alcoholTicks, suffix: ' %'
      },
      {
        label: 'Bitterkeit laut Steckbrief',
        value: bitterLabel(profile.bitterness),
        range: profile.bitterness,
        min: 0, max: 5, ticks: [0, 1, 2, 3, 4, 5],
        note: profile.bitternessText,
        fill: T.green
      },
      {
        label: 'Trinktemperatur',
        value: profile.temperature ? `${dec(profile.temperature[0])} bis ${dec(profile.temperature[1])} °C` : 'ohne Angabe',
        range: profile.temperature,
        min: 0, max: 16, ticks: [0, 4, 8, 12, 16], suffix: ' °'
      }
    ];

    // Ausgeschrieben statt mit Prozentzeichen: Der Alt-Text wird vorgelesen.
    const alcoholPhrase = alcoholFree
      ? 'Alkoholgehalt 0,0 bis 0,5 Prozent'
      : `Alkoholgehalt ${pct(profile.alcohol[0], profile.alcohol[1]).replace(' %', ' Prozent')}`;
    out.push({
      slug,
      file: `biersorten-${name}`,
      template: 'steckbrief',
      props: {
        profile: { ...profile, colorRange, metrics },
        eyebrow: 'Biersorte',
        source: OWN
      },
      // Der Alt-Text nennt die Werte, nicht das Bildmöbel. Wer die Grafik
      // nicht sieht, hat nichts davon zu erfahren, dass links ein Glas steht
      // und rechts Balken stehen -- er braucht die Zahlen.
      alt: `${profile.name} im Steckbrief: Farbe ${profile.colorWords.split(',')[0]}, ${alcoholPhrase}, Bitterkeit ${bitterLabel(profile.bitterness)}, Trinktemperatur ${profile.temperature ? `${dec(profile.temperature[0])} bis ${dec(profile.temperature[1])} Grad` : 'ohne Angabe'}.`,
      caption: `${profile.name} auf einen Blick: Farbe, ${alcoholFree ? 'Restalkohol' : 'Alkoholgehalt'}, Bitterkeit und Trinktemperatur. Die Werte sind Stilspannen aus der Tabelle unten — einzelne Marken können davon abweichen.`
    });
  }
  return out;
}

// ------------------------------------------------------------- Biervergleich
// Diese Seiten haben weiter unten eine eigene, von Hand gebaute Grafik. Wuerde
// der Duell-Katalog sie ebenfalls erzeugen, truege dieselbe Seite zwei
// Eintraege, und der spaetere ueberschriebe den frueheren stillschweigend.
const EIGENE_GRAFIK = new Set(['alkoholfrei-oder-null-komma-null', 'radler-oder-alsterwasser']);

// Wie bei den Sortenseiten aus dem Ordner gelesen statt von Hand gepflegt:
// Auch hier stand eine Liste mit genau den damals veroeffentlichten Seiten,
// und die dreizehn neuen waeren ohne Grafik live gegangen. duelProfile()
// ueberspringt, was keine zweispaltige Vergleichstabelle hat.
const DUEL_PAGES = readdirSync('content/biervergleich', { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !EIGENE_GRAFIK.has(entry.name))
  .map((entry) => entry.name)
  .sort();

function duelFigures() {
  const out = [];
  for (const name of DUEL_PAGES) {
    const slug = `/biervergleich/${name}/`;
    const duel = duelProfile(slug);
    if (!duel) continue;
    const prep = (side) => ({ ...side, colorRange: colorRangeFromWords(side.colorWords) });
    const left = prep(duel.left);
    const right = prep(duel.right);
    // Eine Vergleichsgrafik lohnt nur, wenn es etwas zu vergleichen gibt.
    // /biervergleich/porter-oder-stout/ fuehrt weder Bitterkeit noch
    // Trinktemperatur in seiner Tabelle; dort haetten zwei der drei Balken
    // "ohne Angabe" getragen.
    const vollstaendig = ['alcohol', 'bitterness', 'temperature']
      .filter((feld) => left[feld] && right[feld]).length;
    if (vollstaendig < 3) continue;
    // Die Achsen standen fest auf 3,5 bis 6,5 % und 2 bis 14 °C. Fuer die
    // damals fuenf Vergleichsseiten passte das; Bockbier gegen Doppelbock
    // reicht aber bis 10 % vol, und dort waere der Balken aus dem Bild
    // gelaufen. Jetzt richtet sich die Achse nach den Werten des Paares.
    // Der Schritt wird aus einer Liste runder Werte gewaehlt, damit an der
    // Achse 7 und 8 stehen und nicht 7,2 und 8,8.
    const achse = (spannen, puffer, schritte) => {
      const werte = spannen.filter(Boolean);
      if (!werte.length) return { min: 0, max: 10, ticks: [0, 5, 10] };
      const unten = Math.min(...werte.map((s) => s[0])) - puffer;
      const oben = Math.max(...werte.map((s) => s[1])) + puffer;
      for (const schritt of schritte) {
        const lo = Math.floor(unten / schritt) * schritt;
        const hi = Math.ceil(oben / schritt) * schritt;
        const n = Math.round((hi - lo) / schritt);
        if (n >= 3 && n <= 6) {
          return {
            min: lo,
            max: hi,
            ticks: Array.from({ length: n + 1 }, (_, i) => Math.round((lo + i * schritt) * 10) / 10)
          };
        }
      }
      const lo = Math.floor(unten);
      const hi = Math.ceil(oben);
      return { min: lo, max: hi, ticks: [lo, Math.round((lo + hi) / 2), hi] };
    };
    const alkoholAchse = achse([left.alcohol, right.alcohol], 0.4, [0.5, 1, 2]);
    const tempAchse = achse([left.temperature, right.temperature], 1, [1, 2, 5]);

    const metrics = [
      {
        label: 'Alkoholgehalt in Prozent',
        ...alkoholAchse, suffix: ' %',
        values: [left, right].map((side) => ({ range: side.alcohol, label: side.alcohol ? `${pct(side.alcohol[0], side.alcohol[1])} vol` : 'ohne Angabe' }))
      },
      {
        label: 'Bitterkeit laut Steckbrief',
        min: 0, max: 5, ticks: [0, 1, 2, 3, 4, 5],
        values: [left, right].map((side) => ({ range: side.bitterness, label: bitterLabel(side.bitterness) }))
      },
      {
        label: 'Trinktemperatur in Grad',
        ...tempAchse, suffix: ' °',
        values: [left, right].map((side) => ({ range: side.temperature, label: side.temperature ? `${dec(side.temperature[0])} bis ${dec(side.temperature[1])} °C` : 'ohne Angabe' }))
      }
    ];
    out.push({
      slug,
      file: `biervergleich-${name}`,
      template: 'duell',
      props: {
        title: `${left.name} oder ${right.name}`,
        left, right, metrics,
        note: `${left.name}: ${left.classification}. ${right.name}: ${right.classification}.`,
        source: OWN
      },
      // Statt der Bildbeschreibung je Seite die drei Werte, die verglichen
      // werden. Das ist kuerzer als vorher und nennt zwei Groessen mehr:
      // Bitterkeit und Trinktemperatur standen im alten Alt-Text gar nicht.
      alt: `${left.name} und ${right.name} im Vergleich. ${[left, right].map((side) => `${side.name}: ${side.alcohol ? pct(side.alcohol[0], side.alcohol[1]).replace(' %', ' Prozent') : 'Alkohol ohne Angabe'}, Bitterkeit ${bitterLabel(side.bitterness)}, ${side.temperature ? `${dec(side.temperature[0])} bis ${dec(side.temperature[1])} Grad` : 'Temperatur ohne Angabe'}`).join('. ')}.`,
      caption: `${left.name} und ${right.name} auf denselben Skalen. Die Balken zeigen Spannen des Bierstils, nicht Werte einzelner Marken.`
    });
  }
  return out;
}

// ------------------------------------------------------------- Handgebautes
function manualFigures() {
  const brauereien = stat('brauereien-deutschland');
  const absatz = stat('bierabsatz-deutschland');
  const beschaeftigte = stat('beschaeftigte-brauindustrie-deutschland');

  return [
    {
      slug: '/bierwissen/ibu-beim-bier/',
      file: 'bierwissen-ibu-skala',
      template: 'skala',
      props: {
        eyebrow: 'Bierwissen', title: 'Die IBU-Skala im Überblick',
        subtitle: 'IBU misst die analytisch bestimmbaren Bitterstoffe aus dem Hopfen. Wie bitter ein Bier schmeckt, hängt zusätzlich von Malz, Alkohol und Restsüße ab.',
        axisLabel: 'INTERNATIONAL BITTERNESS UNITS',
        bands: [
          { value: 'unter 15', label: 'sehr mild', fill: '#fdf0c8', examples: 'viele milde Helle und Weizenbiere' },
          { value: '15 – 25', label: 'mild bis ausgewogen', fill: '#f8dc8a', examples: 'Helles, Kölsch, Export' },
          { value: '25 – 40', label: 'klar wahrnehmbare Bittere', fill: '#f3a712', examples: 'viele deutsche Pilsbiere' },
          { value: '40 – 60', label: 'deutlich bitter', fill: '#c77700', dark: true, examples: 'norddeutsches Pils, Altbier' },
          { value: 'über 60', label: 'sehr stark gehopft', fill: '#21493e', dark: true, examples: 'IPA und moderne Hopfenbiere' }
        ],
        source: 'Einordnung aus der Tabelle dieser Seite. Zwei Biere mit gleicher IBU-Zahl können unterschiedlich bitter schmecken.'
      },
      alt: 'Fünfstufige IBU-Skala von unter 15 für sehr milde Biere über 25 bis 40 für klar wahrnehmbare Bittere bis über 60 für sehr stark gehopfte Biere wie IPA, mit Beispielen je Stufe.',
      caption: 'Die IBU-Skala als grobe Orientierung. Ein kräftiger Malzkörper kann hohe Werte ausgleichen — gleiche IBU bedeutet deshalb nicht gleicher Geschmack.'
    },
    {
      slug: '/bierwissen/ebc-beim-bier/',
      file: 'bierwissen-ebc-farbskala',
      template: 'skala',
      props: {
        eyebrow: 'Bierwissen', title: 'Die EBC-Farbskala von strohgelb bis schwarz',
        subtitle: 'EBC beschreibt die Farbe von Bier und Würze über die Lichtabsorption. Niedrige Werte stehen für sehr helle, hohe für dunkelbraune bis schwarze Biere.',
        axisLabel: 'EUROPEAN BREWERY CONVENTION',
        swatchFromEbc: true,
        bands: [
          { value: '4 – 8', label: 'sehr hell bis strohgelb', ebc: 6, examples: 'Helles, leichtes Lager' },
          { value: '8 – 16', label: 'goldgelb', ebc: 12, examples: 'Pils, Export' },
          { value: '16 – 30', label: 'bernsteinfarben', ebc: 23, examples: 'Märzen, Kellerbier' },
          { value: '30 – 60', label: 'kupfer bis braun', ebc: 45, dark: true, examples: 'Altbier, Dunkelbier' },
          { value: 'über 60', label: 'dunkelbraun bis schwarz', ebc: 85, dark: true, examples: 'Schwarzbier, Porter, Stout' }
        ],
        source: 'Farbbereiche aus der Tabelle dieser Seite. Der sichtbare Eindruck hängt zusätzlich von Glas, Licht und Trübung ab.'
      },
      alt: 'EBC-Farbskala in fünf Feldern: 4 bis 8 strohgelb für Helles, 8 bis 16 goldgelb für Pils, 16 bis 30 bernsteinfarben für Märzen, 30 bis 60 kupfer bis braun für Altbier und über 60 dunkelbraun bis schwarz für Schwarzbier und Stout.',
      caption: 'Die EBC-Werte als Farbflächen. Farbe verrät weder Alkoholgehalt noch Süße: Ein dunkles Bier kann leicht und trocken sein.'
    },
    {
      slug: '/bierwissen/optimale-trinktemperatur-bier/',
      file: 'bierwissen-trinktemperatur',
      template: 'skala',
      props: {
        eyebrow: 'Bierwissen', title: 'Trinktemperatur nach Bierstil',
        subtitle: 'Leichte, erfrischende Biere schmecken kühler. Aromatische, dunkle und starke Biere dürfen wärmer sein, weil Kälte Geruch und Geschmack dämpft.',
        axisLabel: 'GUTE STARTTEMPERATUR IN GRAD CELSIUS',
        bands: [
          { value: '5 – 7 °C', label: 'Pils, auch alkoholfrei', fill: '#cfe6ef', examples: 'der kühlste Bereich' },
          { value: '6 – 8 °C', label: 'Helles, Kölsch, Export', fill: '#f8dc8a', examples: 'die Alltagsbiere' },
          { value: '7 – 9 °C', label: 'Weizenbier', fill: '#f0c650', examples: 'hell wie dunkel' },
          { value: '8 – 10 °C', label: 'Kellerbier, Dunkel, Schwarzbier', fill: '#f3a712', examples: 'malzbetonte Lager' },
          { value: '9 – 12 °C', label: 'Bock und kräftige Ales', fill: '#c77700', dark: true, examples: 'Maibock und Weizenbock' },
          { value: '11 – 14 °C', label: 'Doppelbock, Eisbock, Stout', fill: '#21493e', dark: true, examples: 'Imperial Stout' }
        ],
        source: 'Startwerte aus der Tabelle dieser Seite. Bier erwärmt sich im Glas, darf also etwas kühler eingeschenkt werden.'
      },
      alt: 'Temperaturskala für Bier in sechs Stufen: 5 bis 7 Grad für Pils, 6 bis 8 Grad für Helles, Kölsch und Export, 7 bis 9 Grad für Weizenbier, 8 bis 10 Grad für Kellerbier, Dunkel und Schwarzbier, 9 bis 12 Grad für Bock sowie 11 bis 14 Grad für Doppelbock, Eisbock und Imperial Stout.',
      caption: 'Startwerte, keine festen Regeln. Ein Bier, das im Glas wärmer wird, zeigt oft mehr Aroma; eiskaltes Bier wirkt milder und weniger bitter.'
    },
    {
      slug: '/bierwissen/stammwuerze-beim-bier/',
      file: 'bierwissen-stammwuerze',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Stammwürze in drei Zahlen',
        subtitle: 'Die Stammwürze beschreibt den Anteil gelöster Stoffe in der unvergorenen Würze, vor allem Zucker aus dem Malz. In Deutschland wird sie in Prozent beziehungsweise Grad Plato angegeben.',
        tiles: [
          { value: '12 °P', unit: 'WAS DAS HEISST', label: 'ungefähr 12 Gramm gelöste Stoffe je 100 Gramm Würze' },
          { value: '11 – 14 °P', unit: 'VIELE VOLLBIERE', label: 'der Bereich, in dem ein großer Teil des Marktes liegt' },
          { value: 'ab 16 %', unit: 'STARKBIER', label: 'Mindestgehalt für die Bezeichnung Starkbier oder Bockbier' }
        ],
        note: 'Die deutsche Bierverordnung unterscheidet außerdem Bier mit niedrigem Stammwürzegehalt und Schankbier. Ein hoher Gehalt schafft die Grundlage für mehr Alkohol, legt ihn aber nicht allein fest.',
        source: 'Angaben aus dem Text dieser Seite nach der deutschen Bierverordnung.'
      },
      alt: 'Drei Kennzahlen zur Stammwürze: 12 Grad Plato entsprechen ungefähr 12 Gramm gelösten Stoffen je 100 Gramm Würze, viele Vollbiere liegen bei 11 bis 14 Grad Plato, und ab 16 Prozent darf ein Bier Starkbier oder Bockbier heißen.',
      caption: 'Die Stammwürze entscheidet über die Bezeichnung, nicht der Alkoholgehalt. Für Starkbier sind mindestens 16 Prozent vorgesehen.'
    },
    {
      slug: '/bierwissen/obergaerig-oder-untergaerig/',
      file: 'bierwissen-gaerung',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Obergärig oder untergärig: der Unterschied',
        subtitle: 'Der wichtigste Unterschied liegt in der Hefe und ihrer Arbeitstemperatur. Historisch bezogen sich die Begriffe darauf, wo sich die Hefe nach der Gärung sammelte.',
        columns: [
          {
            title: 'Obergärig',
            rows: [
              ['ARBEITSTEMPERATUR', 'die Hefe arbeitet typischerweise bei höheren Temperaturen'],
              ['TYPISCHES AROMA', 'häufig Ester, die an Banane, Apfel, Birne oder Gewürze erinnern'],
              ['WIRKUNG', 'wirkt oft fruchtiger'],
              ['REIFUNG', 'Kölsch wird kühl gereift und kann dadurch sehr sauber wirken']
            ],
            examples: 'Weizenbier, Kölsch, Altbier, IPA und Pale Ale, Stout und Porter'
          },
          {
            title: 'Untergärig',
            rows: [
              ['ARBEITSTEMPERATUR', 'die Hefe arbeitet kühler'],
              ['TYPISCHES AROMA', 'klare, saubere Aromen'],
              ['WIRKUNG', 'schmeckt häufig besonders sauber und klar'],
              ['REIFUNG', 'Gärung und anschließende Lagerung dauern häufig länger']
            ],
            examples: 'Pils, Helles, Export, Schwarzbier, Märzen und Festbier'
          }
        ],
        note: 'Obergärig bedeutet nicht automatisch fruchtig und untergärig nicht automatisch mild. Malz, Hopfen, Wasser, Temperatur und Reifung beeinflussen das Ergebnis ebenfalls.',
        source: 'Einordnung aus dem Text dieser Seite. Konkrete Gärtemperaturen nennt die Seite bewusst nicht.'
      },
      alt: 'Gegenüberstellung der beiden Gärungsarten. Obergärig: Hefe bei höheren Temperaturen, fruchtige Ester, Beispiele Weizenbier und Kölsch. Untergärig: kühler arbeitende Hefe, klare, saubere Aromen, Beispiele Pils und Helles.',
      caption: 'Hefe, Arbeitstemperatur und Reifedauer trennen die beiden Familien. Farbe und Stärke gehören nicht dazu.'
    },
    {
      slug: '/bierwissen/wie-viele-brauereien-gibt-es/',
      file: 'bierwissen-brauereien-zeitreihe',
      template: 'zeitreihe',
      props: {
        eyebrow: 'Bestenlisten und Zahlen', title: 'Braustätten in Deutschland seit 2015',
        subtitle: brauereien.summary,
        series: brauereien.series,
        unit: 'BETRIEBENE BRAUSTÄTTEN',
        valueFormat: (value) => value.toLocaleString('de-DE'),
        highlight: [2019, 2025],
        source: `${brauereien.sourceName}. ${brauereien.sourceDate}. ${brauereien.chartNote}`
      },
      alt: 'Balkendiagramm der betriebenen Braustätten in Deutschland von 2015 bis 2025. Der Höchststand liegt 2019 bei 1.552, danach sinkt die Zahl auf 1.415 im Jahr 2025.',
      caption: 'Nach dem Höchststand 2019 ist die Zahl der Braustätten um 8,8 Prozent gesunken. Die Achse beginnt bei null, die Säulen sind damit direkt vergleichbar.'
    },
    {
      slug: '/bestenlisten/wie-viel-bier-wird-getrunken/',
      file: 'bestenlisten-bierabsatz-zeitreihe',
      template: 'zeitreihe',
      props: {
        eyebrow: 'Bestenlisten und Zahlen', title: 'Bierabsatz in Deutschland seit 2015',
        subtitle: absatz.summary,
        series: absatz.series,
        unit: 'MILLIONEN HEKTOLITER',
        // Die Reihe steht bereits in Millionen Hektolitern.
        valueFormat: (value) => value.toLocaleString('de-DE', { maximumFractionDigits: 1 }),
        highlight: [2015, 2025],
        source: `${absatz.sourceName}. ${absatz.sourceDate}. ${absatz.chartNote}`
      },
      alt: 'Balkendiagramm des Bierabsatzes in Deutschland von 2015 bis 2025 mit einem Rückgang auf 77,7 Millionen Hektoliter im Jahr 2025, dem niedrigsten Wert der Reihe.',
      caption: 'Der steuerlich erfasste Bierabsatz liegt 2025 um 19 Prozent unter dem Wert von 2015. Alkoholfreies Bier und Malztrunk sind in dieser Reihe nicht enthalten.'
    },
    {
      slug: '/bestenlisten/beliebteste-biersorten-deutschland/',
      file: 'bestenlisten-beliebteste-biersorten',
      template: 'balken',
      props: {
        eyebrow: 'Bestenlisten und Zahlen', title: 'Die drei größten Biersorten in Deutschland',
        subtitle: 'Pils ist weiterhin mit Abstand die beliebteste Biersorte. Helles folgt auf Platz 2, alkoholfreies Bier auf Platz 3.',
        unit: 'MARKTANTEIL, GROB',
        items: [
          { label: 'Pils', sublabel: 'weiterhin klar führend', value: 50, valueLabel: 'knapp 50 %' },
          { label: 'Helles', sublabel: 'wächst bundesweit', value: 12, valueLabel: 'etwa 12 %', fill: T.green },
          { label: 'Alkoholfreies Bier', sublabel: 'stark wachsend', value: 9.5, valueLabel: '9,5 %', fill: T.green }
        ],
        note: 'Nicht verwechseln: Alkoholfreie Biere und Biermischgetränke haben 2025 erstmals beim Umsatz im Handel die 10-Prozent-Marke überschritten. Der Marktanteil liegt bei 9,5 Prozent.',
        source: 'Quelle: Deutscher Brauer-Bund, Stand Februar 2026. Werte können je nach Absatz, Umsatz und Erhebungsmethode abweichen.'
      },
      alt: 'Balkendiagramm der drei größten Biersorten in Deutschland: Pils mit knapp 50 Prozent Marktanteil, Helles mit etwa 12 Prozent und alkoholfreies Bier mit 9,5 Prozent.',
      caption: 'Pils hat rund viermal so viel Marktanteil wie Helles. Die Balken beginnen bei null und sind deshalb direkt vergleichbar.'
    },
    {
      slug: '/oktoberfest/bierpreise/',
      file: 'oktoberfest-masspreise',
      template: 'punkte',
      props: {
        eyebrow: 'Oktoberfest', title: 'Maßpreise in den großen Festzelten 2026',
        subtitle: 'In den regulären Zelten lagen die Preise eng beieinander. Die Augustiner-Festhalle war am günstigsten, das Weinzelt ist ein eigener Fall.',
        min: 14.5, max: 18.5, ticks: [14.5, 15.5, 16.5, 17.5, 18.5], suffix: ' €',
        items: [
          { label: 'Augustiner-Festhalle', value: 14.9, valueLabel: '14,90 €', emphasis: true, fill: T.amber },
          { label: 'Fischer-Vroni', value: 15.75, valueLabel: '15,75 €' },
          { label: 'Hacker-Festzelt', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Hofbräu-Festzelt', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Käfer Wiesn-Schänke', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Marstall', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Ochsenbraterei', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Paulaner-Festzelt', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Schottenhamel', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Schützen-Festzelt', value: 15.8, valueLabel: '15,80 €' },
          { label: 'Armbrustschützenzelt', value: 15.9, valueLabel: '15,90 €' },
          { label: 'Bräurosl', value: 15.9, valueLabel: '15,90 €' },
          { label: 'Löwenbräu-Festzelt', value: 15.9, valueLabel: '15,90 €' },
          { label: 'Kufflers Weinzelt', value: 18.4, valueLabel: '18,40 €', emphasis: true, fill: T.inkSoft }
        ],
        note: 'Das Weinzelt schenkt in der Maß Weißbier aus und wird deshalb getrennt betrachtet. Die Preise für 2027 sind noch nicht veröffentlicht.',
        source: 'Offizielle Maßpreise des Oktoberfests 2026, Landeshauptstadt München. Stand dieser Seite: 11. November 2026.'
      },
      alt: 'Punktdiagramm der Maßpreise auf dem Oktoberfest 2026: elf große Festzelte liegen zwischen 15,75 und 15,90 Euro, die Augustiner-Festhalle bei 14,90 Euro und Kufflers Weinzelt mit Weißbier bei 18,40 Euro.',
      caption: 'Dreizehn der vierzehn großen Zelte lagen 2026 innerhalb von einem Euro. Die Achse ist bewusst beschnitten und beginnt bei 14,50 Euro.'
    },
    {
      slug: '/bierwissen/wie-wird-bier-gebraut/',
      file: 'bierwissen-brauprozess',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie Bier gebraut wird: fünf Schritte',
        subtitle: 'Vom Getreidekorn zum fertigen Bier führt ein Weg, der sich seit Jahrhunderten kaum verändert hat. Nur die Technik dahinter ist heute präziser.',
        steps: [
          { title: 'Mälzen', body: 'Gerste keimt kontrolliert und wird gedarrt. Die Darrtemperatur bestimmt die spätere Farbe.' },
          { title: 'Maischen', body: 'Das Schrot wird mit Wasser erhitzt. Enzyme bauen Stärke zu Zucker ab.' },
          { title: 'Läutern', body: 'Die klare Würze wird von den festen Resten getrennt. Zurück bleibt der Treber.' },
          { title: 'Würzekochen', body: 'Die Würze kocht mit Hopfen. Dabei entstehen die Bitterstoffe, die IBU misst.' },
          { title: 'Gären, reifen', body: 'Hefe wandelt Zucker in Alkohol und Kohlensäure um. Danach reift das Bier kühl nach.' }
        ],
        source: 'Ablauf nach gängiger Brauereipraxis. Das Reinheitsgebot erlaubt für untergäriges Bier Wasser, Malz, Hopfen und Hefe.'
      },
      alt: 'Ablaufgrafik des Bierbrauens in fünf nummerierten Schritten: Mälzen, Maischen, Läutern, Würzekochen sowie Gären und Reifen, jeweils mit kurzer Erklärung.',
      caption: 'Fünf Schritte vom Korn zum Bier. Die Darrtemperatur beim Mälzen entscheidet über die Farbe, das Würzekochen über die Bitterkeit.'
    },
    {
      slug: '/bierwissen/bier-richtig-einschenken/',
      file: 'bierwissen-einschenken',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Bier richtig einschenken',
        subtitle: 'Eine stabile Schaumkrone ist kein Zufall. Sie hängt an Glas, Winkel, Tempo und Temperatur.',
        steps: [
          { title: 'Glas spülen', body: 'Sauber und fettfrei. Fettreste lassen den Schaum sofort zusammenfallen.' },
          { title: 'Schräg ansetzen', body: 'Das Glas etwa 45 Grad neigen und das Bier an die Innenwand laufen lassen.' },
          { title: 'Aufrichten', body: 'Ab der Hälfte das Glas langsam gerade stellen, damit sich Schaum bildet.' },
          { title: 'Absetzen lassen', body: 'Kurz warten, dann nachschenken. So wird die Krone fest statt grobporig.' }
        ],
        source: 'Hinweise aus dem Text dieser Seite. Glasform und Kohlensäuregehalt beeinflussen das Ergebnis zusätzlich.'
      },
      alt: 'Ablaufgrafik zum Einschenken von Bier in vier Schritten: sauberes Glas spülen, Glas schräg ansetzen, beim Einschenken aufrichten und den Schaum absetzen lassen.',
      caption: 'Vier Schritte zu einer stabilen Schaumkrone. Ein fettfreies Glas ist dabei wichtiger als das Tempo.'
    },
    {
      slug: '/bierwissen/wie-viele-flaschen-bierkasten/',
      file: 'bierwissen-bierkasten',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie viele Flaschen in einem Kasten stecken',
        subtitle: 'Zwei Formate decken den Großteil des Marktes ab. Daneben gibt es mehrere weitere Kastengrößen, weshalb die Flaschenzahl allein wenig aussagt.',
        tiles: [
          { value: '20', unit: 'FLASCHEN À 0,5 L', label: 'der klassische deutsche Bierkasten, zusammen 10 Liter' },
          { value: '24', unit: 'FLASCHEN À 0,33 L', label: 'das zweite verbreitete Format' },
          { value: '11 – 30', unit: 'WEITERE FORMATE', label: 'Kästen mit 11, 12, 16, 18 oder 30 Flaschen kommen ebenfalls vor' }
        ],
        note: 'Die Flaschenzahl ist erst zusammen mit der Flaschengröße aussagekräftig. Wie viel ein voller Kasten wiegt, steht unter „Wie schwer ist ein Kasten Bier?“.',
        source: 'Kastenformate aus der Tabelle dieser Seite.'
      },
      alt: 'Drei Kastenformate: 20 Flaschen à 0,5 Liter als klassischer deutscher Bierkasten mit zusammen 10 Litern, 24 Flaschen à 0,33 Liter als zweites verbreitetes Format und weitere Kästen mit 11 bis 30 Flaschen.',
      caption: 'Zwei Formate decken den Großteil ab. Die Flaschenzahl allein sagt wenig — erst mit der Flaschengröße ergibt sie eine Menge.'
    },
    {
      slug: '/bierwissen/wie-viele-glaeser-aus-bierfass/',
      file: 'bierwissen-fass-glaeser',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie viele Gläser ein Bierfass ergibt',
        subtitle: 'Die rechnerische Zahl ist eine Obergrenze. Schaum, Anstich und Restmengen im Fass verringern sie in der Praxis.',
        tiles: [
          { value: '60', unit: 'GLÄSER À 0,5 L', label: 'rechnerisch aus einem 30-Liter-Fass' },
          { value: '100', unit: 'GLÄSER À 0,5 L', label: 'rechnerisch aus einem 50-Liter-Fass' },
          { value: '5 – 10 %', unit: 'VERLUST', label: 'realistischer Abzug für Schaum, Anstich und Restmenge' }
        ],
        note: 'Für die Planung einer Feier lohnt es sich, mit der unteren Zahl zu rechnen: Ein 50-Liter-Fass ergibt praktisch eher 90 als 100 Gläser.',
        source: 'Werte aus den Tabellen dieser Seite. Der Verlust hängt stark von Zapfanlage, Kühlung und Bedienung ab.'
      },
      alt: 'Drei Kennzahlen zum Bierfass: 60 Gläser zu 0,5 Litern aus einem 30-Liter-Fass, 100 Gläser aus einem 50-Liter-Fass und 5 bis 10 Prozent Verlust durch Schaum und Restmenge.',
      caption: 'Die rechnerische Zahl ist die Obergrenze. Wer eine Feier plant, sollte 5 bis 10 Prozent Verlust einkalkulieren.'
    },
    {
      slug: '/oktoberfest/sechs-oktoberfestbrauereien/',
      file: 'oktoberfest-brauereien',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Oktoberfest', title: 'Die sechs Münchner Oktoberfestbrauereien',
        subtitle: 'Nur Bier dieser sechs Brauereien darf auf dem Oktoberfest ausgeschenkt werden. Die Bezeichnung Oktoberfestbier ist geschützt.',
        tiles: [
          { value: '6', unit: 'BRAUEREIEN', label: 'Augustiner, Hacker-Pschorr, Hofbräu, Löwenbräu, Paulaner und Spaten' },
          { value: 'München', unit: 'STADTGEBIET', label: 'Voraussetzung: Das Bier muss im Münchner Stadtgebiet gebraut werden' },
          { value: 'ca. 6 %', unit: 'VOL ALKOHOL', label: 'Festbier ist stärker eingebraut als ein normales Helles' }
        ],
        note: 'Die Zulassung ist an den Brauort gebunden, nicht an die Eigentümerstruktur. Mehrere der sechs Brauereien gehören heute zu größeren Konzernen.',
        source: 'Landeshauptstadt München, Regelwerk zum Oktoberfest. Abruf November 2026.'
      },
      alt: 'Drei Kennzahlen zu den Oktoberfestbrauereien: sechs zugelassene Münchner Brauereien, Brauort im Münchner Stadtgebiet als Voraussetzung und rund 6 Prozent Alkohol im Festbier.',
      caption: 'Sechs Brauereien, ein Brauort: Nur im Münchner Stadtgebiet gebrautes Bier darf auf der Wiesn ausgeschenkt werden.'
    },
    {
      slug: '/bierwissen/wie-viele-kalorien-hat-bier/',
      file: 'bierwissen-kalorien',
      template: 'skala',
      props: {
        eyebrow: 'Bierwissen', title: 'Grobe Kalorienbereiche nach Bierart',
        subtitle: 'Alkohol und Restextrakt liefern die Energie. Ein klassisches Bier kommt auf etwa 40 bis 50 Kilokalorien je 100 Milliliter, ein halber Liter damit grob auf 200 bis 250.',
        axisLabel: 'KILOKALORIEN JE 100 MILLILITER',
        bands: [
          { value: '15 – 30', label: 'alkoholfreies Bier', fill: '#cfe6ef', examples: 'liegt meist unter dem alkoholhaltigen Pendant' },
          { value: '35 – 45', label: 'Pils oder Helles', fill: '#f8dc8a', weight: 1.2, examples: 'der verbreitetste Bereich' },
          { value: '40 – 50', label: 'Weizenbier', fill: '#f3a712', weight: 1.2, examples: 'vollmundiger und etwas höher' },
          { value: '50 und mehr', label: 'Bock- und Starkbier', fill: '#c77700', dark: true, examples: 'je nach Stammwürze deutlich darüber' }
        ],
        source: 'Bereiche aus der Tabelle dieser Seite. Verbindlich ist die Nährwertangabe des konkreten Produkts.'
      },
      alt: 'Skala der groben Kalorienbereiche je 100 Milliliter Bier: alkoholfreies Bier 15 bis 30 Kilokalorien, Pils oder Helles 35 bis 45, Weizenbier 40 bis 50 und Bock- oder Starkbier 50 und mehr.',
      caption: 'Die Farbe sagt nichts über Kalorien: Ein trockenes Schwarzbier kann weniger enthalten als ein helles, stärkeres Festbier.'
    },
    {
      slug: '/bierwissen/wie-viel-alkohol-hat-bier/',
      file: 'bierwissen-alkoholgehalt',
      template: 'skala',
      props: {
        eyebrow: 'Bierwissen', title: 'Alkoholgehalt nach Bierart',
        subtitle: 'Die meisten klassischen Vollbiere liegen ungefähr zwischen 4,5 und 5,5 Prozent. Leichte Sauerbiere und Radler liegen darunter, Bockbiere deutlich darüber.',
        axisLabel: 'ALKOHOL IN PROZENT VOL',
        bands: [
          { value: 'bis 0,5 %', label: 'alkoholfrei', fill: '#cfe6ef', examples: '0,0 % wird gesondert gekennzeichnet' },
          { value: '2 – 3 %', label: 'Radler', fill: '#fdf0c8', examples: 'und leichte Sauerbiere' },
          { value: '4,3 – 5,5 %', label: 'Pils, Helles, Kölsch, Alt', fill: '#f3a712', weight: 1.5, examples: 'Weizenbier 4,8 bis 5,6 %' },
          { value: '4,8 – 6 %', label: 'Export', fill: '#e09a10', examples: 'würzig und malzbetont' },
          { value: '5,6 – 6,3 %', label: 'Festbier und Märzen', fill: '#c77700', dark: true, examples: 'auch Oktoberfestbier' },
          { value: '6,3 – 7,5 %', label: 'Bockbier', fill: '#21493e', dark: true, examples: 'Doppelbock und Eisbock 7 bis über 10 %' }
        ],
        source: 'Bereiche aus der Tabelle dieser Seite. Der konkrete Wert auf dem Etikett ist verbindlich.'
      },
      alt: 'Skala des Alkoholgehalts von Bier nach der Tabelle der Seite: bis 0,5 Prozent alkoholfrei, 2 bis 3 Prozent Radler, 4,3 bis 5,5 Prozent Pils, Helles, Kölsch und Alt, 4,8 bis 6 Prozent Export, 5,6 bis 6,3 Prozent Festbier und Märzen sowie 6,3 bis 7,5 Prozent Bockbier.',
      caption: 'Der größte Teil des deutschen Biermarkts liegt zwischen 4,3 und 5,5 Prozent. Doppelbock und Eisbock reichen bis über 10 Prozent.'
    },
    {
      slug: '/bierwissen/wie-lange-ist-bier-haltbar/',
      file: 'bierwissen-haltbarkeit',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Was mit Bier nach dem Mindesthaltbarkeitsdatum passiert',
        subtitle: 'Das Mindesthaltbarkeitsdatum ist kein Verfallsdatum. Es beschreibt, wie lange die Brauerei die volle Qualität zusichert.',
        columns: [
          {
            title: 'Gut gelagert',
            rows: [
              ['TEMPERATUR', 'kühl und gleichmäßig, etwa 5 bis 10 °C'],
              ['LICHT', 'dunkel, am besten im Karton oder Keller'],
              ['POSITION', 'stehend, damit der Kronkorken trocken bleibt'],
              ['NACH DEM MHD', 'meist über Monate trinkbar, verliert aber langsam Frische und Hopfenaroma']
            ],
            examples: 'Starkbier und dunkle Biere reifen teils sogar gewollt nach'
          },
          {
            title: 'Schlecht gelagert',
            rows: [
              ['TEMPERATUR', 'warm oder stark schwankend, etwa auf dem Balkon'],
              ['LICHT', 'direkte Sonne, besonders in grünen und klaren Flaschen'],
              ['POSITION', 'liegend über lange Zeit'],
              ['NACH DEM MHD', 'pappige, kartonartige oder strohige Noten, flacher Schaum']
            ],
            examples: 'Helle, hopfenbetonte Biere wie Pils reagieren am empfindlichsten'
          }
        ],
        note: 'Trübungen, ungewöhnlicher Geruch oder ein zischend überschäumender Inhalt sind Gründe, ein Bier nicht mehr zu trinken.',
        source: 'Einordnung aus dem Text dieser Seite. Das Mindesthaltbarkeitsdatum ist lebensmittelrechtlich kein Verbrauchsdatum.'
      },
      alt: 'Gegenüberstellung guter und schlechter Bierlagerung: links kühl, dunkel und stehend mit monatelanger Trinkbarkeit nach dem Mindesthaltbarkeitsdatum, rechts warm, sonnig und liegend mit pappigen Fehlaromen.',
      caption: 'Lagerung entscheidet mehr über die Haltbarkeit als das aufgedruckte Datum. Wärme und Licht sind die beiden größten Risiken.'
    },
    {
      slug: '/bierwissen/welches-bierglas/',
      file: 'bierwissen-bierglaeser',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Welches Glas zu welchem Bier passt',
        subtitle: 'Die Glasform lenkt Schaum, Kohlensäure und Aroma. Für den Alltag reicht ein sauberer Willi-Becher, für die Verkostung lohnt die Stilform.',
        steps: [
          { title: 'Pilstulpe', body: 'Schlank mit Kelch. Hält die Schaumkrone lange und betont die Hopfenbittere. Für Pils.' },
          { title: 'Willi-Becher', body: 'Gerade und robust. Der Allrounder für Helles, Export, Lager und Dunkelbier.' },
          { title: 'Weizenglas', body: 'Hoch und geschwungen. Gibt dem voluminösen Schaum Platz. Für Weizenbier.' },
          { title: 'Stange', body: 'Schmal und klein. Das Bier bleibt frisch, weil es schnell getrunken wird. Für Kölsch und Alt.' },
          { title: 'Pokal', body: 'Bauchig mit Stiel. Bündelt Malz- und Reifearomen. Für Bock und Starkbier.' }
        ],
        source: 'Zuordnung aus der Tabelle dieser Seite. Entscheidend ist vor allem ein sauberes, fettfreies Glas.'
      },
      alt: 'Übersicht von fünf Bierglasformen mit Zuordnung: Pilstulpe für Pils, Willi-Becher für Helles und Lager, Weizenglas für Weizenbier, Stange für Kölsch und Altbier sowie Pokal für Bock und Starkbier.',
      caption: 'Fünf Formen decken fast alle deutschen Bierstile ab. Die Sauberkeit des Glases wirkt sich stärker aus als die Form.'
    },
    {
      slug: '/bierwissen/deutsches-reinheitsgebot/',
      file: 'bierwissen-reinheitsgebot',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Das Reinheitsgebot in Zahlen',
        subtitle: 'Der Text von 1516 nannte drei Zutaten. Hefe kam erst dazu, als man sie überhaupt nachweisen konnte.',
        tiles: [
          { value: '1516', unit: 'ERLASSEN', label: 'als bayerische Landesordnung in Ingolstadt' },
          { value: '4', unit: 'ZUTATEN HEUTE', label: 'Wasser, Malz, Hopfen und Hefe für untergäriges Bier' },
          { value: '3', unit: 'IM URTEXT', label: 'Wasser, Gerste und Hopfen — Hefe war noch unbekannt' }
        ],
        note: 'Heute gilt nicht der Text von 1516, sondern das Vorläufige Biergesetz. Für obergäriges Bier sind zusätzlich andere Malze und Zucker zulässig.',
        source: 'Deutscher Brauer-Bund und Vorläufiges Biergesetz. Abruf November 2026.'
      },
      alt: 'Drei Kennzahlen zum Reinheitsgebot: erlassen 1516 in Ingolstadt, heute vier zugelassene Zutaten mit Wasser, Malz, Hopfen und Hefe, im Urtext dagegen nur drei.',
      caption: 'Hefe fehlte im Urtext, weil man sie noch nicht kannte. Maßgeblich ist heute ohnehin das Vorläufige Biergesetz, nicht der Text von 1516.'
    },
    {
      slug: '/bierwissen/bier-richtig-lagern/',
      file: 'bierwissen-lagern',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Bier richtig lagern: die drei Stellschrauben',
        subtitle: 'Licht, Temperatur und Position bestimmen, wie lange ein Bier frisch bleibt. Alle drei lassen sich zu Hause ohne Aufwand kontrollieren.',
        tiles: [
          { value: 'dunkel', unit: 'LICHT MEIDEN', label: 'grünes und klares Glas schützt schlechter als braunes Glas oder die Dose' },
          { value: 'gleichmäßig', unit: 'TEMPERATUR', label: 'kühler Keller oder Kühlschrank; ständige Wechsel beschleunigen die Alterung' },
          { value: 'stehend', unit: 'POSITION', label: 'weniger Kontakt mit dem Verschluss, Sediment sammelt sich am Boden' }
        ],
        note: 'Pils, Helles, Weizen und hopfenaromatische IPAs sollten meist frisch getrunken werden. Starke, dunkle und bewusst reifefähige Biere können von Lagerung profitieren.',
        source: 'Hinweise aus dem Text dieser Seite. Die Seite nennt bewusst keine feste Grad-Zahl, sondern einen gleichmäßig kühlen Bereich.'
      },
      alt: 'Drei Regeln zur Bierlagerung: dunkel lagern, weil grünes und klares Glas schlechter schützt, die Temperatur gleichmäßig kühl halten und Flaschen stehend aufbewahren.',
      caption: 'Dunkel, gleichmäßig kühl, stehend. Eine feste Gradzahl nennt die Seite bewusst nicht — Schwankungen schaden mehr als ein paar Grad.'
    },
    {
      slug: '/bestenlisten/was-kostet-bier-in-deutschland/',
      file: 'bestenlisten-bierpreise',
      template: 'skala',
      props: {
        eyebrow: 'Bestenlisten und Zahlen', title: 'Was ein halber Liter Bier kostet',
        subtitle: 'Einen einheitlichen Bierpreis gibt es nicht. Marke, Gebinde, Region, Ausschankgröße, Pfand und Sonderangebote verändern ihn erheblich.',
        axisLabel: 'HÄUFIGE GRÖSSENORDNUNG JE 0,5 LITER',
        bands: [
          { value: '0,70 – 1,30 €', label: 'Supermarkt, Standardbier', fill: '#f8dc8a', examples: 'plus Pfand, außerhalb extremer Angebote' },
          { value: '1,50 – 4 €', label: 'Spezial- oder Craftbier', fill: '#f3a712', weight: 1.2, examples: 'je 0,33 oder 0,5 l, kleine Chargen' },
          { value: '4 – 6 €', label: 'Kneipe oder Restaurant', fill: '#c77700', dark: true, examples: 'Großstadt, Lage und Service entscheiden' },
          { value: 'darüber', label: 'touristische Spitzenlage', fill: '#21493e', dark: true, examples: 'Ausschankgröße genau vergleichen' }
        ],
        source: 'Größenordnungen aus der Tabelle dieser Seite. Auf dem Oktoberfest 2026 kostete die Maß 14,80 bis 15,90 Euro.'
      },
      alt: 'Skala der Bierpreise je halbem Liter in Deutschland: 0,70 bis 1,30 Euro im Supermarkt, 1,50 bis 4 Euro für Spezial- oder Craftbier, 4 bis 6 Euro in Kneipe oder Restaurant und darüber in touristischer Spitzenlage.',
      caption: 'Zwischen Supermarkt und Kneipe liegt oft das Vier- bis Sechsfache. Für den Vergleich hilft nur der Preis je Liter.'
    },
    {
      slug: '/bierwissen/abgelaufenes-bier-trinken/',
      file: 'bierwissen-abgelaufenes-bier',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Abgelaufenes Bier prüfen: vier Schritte',
        subtitle: 'Das Mindesthaltbarkeitsdatum ist kein Verfallsdatum. Diese vier Prüfungen klären in einer Minute, ob ein Bier noch taugt.',
        steps: [
          { title: 'Flasche ansehen', body: 'Rost am Kronkorken, aufgewölbter Verschluss oder starke Trübung sprechen dagegen.' },
          { title: 'Öffnen und hören', body: 'Ein normales Zischen ist gut. Gar kein Druck oder heftiges Überschäumen ist ein Warnzeichen.' },
          { title: 'Riechen', body: 'Pappig, kartonartig oder muffig heißt: gealtert. Essigsauer heißt: wegschütten.' },
          { title: 'Klein probieren', body: 'Schmeckt es flach, aber sauber, ist es unbedenklich — nur nicht mehr frisch.' }
        ],
        source: 'Hinweise aus dem Text dieser Seite. Im Zweifel gilt: wegschütten ist billiger als ein verdorbener Abend.'
      },
      alt: 'Ablaufgrafik zum Prüfen von abgelaufenem Bier in vier Schritten: Flasche ansehen, beim Öffnen auf das Zischen hören, am Bier riechen und eine kleine Menge probieren.',
      caption: 'Vier Prüfungen in einer Minute. Pappige Noten bedeuten gealtert, essigsaurer Geruch bedeutet weg damit.'
    },
    {
      slug: '/bierregionen/bier-in-bayern/',
      file: 'bierregionen-bayern',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierregionen', title: 'Bier in Bayern in Zahlen',
        subtitle: 'Bayern stellt mit Abstand die meisten Braustätten in Deutschland. Innerhalb Bayerns unterscheiden sich Oberbayern, Franken, Schwaben und die Oberpfalz deutlich.',
        tiles: [
          { value: '588', unit: 'BRAUSTÄTTEN 2025', label: 'mehr als in jedem anderen Bundesland' },
          { value: '41,6 %', unit: 'ALLER DEUTSCHEN', label: 'vor Baden-Württemberg mit 190 und Nordrhein-Westfalen mit 131' },
          { value: 'Franken', unit: 'BESONDERS DICHT', label: 'kleine Brauereien, Bierkeller und Brauereigasthöfe' }
        ],
        note: 'Die Zahl der Braustätten ist kein Maß für die Produktionsmenge: Viele bayerische Betriebe sind klein und regional. Oberbayern prägt mit München dagegen das Oktoberfest.',
        source: 'Statistisches Bundesamt für 2025, wie auf unserer Seite „Wie viele Brauereien gibt es?“ belegt.'
      },
      alt: 'Drei Kennzahlen zu Bier in Bayern: 588 Braustätten im Jahr 2025, das sind 41,6 Prozent aller deutschen vor Baden-Württemberg mit 190 und Nordrhein-Westfalen mit 131, und Franken als besonders dichte Brauereiregion.',
      caption: 'Gut vier von zehn deutschen Braustätten liegen in Bayern. Viele davon sind kleine Betriebe mit regionaler Reichweite.'
    },
    {
      slug: '/bierwissen/wie-viel-bier-pro-person/',
      file: 'bierwissen-biermenge-pro-person',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie viel Bier pro Person einplanen',
        subtitle: 'Einen festen Verbrauch pro Gast gibt es nicht. Plane nach Trinkgruppen statt nach allen eingeladenen Personen — Dauer, Wetter, Essen und weitere Getränke verändern den Bedarf stark.',
        tiles: [
          { value: '1 – 2', unit: 'LITER', label: 'je tatsächlich biertrinkender erwachsener Person, für eine mehrstündige Feier' },
          { value: '30', unit: 'LITER IM BEISPIEL', label: '20 Biertrinker mal 1,5 Liter, das sind drei Kästen à 20 Flaschen' },
          { value: '10 %', unit: 'RESERVE', label: 'fängt Schwankungen ab; große Übermengen sind unnötig' }
        ],
        note: 'Bei Fassbier lohnt vorsichtigeres Rechnen, weil die Rückgabe meist schwieriger ist als bei ungeöffneten Kästen. Alkoholfreie Getränke und Wasser gehören in jede Planung.',
        source: 'Werte aus dem Text dieser Seite. Keine Empfehlung zum Konsum.'
      },
      alt: 'Drei Planungsgrößen für den Bierbedarf: ein bis zwei Liter je tatsächlich biertrinkender erwachsener Person, 30 Liter im Beispiel aus 20 Biertrinkern mal 1,5 Litern, und etwa 10 Prozent Reserve.',
      caption: 'Entscheidend ist die Zahl der Biertrinker, nicht die der Gäste. Zehn Prozent Reserve fangen Schwankungen ab.'
    },
    {
      slug: '/bierwissen/bier-einfrieren/',
      file: 'bierwissen-einfrieren',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Bier im Gefrierfach: kurz kühlen oder vergessen',
        subtitle: 'Schnellkühlen funktioniert, unbeaufsichtigtes Einfrieren nicht. Eine sichere Universalzeit gibt es nicht, weil Ausgangstemperatur, Flaschengröße und Gerät sich unterscheiden.',
        columns: [
          {
            title: 'Kurz kühlen mit Timer',
            rows: [
              ['VORGEHEN', 'Timer stellen und früh kontrollieren, nicht auf das Gedächtnis verlassen'],
              ['ALTERNATIVE', 'ein Eiswasserbad mit Salz kühlt häufig schneller und kontrollierbarer'],
              ['WARUM', 'die Flasche kann dort nicht vergessen werden'],
              ['ERGEBNIS', 'das Bier wird kalt, ohne Schaden zu nehmen']
            ],
            examples: 'Eine sichere Universalzeit fürs Gefrierfach gibt es nicht'
          },
          {
            title: 'Vergessen im Gefrierfach',
            rows: [
              ['DRUCK', 'der Wasseranteil dehnt sich aus, die Kohlensäure steht zusätzlich unter Druck'],
              ['FOLGE', 'Glasflaschen können sprengen, Dosen sich verformen oder aufreißen'],
              ['GESCHMACK', 'nach dem Auftauen leiden Kohlensäure, Schaum und Aroma'],
              ['SICHERHEIT', 'eine aufgeblähte oder gerissene Flasche nicht öffnen']
            ],
            examples: 'Wiederholtes Einfrieren und Auftauen ist besonders ungünstig'
          }
        ],
        note: 'Bier gefriert nicht bei null Grad: Alkohol und gelöste Stoffe senken den Gefrierpunkt, sodass es erst darunter teilweise einfriert. Ein Haushaltsgefrierschrank ist deutlich kälter.',
        source: 'Einordnung aus dem Text dieser Seite. Die Seite nennt bewusst keine feste Zeitangabe.'
      },
      alt: 'Gegenüberstellung von kurzem Kühlen im Gefrierfach mit Timer und dem vergessenen Bier: links Kontrolle und das Eiswasserbad als Alternative, rechts Druck durch gefrierendes Wasser, geplatzte Flaschen und Aromaverlust.',
      caption: 'Ohne Timer wird aus Schnellkühlen eine geplatzte Flasche. Alkohol senkt den Gefrierpunkt, schützt aber nicht vor dem Gefrierfach.'
    },
    {
      slug: '/bierwissen/wie-viele-biersorten-gibt-es/',
      file: 'bierwissen-sorten-marken',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Warum es keine Zahl der Biersorten gibt',
        subtitle: 'Je nach Stilführer werden weltweit weit über hundert Bierstile und Unterstile unterschieden. Manche zählen Pils als einen Stil, andere trennen deutsches und böhmisches Pils.',
        tiles: [
          { value: 'keine', unit: 'EXAKTE ZAHL', label: 'Stildefinitionen unterscheiden sich, und neue Interpretationen entstehen laufend' },
          { value: '14', unit: 'FÜR DEN ANFANG', label: 'Sorten reichen für einen guten Überblick über den deutschen Markt' },
          { value: '> 7.500', unit: 'BIERMARKEN', label: 'aber bei Weitem nicht ebenso viele grundlegend verschiedene Stile' }
        ],
        note: 'Viele Marken führen Pils, Helles, Weizen und eine alkoholfreie Variante zugleich. Umgekehrt kann ein einzelner Stil unzählige Marken umfassen — Sorte und Marke zählen nicht dasselbe.',
        source: 'Einordnung aus dem Text dieser Seite. Markenzahl nach der Pressemitteilung des Deutschen Brauer-Bundes vom 22. April 2026.'
      },
      alt: 'Drei Kennzahlen zur Frage nach der Zahl der Biersorten: keine exakte Zahl, weil sich Stildefinitionen unterscheiden, 14 Sorten für einen guten Überblick über den deutschen Markt und mehr als 7.500 Biermarken, die aber nicht ebenso viele Stile sind.',
      caption: 'Wer eine feste Zahl nennt, hat sich auf einen Stilführer festgelegt. Für den deutschen Alltag reichen rund 14 Sorten als Einstieg.'
    },
    {
      slug: '/bestenlisten/',
      file: 'bestenlisten-beschaeftigte',
      template: 'zeitreihe',
      props: {
        eyebrow: 'Bestenlisten und Zahlen', title: 'Beschäftigte in der deutschen Brauindustrie',
        subtitle: beschaeftigte.summary,
        series: beschaeftigte.series,
        unit: 'BESCHÄFTIGTE',
        valueFormat: (value) => value.toLocaleString('de-DE'),
        highlight: [2019, 2025],
        source: `${beschaeftigte.sourceName}. ${beschaeftigte.sourceDate}. ${beschaeftigte.chartNote}`
      },
      alt: 'Balkendiagramm der Beschäftigten in der deutschen Brauindustrie von 2015 bis 2025 mit einem Höchstwert von 28.133 im Jahr 2019 und 27.380 Beschäftigten im Jahr 2025.',
      caption: 'Die Beschäftigung ist deutlich stabiler als der Bierabsatz: gegenüber 2024 sogar ein leichtes Plus von 0,3 Prozent.'
    },
    {
      slug: '/oktoberfest/',
      file: 'oktoberfest-ueberblick',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Oktoberfest', title: 'Das Oktoberfest 2027 in Zahlen',
        subtitle: 'Das nächste Oktoberfest findet vom 18. September bis 3. Oktober 2027 statt. Die wichtigsten festen Größen im Überblick.',
        tiles: [
          { value: '16', unit: 'TAGE', label: '18. September bis 3. Oktober 2027' },
          { value: '6', unit: 'BRAUEREIEN', label: 'nur Münchner Bier darf ausgeschenkt werden' },
          { value: '14', unit: 'GROSSE ZELTE', label: 'dazu rund zwei Dutzend kleinere Betriebe' }
        ],
        note: 'Die Maßpreise für 2027 sind noch nicht veröffentlicht. 2026 lagen sie in den großen Zelten überwiegend zwischen 14,80 und 15,90 Euro.',
        source: 'Landeshauptstadt München, offizielle Oktoberfest-Informationen. Abruf November 2026.'
      },
      alt: 'Drei Kennzahlen zum Oktoberfest 2027: 16 Festtage vom 18. September bis 3. Oktober, sechs zugelassene Münchner Brauereien und 14 große Festzelte.',
      caption: 'Sechzehn Tage, sechs Brauereien, vierzehn große Zelte. Die Maßpreise für 2027 stehen noch nicht fest.'
    },
    {
      slug: '/biersorten/',
      file: 'biersorten-familien',
      template: 'zweiwege',
      props: {
        eyebrow: 'Biersorten', title: 'Die deutsche Bierwelt in zwei Familien',
        subtitle: 'Fast jedes deutsche Bier lässt sich einer der beiden Gärungsarten zuordnen. Das ist der schnellste Einstieg in die Sortenvielfalt.',
        columns: [
          {
            title: 'Untergärig',
            rows: [
              ['ANTEIL AM MARKT', 'der weitaus größte Teil des deutschen Biermarktes'],
              ['CHARAKTER', 'sauber vergoren, Malz und Hopfen klar erkennbar'],
              ['TYPISCHER ALKOHOL', 'meist etwa 4,5 bis 5,5 % vol'],
              ['EINSTIEG', 'Helles, wenn es mild sein soll; Pils, wenn es herb sein darf']
            ],
            examples: 'Pils, Helles, Export, Lager, Märzen, Dunkel, Schwarzbier, Bock'
          },
          {
            title: 'Obergärig',
            rows: [
              ['ANTEIL AM MARKT', 'kleiner, aber regional sehr stark verankert'],
              ['CHARAKTER', 'fruchtige und würzige Aromen aus der Gärung'],
              ['TYPISCHER ALKOHOL', 'meist etwa 4,8 bis 5,6 % vol'],
              ['EINSTIEG', 'Weizenbier, wenn es fruchtig sein soll; Kölsch, wenn es schlank sein darf']
            ],
            examples: 'Weizenbier, Kölsch, Altbier, Gose, Berliner Weisse, Pale Ale, Stout'
          }
        ],
        note: 'Alkoholfreies Bier ist keine eigene Familie: Es gibt es in beiden Gärungsarten und in fast jedem Stil.',
        source: 'Einordnung nach den Stilprofilen dieser Seite.'
      },
      alt: 'Die deutsche Bierwelt in zwei Familien: links untergärige Biere wie Pils, Helles und Bock mit meist 4,5 bis 5,5 Prozent Alkohol, rechts obergärige Biere wie Weizenbier, Kölsch und Altbier mit meist 4,8 bis 5,6 Prozent.',
      caption: 'Zwei Gärungsarten ordnen fast die gesamte deutsche Biervielfalt. Alkoholfreies Bier gibt es in beiden Familien.'
    }
  ];
}


// ------------------------------------------------- Zweite Welle: der Rest
// Alles, was nach den Steckbriefen und Vergleichen noch ohne Abbildung war,
// ohne die sieben Rechtstexte.

// Wie viele der 14 grossen Zelte je Brauerei -- aus der Tabelle der Seite
// gezaehlt, damit die Grafik einer Aenderung dort folgt.
function tentsPerBrewery() {
  const file = pageFile('/oktoberfest/bier-in-welchem-festzelt/');
  if (!file) return [];
  const table = tables(readBody(file))[0];
  if (!table) return [];
  const counts = new Map();
  for (const row of table.slice(1)) {
    if (row.length < 2) continue;
    const brewery = row[1].trim();
    if (!brewery) continue;
    counts.set(brewery, (counts.get(brewery) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, value]) => ({ label, value }))
    .sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, 'de'));
}

// Die Stile der Startseiten-Grafik: Mitte und Spannweite aus den Steckbriefen.
function stylePoints() {
  const points = [];
  for (const name of STYLE_PAGES) {
    const profile = styleProfile(`/biersorten/${name}/`);
    if (!profile || !profile.bitterness) continue;
    const color = colorRangeFromWords(profile.colorWords);
    const x = (color[0] + color[1]) / 2;
    const y = (profile.bitterness[0] + profile.bitterness[1]) / 2;
    points.push({
      label: profile.name,
      x, y,
      xSpan: color[0] === color[1] ? null : color,
      ySpan: profile.bitterness[0] === profile.bitterness[1] ? null : profile.bitterness,
      fill: ebcColorOf(x)
    });
  }
  return points;
}

function waveTwoFigures() {
  const tents = tentsPerBrewery();
  const points = stylePoints();

  return [
    {
      slug: '/',
      file: 'start-stile-karte',
      template: 'stilkarte',
      props: {
        eyebrow: 'Überblick', title: 'Deutsche Bierstile nach Farbe und Bitterkeit',
        subtitle: 'Zwei Fragen beantworten die meisten: Wie dunkel ist es, und wie herb? Jeder Balken zeigt die ganze Spanne des Stils, nicht einen einzelnen Wert.',
        points,
        xTicks: [
          { value: 4, label: 'strohgelb' },
          { value: 14, label: 'goldgelb' },
          { value: 30, label: 'bernstein' },
          { value: 55, label: 'braun' },
          { value: 80, label: 'schwarz' }
        ],
        yTicks: [
          { value: 1, label: 'sehr mild' },
          { value: 2, label: 'mild' },
          { value: 3, label: 'moderat' },
          { value: 4, label: 'deutlich' },
          { value: 5, label: 'kräftig' }
        ],
        xLabel: 'FARBE', yLabel: 'BITTERKEIT',
        note: 'Alkoholfreies Bier fehlt bewusst: Es gibt den Stil in fast jeder Farbe und jeder Bitterkeit, eine einzelne Spanne wäre irreführend.',
        source: 'Farb- und Bitterkeitsangaben aus den Steckbriefen der elf Sortenseiten. Einzelne Marken können außerhalb ihrer Stilspanne liegen.'
      },
      alt: 'Die elf deutschen Bierstile mit Farbspanne und Bitterkeit, sortiert von hell nach dunkel. Helles und Weizenbier liegen hell und mild, Pils hell und deutlich bitter, Schwarzbier und Dunkelbier dunkel und moderat.',
      caption: 'Farbe und Bitterkeit hängen nicht zusammen: Pils ist hell und herb, Dunkelbier dunkel und mild. Die Balken zeigen, wie weit jeder Stil reicht.'
    },
    {
      slug: '/bierwissen/',
      file: 'bierwissen-hub-kennzahlen',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Die drei Zahlen auf einem Bier-Steckbrief',
        subtitle: 'Wer diese drei Kürzel kennt, versteht fast jede Produktbeschreibung. Sie messen drei verschiedene Dinge und sagen nichts übereinander aus.',
        tiles: [
          { value: 'IBU', unit: 'BITTERKEIT', label: 'Bitterstoffe aus dem Hopfen, etwa 5 bis über 60' },
          { value: 'EBC', unit: 'FARBE', label: 'Farbtiefe über die Lichtabsorption, 4 bis über 60' },
          { value: '°P', unit: 'STAMMWÜRZE', label: 'Extraktgehalt vor der Gärung, entscheidet über die Biergattung' }
        ],
        note: 'Ein hoher EBC-Wert bedeutet nicht viel Alkohol, und gleiche IBU bedeuten nicht gleichen Geschmack. Die drei Werte sind voneinander unabhängig.',
        source: 'Einordnung aus den Erklärseiten zu IBU, EBC und Stammwürze in diesem Bereich.'
      },
      alt: 'Drei Kennzahlen des Bier-Steckbriefs: IBU für die Bitterkeit aus dem Hopfen, EBC für die Farbtiefe und Grad Plato für die Stammwürze vor der Gärung.',
      caption: 'IBU, EBC und Grad Plato messen Bitterkeit, Farbe und Stammwürze — drei unabhängige Größen, die oft miteinander verwechselt werden.'
    },
    {
      slug: '/biervergleich/',
      file: 'biervergleich-hub-stil-marke',
      template: 'zweiwege',
      props: {
        eyebrow: 'Biervergleich', title: 'Was der Stil vorgibt und was die Marke entscheidet',
        subtitle: 'Jeder Vergleich auf dieser Seite arbeitet mit Spannen. Das ist kein Ausweichen: Ein Bierstil legt einen Rahmen fest, das konkrete Produkt füllt ihn aus.',
        columns: [
          {
            title: 'Der Stil gibt vor',
            rows: [
              ['GÄRUNG', 'obergärig oder untergärig, das ändert keine Brauerei im Nachhinein'],
              ['FARBBEREICH', 'ein Schwarzbier wird nicht strohgelb'],
              ['TYPISCHE SPANNE', 'Alkohol und Bitterkeit bewegen sich in einem bekannten Rahmen'],
              ['ERWARTUNG', 'wonach das Bier ungefähr schmecken sollte']
            ],
            examples: 'Darum stehen in unseren Tabellen Bereiche und keine festen Werte'
          },
          {
            title: 'Die Marke entscheidet',
            rows: [
              ['GENAUER ALKOHOL', 'nur das Etikett ist verbindlich'],
              ['REZEPTUR', 'Hopfensorte, Malzmischung und Vergärungsgrad'],
              ['FRISCHE', 'Alter und Lagerung verändern den Eindruck deutlich'],
              ['PREIS', 'sagt für sich genommen nichts über den Stil aus']
            ],
            examples: 'Zwei Pils derselben Stilspanne können spürbar verschieden schmecken'
          }
        ],
        note: 'Ein Vergleich zweier Stile beantwortet deshalb die Frage „welche Richtung passt mir?“ und nicht „welches Bier soll ich kaufen?“.',
        source: 'Redaktionelle Einordnung, wie sie allen Vergleichsseiten in diesem Bereich zugrunde liegt.'
      },
      alt: 'Gegenüberstellung: Der Bierstil gibt Gärung, Farbbereich, typische Spanne und Erwartung vor, die einzelne Marke entscheidet über genauen Alkoholgehalt, Rezeptur, Frische und Preis.',
      caption: 'Deshalb stehen in den Vergleichstabellen Spannen: Der Stil steckt den Rahmen ab, das einzelne Produkt füllt ihn aus.'
    },
    {
      slug: '/bier-rechner/',
      file: 'bier-rechner-hub',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierrechner', title: 'Welcher Rechner welche Frage beantwortet',
        subtitle: 'Alle vier laufen vollständig im Browser, ohne Konto und ohne gespeicherte Daten. Sie geben Bereiche aus, keine Scheingenauigkeit.',
        tiles: [
          { value: 'Menge', unit: 'FÜR EINE FEIER', label: 'Wie viele Liter, Flaschen und Kästen brauche ich?' },
          { value: 'Fass', unit: 'IN GLÄSER', label: 'Wie viele Gläser ergibt ein Fass nach Ausschankverlust?' },
          { value: 'Preis', unit: 'JE LITER', label: 'Welches Gebinde ist wirklich günstiger?' },
          { value: 'Kühlzeit', unit: 'SCHÄTZUNG', label: 'Wie lange braucht das Bier bis zur Trinktemperatur?' }
        ],
        note: 'Der Mengenrechner ist ausdrücklich eine Einkaufshilfe und keine empfohlene Trinkmenge. Wasser und alkoholfreie Getränke gehören in jede Planung.',
        source: 'Die Rechner rufen keine Händlerpreise ab und speichern nichts.'
      },
      alt: 'Vier Bierrechner im Überblick: Menge für eine Feier, Gläser aus einem Fass, Preis je Liter und geschätzte Kühlzeit, jeweils mit der Frage, die sie beantworten.',
      caption: 'Vier Rechner für vier Fragen. Alle arbeiten im Browser und geben bewusst Bereiche statt scheingenauer Einzelwerte aus.'
    },
    {
      slug: '/bierregionen/',
      file: 'bierregionen-nord-sued',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierregionen', title: 'Nord und West gegen Süd und Ost',
        subtitle: 'Pils führt bundesweit, doch die regionalen Stile verlaufen entlang einer erkennbaren Linie. Heute ist fast alles überall zu bekommen — die Vorlieben sind geblieben.',
        columns: [
          {
            title: 'Nord und West',
            rows: [
              ['LEITSTIL', 'hopfenherbes Pils, besonders sichtbar im Norden'],
              ['STADTSTILE', 'Kölsch in Köln, Altbier in Düsseldorf — zwei klar abgegrenzte obergärige Stile'],
              ['BESONDERES', 'Berliner Weisse als säuerlicher historischer Stadtstil'],
              ['EXPORT', 'Baden-Württemberg mit Export, Pils und Kristallweizen']
            ],
            examples: 'Pils, Kölsch, Altbier, Export, Berliner Weisse'
          },
          {
            title: 'Süd und Ost',
            rows: [
              ['LEITSTIL', 'malzbetonte Lagerbiere und Weizen'],
              ['BAYERN', 'Helles, Weizen, Dunkel, Bock und Festbier'],
              ['FRANKEN', 'Kellerbier, Rauchbier und Landbier aus dichter Dorfbrauereikultur'],
              ['MITTELDEUTSCHLAND', 'Schwarzbier in Sachsen und Thüringen, Gose aus Leipzig']
            ],
            examples: 'Helles, Weizen, Kellerbier, Rauchbier, Schwarzbier, Gose'
          }
        ],
        note: 'Die Grenze ist historisch gewachsen: Vor der modernen Logistik wurde Bier vor allem nahe der Brauerei getrunken, und lokale Gewohnheiten konnten sich festigen.',
        source: 'Einordnung aus der Regionentabelle dieser Seite.'
      },
      alt: 'Gegenüberstellung der deutschen Bierregionen: Nord und West mit hopfenherbem Pils, Kölsch, Altbier und Export, Süd und Ost mit malzbetontem Hellem, Weizen, Kellerbier, Rauchbier, Schwarzbier und Gose.',
      caption: 'Die Trennlinie ist historisch gewachsen. Erhältlich ist heute fast alles überall — die regionalen Vorlieben sind trotzdem geblieben.'
    },
    {
      slug: '/bierwissen/was-ist-bier/',
      file: 'bierwissen-vier-zutaten',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Die vier Grundzutaten und ihre Aufgabe',
        subtitle: 'Bier entsteht im Kern aus vier Zutaten. Jede übernimmt eine eigene Aufgabe, und schon kleine Änderungen führen zu deutlich verschiedenen Ergebnissen.',
        tiles: [
          { value: 'Wasser', unit: 'DER GRÖSSTE ANTEIL', label: 'bildet den mengenmäßig größten Teil des fertigen Biers' },
          { value: 'Malz', unit: 'ZUCKER UND FARBE', label: 'liefert vergärbare Zucker, Farbe und Geschmacksstoffe' },
          { value: 'Hopfen', unit: 'BITTERE UND AROMA', label: 'steuert Bitterkeit, Aroma und Haltbarkeit bei' },
          { value: 'Hefe', unit: 'DIE GÄRUNG', label: 'wandelt Zucker in Alkohol und Kohlensäure um, prägt das Aroma' }
        ],
        note: 'Helles Malz ergibt nicht automatisch ein mildes Bier, und viel Hopfen bedeutet nicht zwingend extreme Bitterkeit: Sorte und Zeitpunkt der Hopfengabe sind ebenso wichtig.',
        source: 'Zuordnung aus dem Text dieser Seite. Für obergäriges Bier sind nach dem Vorläufigen Biergesetz weitere Malze und Zucker zulässig.'
      },
      alt: 'Die vier Grundzutaten des Biers mit ihren Aufgaben: Wasser als größter Anteil, Malz für Zucker und Farbe, Hopfen für Bitterkeit und Aroma, Hefe für die Gärung.',
      caption: 'Vier Zutaten, vier Aufgaben. Welche Hopfensorte wann zugegeben wird, verändert das Ergebnis oft stärker als die reine Menge.'
    },
    {
      slug: '/bierwissen/wie-viele-biermarken-gibt-es/',
      file: 'bierwissen-biermarken',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Biermarken in Deutschland',
        subtitle: 'Die Zahl der Marken liegt deutlich über der Zahl der Brauereien, weil eine Brauerei mehrere Marken und unter jeder Marke mehrere Sorten führen kann.',
        tiles: [
          { value: '> 7.500', unit: 'BIERMARKEN', label: 'Angabe des Deutschen Brauer-Bundes für 2026' },
          { value: '≈ 1.400', unit: 'BRAUEREIEN', label: 'aus denen diese Marken stammen' },
          { value: '3', unit: 'BEGRIFFE', label: 'Marke, Produkt und Biersorte zählen nicht dasselbe' }
        ],
        note: 'Ein großer Teil der Marken ist nur regional oder direkt bei der Brauerei erhältlich. Das Supermarktregal zeigt davon nur einen kleinen Ausschnitt.',
        source: 'Deutscher Brauer-Bund, Pressemitteilung vom 22. April 2026. Je nach Quelle werden Marken, einzelne Produkte oder Sorten unterschiedlich gezählt.'
      },
      alt: 'Drei Kennzahlen zu Biermarken in Deutschland: mehr als 7.500 Marken aus rund 1.400 Brauereien, und drei Begriffe — Marke, Produkt und Biersorte — die nicht dasselbe zählen.',
      caption: 'Mehr als 7.500 Marken aus rund 1.400 Brauereien. Die meisten davon stehen in keinem Supermarktregal.'
    },
    {
      slug: '/bierwissen/wie-schwer-ist-bierkasten/',
      file: 'bierwissen-kastengewicht',
      template: 'balken',
      props: {
        eyebrow: 'Bierwissen', title: 'Woraus sich das Gewicht eines Bierkastens ergibt',
        subtitle: 'Ein voller Kasten wiegt häufig 16 bis 20 Kilogramm. Die Beispielrechnung unten zeigt, wie sich das auf Bier, Glas und Kasten verteilt.',
        unit: 'KILOGRAMM IM RECHENBEISPIEL',
        items: [
          { label: 'Bier', sublabel: '10 Liter, rund ein Kilo je Liter', value: 10, valueLabel: 'ca. 10 kg' },
          { label: 'Leere Glasflaschen', sublabel: '20 Stück, je nach Mehrwegsystem', value: 7, valueLabel: 'ca. 7 kg', fill: T.green },
          { label: 'Kunststoffkasten', sublabel: 'häufig ein bis zwei Kilogramm', value: 1.5, valueLabel: 'ca. 1,5 kg', fill: T.green }
        ],
        note: 'Zusammen ergibt das rund 18,5 Kilogramm. Das ist ein Rechenbeispiel und kein Standardwert: Flaschenform, Glasstärke und Kastenmaterial verschieben es spürbar.',
        source: 'Beispielrechnung aus dem Text dieser Seite.'
      },
      alt: 'Balkendiagramm zur Zusammensetzung eines Bierkastens im Rechenbeispiel: rund 10 Kilogramm Bier, rund 7 Kilogramm leere Glasflaschen und rund 1,5 Kilogramm Kunststoffkasten, zusammen etwa 18,5 Kilogramm.',
      caption: 'Gut die Hälfte des Gewichts ist Bier, der Rest ist Verpackung. Deshalb wiegt ein Kasten mit kleineren Flaschen nicht automatisch weniger.'
    },
    {
      slug: '/bierwissen/wie-viele-liter-bierkasten/',
      file: 'bierwissen-kastenliter',
      template: 'balken',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie viel Bier in den gängigen Kästen steckt',
        subtitle: 'Die Flaschenzahl allein sagt wenig. Erst Flaschenzahl mal Flascheninhalt ergibt die Menge, die sich vergleichen lässt.',
        unit: 'LITER JE KASTEN',
        items: [
          { label: '20 × 0,5 l', sublabel: 'der verbreitetste Kasten', value: 10, valueLabel: '10,0 l' },
          { label: '24 × 0,33 l', sublabel: 'häufig bei Spezialitäten', value: 7.92, valueLabel: '7,92 l', fill: T.green },
          { label: '20 × 0,33 l', sublabel: 'kleineres Gebinde', value: 6.6, valueLabel: '6,6 l', fill: T.green },
          { label: '11 × 0,5 l', sublabel: 'kleiner Kasten', value: 5.5, valueLabel: '5,5 l', fill: T.green }
        ],
        note: 'Zwei Kästen können ähnlich teuer aussehen und doch fast doppelt so viel enthalten. Für Preisvergleiche taugt deshalb nur der Preis je Liter.',
        source: 'Werte aus der Tabelle dieser Seite.'
      },
      alt: 'Balkendiagramm der Füllmengen gängiger Bierkästen: 20 mal 0,5 Liter ergeben 10 Liter, 24 mal 0,33 Liter ergeben 7,92 Liter, 20 mal 0,33 Liter ergeben 6,6 Liter und 11 mal 0,5 Liter ergeben 5,5 Liter.',
      caption: 'Der größte und der kleinste Kasten unterscheiden sich fast um das Doppelte. Die Flaschenzahl auf der Vorderseite verrät das nicht.'
    },
    {
      slug: '/bierwissen/bier-im-kuehlschrank-kuehlen/',
      file: 'bierwissen-kuehlzeiten',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Drei Wege, Bier kalt zu bekommen',
        subtitle: 'Die Zeitfenster sind Orientierungswerte einer Brauerei, kein kontrollierter Methodenvergleich. Gebindegröße und Beladung verschieben sie deutlich.',
        tiles: [
          { value: '6 – 8', unit: 'STUNDEN', label: 'Kühlschrank, ab Raumtemperatur bis zur vollständigen Kühlung' },
          { value: '30 – 60', unit: 'MINUTEN', label: 'Gefrierfach — nur mit Timer, das Bier kann gefrieren' },
          { value: '5 – 10', unit: 'MINUTEN', label: 'Eiswasser mit Salz, regelmäßig kontrollieren' }
        ],
        note: 'Für einen ganzen warmen Kasten lässt sich aus den Zeitfenstern für einzelne Gebinde keine feste Dauer ableiten. Plane Vorlauf ein und miss nach.',
        source: 'Coronado Brewing: Beer Cooling Times, geprüft am 29. September 2026. Die Brauerei nennt keine einheitliche Gebindegröße.'
      },
      alt: 'Drei Kühlmethoden für Bier mit ihren groben Zeitfenstern: Kühlschrank 6 bis 8 Stunden, Gefrierfach 30 bis 60 Minuten und Eiswasser mit Salz 5 bis 10 Minuten.',
      caption: 'Eiswasser mit Salz ist um ein Vielfaches schneller als der Kühlschrank. Beim Gefrierfach entscheidet der Timer, ob die Flasche heil bleibt.'
    },
    {
      slug: '/bierwissen/bier-kalorien-tabelle/',
      file: 'bierwissen-kalorien-produkte',
      template: 'balken',
      props: {
        eyebrow: 'Bierwissen', title: 'Kalorien je 0,5 Liter in sechs Produktbeispielen',
        subtitle: 'Diese Werte gelten für die unten verlinkten Produkte, nicht pauschal für die ganze Biersorte. Bei geänderter Rezeptur gilt die aktuelle Kennzeichnung.',
        unit: 'KILOKALORIEN JE 0,5 LITER',
        items: [
          { label: 'Alkoholfrei', sublabel: 'Paulaner Münchner Hell alkoholfrei', value: 120, valueLabel: '120 kcal', fill: T.green },
          { label: 'Radler', sublabel: 'Paulaner Natur Radler', value: 185, valueLabel: '185 kcal', fill: T.green },
          { label: 'Helles', sublabel: 'Paulaner Münchner Hell', value: 190, valueLabel: '190 kcal' },
          { label: 'Pils', sublabel: 'Bitburger Premium Pils', value: 200, valueLabel: '200 kcal' },
          { label: 'Weizen', sublabel: 'Paulaner Hefe-Weißbier Naturtrüb', value: 210, valueLabel: '210 kcal' },
          { label: 'Festbier', sublabel: 'Paulaner Oktoberfest Bier', value: 235, valueLabel: '235 kcal', fill: T.amberDark }
        ],
        note: 'Zwischen Pils und Weizen liegen hier 10 Kilokalorien je halbem Liter. Daraus lässt sich keine allgemeine Regel für jedes Weizen und jedes Pils ableiten.',
        source: 'Herstellerangaben je 100 ml, Stand 29. September 2026. Portionswerte daraus berechnet und auf ganze Kilokalorien gerundet.'
      },
      alt: 'Balkendiagramm der Kalorien je 0,5 Liter in sechs konkreten Produkten: alkoholfreies Helles 120, Radler 185, Helles 190, Pils 200, Weizen 210 und Festbier 235 Kilokalorien.',
      caption: 'Alkoholfrei heißt nicht kalorienfrei: 120 Kilokalorien je halbem Liter stehen 235 beim Festbier gegenüber.'
    },
    {
      slug: '/biervergleich/alkoholfrei-oder-null-komma-null/',
      file: 'biervergleich-alkoholfrei-null',
      template: 'zweiwege',
      props: {
        eyebrow: 'Direktvergleich', title: 'Alkoholfrei oder 0,0 Prozent',
        subtitle: 'Die beiden Angaben sind nicht dasselbe. Der Unterschied liegt nicht im Geschmack, sondern in dem, was die Kennzeichnung zusichert.',
        columns: [
          {
            title: 'Alkoholfrei',
            rows: [
              ['RESTALKOHOL', 'geringe Restmengen bis 0,5 Prozent sind zulässig'],
              ['IN DER PRAXIS', 'viele Produkte liegen deutlich darunter'],
              ['VERBINDLICH', 'nur die konkrete Angabe auf dem Produkt'],
              ['GEEIGNET', 'wenn minimale Restmengen in Ordnung sind']
            ],
            examples: 'Auch natürlich fermentierte Lebensmittel enthalten Alkoholspuren'
          },
          {
            title: '0,0 Prozent',
            rows: [
              ['RESTALKOHOL', 'kein messbarer Alkohol in der angegebenen Größenordnung'],
              ['IN DER PRAXIS', 'ausdrücklich so gekennzeichnet'],
              ['VERBINDLICH', 'die Kennzeichnung selbst ist die Zusage'],
              ['GEEIGNET', 'wenn Alkohol vollständig vermieden werden soll']
            ],
            examples: 'Die einfachere Wahl aus medizinischen, religiösen oder persönlichen Gründen'
          }
        ],
        note: 'In Schwangerschaft, bei Erkrankungen, Medikamenteneinnahme oder Suchterkrankungen sollte die eigene Situation mit medizinischem Fachpersonal geklärt werden.',
        source: 'Einordnung aus dem Text dieser Seite. Alkoholreduziertes Bier enthält mehr als alkoholfreies, aber weniger als das Ausgangsbier.'
      },
      alt: 'Gegenüberstellung von alkoholfreiem Bier und 0,0-Prozent-Bier: alkoholfrei darf bis zu 0,5 Prozent Restalkohol enthalten, 0,0 Prozent sagt keinen messbaren Alkohol zu.',
      caption: 'Der Unterschied liegt in der Zusicherung, nicht im Geschmack. Wer Alkohol vollständig vermeiden will, greift zur 0,0-Kennzeichnung.'
    },
    {
      slug: '/biervergleich/radler-oder-alsterwasser/',
      file: 'biervergleich-radler-alster',
      template: 'zweiwege',
      props: {
        eyebrow: 'Direktvergleich', title: 'Radler oder Alsterwasser',
        subtitle: 'Beide Namen bezeichnen meist dieselbe Grundidee: Bier mit Zitronenlimonade. Der wichtigste Unterschied ist die regionale Sprache.',
        columns: [
          {
            title: 'Radler',
            rows: [
              ['WO GELÄUFIG', 'Süd- und Westdeutschland'],
              ['BASISBIER', 'oft Helles oder ein anderes helles Lagerbier'],
              ['GESCHMACK', 'mehr Malzsüße durch das hellere Lager'],
              ['ALKOHOL', 'bei halb und halb etwa 2 bis 3 Prozent']
            ],
            examples: 'Ein Russ ist Weizenbier mit Limonade und damit etwas anderes'
          },
          {
            title: 'Alsterwasser',
            rows: [
              ['WO GELÄUFIG', 'Norddeutschland, kurz auch Alster'],
              ['BASISBIER', 'häufig Pils, aber nicht zwingend'],
              ['GESCHMACK', 'mehr Bitterkeit durch das Pils'],
              ['ALKOHOL', 'bei halb und halb etwa 2 bis 3 Prozent']
            ],
            examples: 'Der Name allein garantiert keine festgelegte Rezeptur'
          }
        ],
        note: 'Es gibt kein überall identisches Mischungsverhältnis. Fertig abgefüllte Produkte können süßer, saurer oder bierbetonter schmecken.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Gegenüberstellung von Radler und Alsterwasser: Radler ist im Süden und Westen geläufig und basiert oft auf Hellem, Alsterwasser im Norden und häufig auf Pils, beide mit etwa 2 bis 3 Prozent Alkohol.',
      caption: 'Der Unterschied ist vor allem sprachlich. Spürbar wird er über das Basisbier: Pils bringt Bitterkeit, Helles Malzsüße.'
    },
    {
      slug: '/oktoberfest/festzelte/',
      file: 'oktoberfest-zelte-zahlen',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Oktoberfest', title: 'Die Zeltlandschaft der Wiesn in Zahlen',
        subtitle: 'Die offizielle Wiesn besteht aus deutlich mehr als den bekannten großen Hallen. Dazu kommen die Angebote auf der Oidn Wiesn.',
        tiles: [
          { value: '14', unit: 'GROSSE FESTZELTE', label: 'von sehr groß bis mittelgroß, mit festem Brauereibezug' },
          { value: '21', unit: 'KLEINERE BETRIEBE', label: 'oft spezialisierte Küche, kürzere Wege, ruhigere Atmosphäre' },
          { value: '≈ 10.000', unit: 'PLÄTZE', label: 'im Hofbräu-Festzelt einschließlich Außenbereich, dem größten Zelt' }
        ],
        note: 'Kapazitäten und Zeltkonzepte können sich zwischen den Jahren verändern. Für Reservierungen gelten die aktuellen Angaben des jeweiligen Festwirts.',
        source: 'Zeltverzeichnis dieser Seite nach Angaben der Landeshauptstadt München. Abruf November 2026.'
      },
      alt: 'Drei Kennzahlen zur Wiesn-Zeltlandschaft: 14 große Festzelte, 21 kleinere Betriebe und rund 10.000 Plätze im Hofbräu-Festzelt einschließlich Außenbereich.',
      caption: 'Die kleineren Betriebe sind keine Nebenrolle: Sie bieten oft spezialisierte Küche und kürzere Wege als die großen Hallen.'
    },
    {
      slug: '/oktoberfest/bier-in-welchem-festzelt/',
      file: 'oktoberfest-zelte-je-brauerei',
      template: 'balken',
      props: {
        eyebrow: 'Oktoberfest', title: 'Wie sich die 14 großen Zelte auf die Brauereien verteilen',
        subtitle: 'Sechs Brauereien teilen sich die großen Festzelte. Die Zuordnungen sind über Jahre hinweg stabil.',
        unit: 'ANZAHL DER GROSSEN FESTZELTE',
        items: tents.map((row, index) => ({
          label: row.label,
          value: row.value,
          valueLabel: `${row.value} ${row.value === 1 ? 'Zelt' : 'Zelte'}`,
          fill: index === 0 ? T.amber : T.green
        })),
        note: 'Kufflers Weinzelt zählt hier bei Paulaner mit, schenkt in der Maß aber Weißbier aus und wird beim Preisvergleich getrennt betrachtet.',
        source: 'Gezählt aus der Zelttabelle dieser Seite. Quelle der Zuordnungen: offizielle Übersicht von Oktoberfest.de, geprüft am 29. September 2026.'
      },
      alt: 'Balkendiagramm der Verteilung der 14 großen Oktoberfestzelte auf die sechs Münchner Brauereien, angeführt von Paulaner mit vier Zelten, gefolgt von Spaten mit drei.',
      caption: 'Paulaner stellt das Bier in vier der vierzehn großen Zelte, Hofbräu nur in einem — dem größten von allen.'
    },
    {
      slug: '/oktoberfest/welches-bier-gibt-es/',
      file: 'oktoberfest-wiesnbiere',
      template: 'punkte',
      props: {
        eyebrow: 'Oktoberfest', title: 'Alkoholgehalt der sechs Wiesnbiere',
        subtitle: 'Festbier ist stärker eingebraut als ein normales Helles. Zwischen dem stärksten und dem mildesten Wiesnbier liegt knapp ein halbes Prozent.',
        min: 5.8, max: 6.4, ticks: [5.8, 6.0, 6.2, 6.4], suffix: ' %',
        items: [
          { label: 'Augustiner Wiesnbier', value: 6.3, valueLabel: '6,3 % vol', emphasis: true, fill: T.amber },
          { label: 'Hofbräu Oktoberfestbier', value: 6.2, valueLabel: '6,2 % vol' },
          { label: 'Löwenbräu Oktoberfestbier', value: 6.1, valueLabel: '6,1 % vol' },
          { label: 'Hacker-Pschorr Oktoberfestbier', value: 6.0, valueLabel: '6,0 % vol' },
          { label: 'Paulaner Oktoberfestbier', value: 6.0, valueLabel: '6,0 % vol' },
          { label: 'Spaten Oktoberfestbier', value: 5.9, valueLabel: 'etwa 5,9 % vol', emphasis: true, fill: T.inkSoft }
        ],
        note: 'Zum Vergleich: Ein normales Helles liegt nach unserem Steckbrief bei 4,7 bis 5,4 Prozent. Eine Maß Wiesnbier enthält also spürbar mehr Alkohol als eine Maß Helles.',
        source: 'Offizielle Übersicht der sechs Wiesn-Brauereien, geprüft am 29. September 2026. Für ein konkretes Produkt gilt die aktuelle Herstellerangabe.'
      },
      alt: 'Punktdiagramm des Alkoholgehalts der sechs Wiesnbiere: Augustiner mit 6,3 Prozent am stärksten, Hofbräu 6,2, Löwenbräu 6,1, Hacker-Pschorr und Paulaner je 6,0 und Spaten mit etwa 5,9 Prozent.',
      caption: 'Alle sechs liegen zwischen 5,9 und 6,3 Prozent — deutlich über einem normalen Hellen mit 4,7 bis 5,4 Prozent.'
    },
    {
      slug: '/oktoberfest/reservierung-oeffnungszeiten/',
      file: 'oktoberfest-oeffnungszeiten',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Oktoberfest', title: 'Wann die Festzelte geöffnet sind',
        subtitle: 'Die großen Zelte folgen einem festen Rhythmus. Letzter Bierausschank und Musikende liegen jeweils eine Stunde vor Schluss.',
        tiles: [
          { value: '10 – 23.30', unit: 'MONTAG BIS FREITAG', label: 'letzter Ausschank und Musikende gewöhnlich um 22.30 Uhr' },
          { value: '9 – 23.30', unit: 'SAMSTAG UND SONNTAG', label: 'auch an Feiertagen öffnen die großen Zelte früher' },
          { value: 'bis 1 Uhr', unit: 'ZWEI AUSNAHMEN', label: 'Käfer Wiesn-Schänke und Kufflers Weinzelt, letzter Ausschank 0.30 Uhr' }
        ],
        note: 'Am ersten Samstag öffnen die Zelte um 9 Uhr, Bier gibt es erst nach dem offiziellen Anstich um 12 Uhr. Eine Reservierung ist für den Zeltbesuch nicht grundsätzlich nötig.',
        source: 'Angaben der Landeshauptstadt München zum Oktoberfest. Abruf November 2026.'
      },
      alt: 'Öffnungszeiten der Oktoberfestzelte: montags bis freitags 10 bis 23.30 Uhr, samstags und sonntags ab 9 Uhr, und als Ausnahme Käfer Wiesn-Schänke sowie Kufflers Weinzelt bis 1 Uhr.',
      caption: 'Freie Plätze sind werktags am Vormittag am wahrscheinlichsten. Abends und am Wochenende können Zelte wegen Überfüllung schließen.'
    },
    {
      slug: '/oktoberfest/karte-anreise/',
      file: 'oktoberfest-anreise',
      template: 'zweiwege',
      props: {
        eyebrow: 'Oktoberfest', title: 'Die naheliegende Anreise und die ruhigere',
        subtitle: 'Die Theresienwiese liegt südwestlich der Münchner Innenstadt. Vier Stationen kommen infrage — die nächstgelegene ist nicht immer die beste.',
        columns: [
          {
            title: 'Direkt am Gelände',
            rows: [
              ['STATION', 'Theresienwiese, U4 und U5'],
              ['WEG', 'unmittelbar am Festgelände'],
              ['NACHTEIL', 'zu Spitzenzeiten sehr voll'],
              ['GEEIGNET', 'außerhalb der Stoßzeiten']
            ],
            examples: 'Die naheliegendste Verbindung, aber selten die entspannteste'
          },
          {
            title: 'Kurzer Fußweg, dafür ruhiger',
            rows: [
              ['U-BAHN', 'Goetheplatz oder Poccistraße, U3 und U6'],
              ['S-BAHN', 'Hackerbrücke, ausgeschilderter Fußweg, mehrere Linien'],
              ['VOM HAUPTBAHNHOF', 'zu Fuß etwa 15 bis 25 Minuten je nach Eingang'],
              ['VORTEIL', 'je nach Zelt kann der Weg sogar kürzer sein']
            ],
            examples: 'Besonders für Reisende aus dem Umland und vom Hauptbahnhof'
          }
        ],
        note: 'Mit dem Auto ist die direkte Anreise unpraktisch: Sperrungen, Zufahrtsbeschränkungen und kaum Parkplätze. Wer Alkohol trinkt, fährt ohnehin nicht selbst — das gilt auch für Fahrrad und E-Scooter.',
        source: 'Einordnung aus dem Text dieser Seite. Den verbindlichen Geländeplan veröffentlicht die Landeshauptstadt München.'
      },
      alt: 'Anreisevergleich zum Oktoberfest: direkt am Gelände die Station Theresienwiese mit U4 und U5, als ruhigere Alternative Goetheplatz oder Poccistraße mit U3 und U6, die S-Bahn-Station Hackerbrücke sowie 15 bis 25 Minuten Fußweg vom Hauptbahnhof.',
      caption: 'Die nächstgelegene Station ist zu Spitzenzeiten die vollste. Je nach Zelt ist der Weg von Goetheplatz oder Poccistraße sogar kürzer.'
    },
    {
      slug: '/oktoberfest/bands-musik/',
      file: 'oktoberfest-musik',
      template: 'zweiwege',
      props: {
        eyebrow: 'Oktoberfest', title: 'Wie sich die Musik über den Tag verändert',
        subtitle: 'Jedes Festzelt organisiert sein Programm selbst. Der Tagesverlauf folgt trotzdem in fast allen großen Zelten demselben Muster.',
        columns: [
          {
            title: 'Vormittag und früher Nachmittag',
            rows: [
              ['REPERTOIRE', 'traditionelle Blasmusik, Märsche, Walzer und bayerische Stücke'],
              ['LAUTSTÄRKE', 'gedämpfter, Gespräche am Tisch sind möglich'],
              ['PUBLIKUM', 'ruhiger, häufig Familien und Gäste ohne Reservierung'],
              ['OIDE WIESN', 'setzt den ganzen Tag stärker auf traditionelle Volksmusik']
            ],
            examples: 'Gute Zeit, wenn es um Essen und das Zelt selbst gehen soll'
          },
          {
            title: 'Nachmittag und Abend',
            rows: [
              ['REPERTOIRE', 'bekannte Wiesnhits, Schlager, Rockklassiker und internationale Partylieder'],
              ['LAUTSTÄRKE', 'deutlich lauter, ausgerichtet aufs Mitsingen'],
              ['PUBLIKUM', 'volle Zelte, Bänke werden zur Bühne'],
              ['ZELTSCHLUSS', 'Musikende gewöhnlich eine Stunde vor Schluss']
            ],
            examples: 'Große Partyzelte richten ihr Programm hierauf aus'
          }
        ],
        note: 'Bandpläne ändern sich kurzfristig. Verbindlich sind immer die offiziellen Programmseiten der einzelnen Festzelte.',
        source: 'Einordnung aus dem Text dieser Seite. Einen vollständigen zentralen Spielplan für alle Zelte und Tage gibt es nicht.'
      },
      alt: 'Gegenüberstellung des Musikprogramms auf dem Oktoberfest: vormittags traditionelle Blasmusik, Märsche und Walzer bei moderater Lautstärke, nachmittags und abends Wiesnhits, Schlager und Rockklassiker deutlich lauter.',
      caption: 'Wer das Zelt und das Essen erleben will, kommt vormittags. Wer feiern will, abends. Das Programm wechselt in fast jedem großen Zelt.'
    },
    {
      slug: '/bierregionen/bier-in-muenchen/',
      file: 'bierregionen-muenchen',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierregionen', title: 'München in drei Jahreszahlen',
        subtitle: 'Die Münchner Bierkultur ist älter als das Oktoberfest und hat mit dem Hellen einen Stil hervorgebracht, der heute weit über Bayern hinaus erfolgreich ist.',
        tiles: [
          { value: '1328', unit: 'ÄLTESTE DER SECHS', label: 'Brautradition bei Augustiner, der ältesten Oktoberfestbrauerei' },
          { value: '1894', unit: 'DAS HELLE KOMMT', label: 'Spaten bringt ein frühes Münchner Hell auf den Markt' },
          { value: '6', unit: 'WIESNBRAUEREIEN', label: 'nur ihr Bier darf als Oktoberfestbier ausgeschenkt werden' }
        ],
        note: 'Die Münchner Szene besteht nicht nur aus den sechs Großen: Kleinere und neuere Brauereien bringen Kellerbier, IPA und alkoholfreie Biere dazu.',
        source: 'Brauereitabelle dieser Seite. Für eine Stadtübersicht ist zwischen Stadtgebiet, Landkreis und Münchner Marken zu unterscheiden.'
      },
      alt: 'Drei Jahreszahlen zur Münchner Bierkultur: Augustiner als älteste der sechs Oktoberfestbrauereien mit Brautradition seit 1328, Spaten mit einem frühen Münchner Hell ab 1894 und sechs zugelassene Wiesnbrauereien.',
      caption: 'Das Helle ist jünger als die Brauereien, die es brauen. Erst Ende des 19. Jahrhunderts wurde der Stil populär.'
    },
    {
      slug: '/bier-rechner/bierpreis-pro-liter/',
      file: 'rechner-bierpreis',
      template: 'balken',
      props: {
        eyebrow: 'Bierrechner', title: 'Warum der Kastenpreis in die Irre führt',
        subtitle: 'Drei Angebote, die im Regal ähnlich aussehen. Erst der Preis je Liter zeigt, welches wirklich günstiger ist.',
        unit: 'PREIS JE LITER, OHNE PFAND',
        items: [
          { label: '20 × 0,5 l für 18 €', sublabel: '10 Liter Getränkemenge', value: 1.8, valueLabel: '1,80 €', fill: T.green },
          { label: '24 × 0,33 l für 16 €', sublabel: '7,92 Liter, also weniger Bier', value: 2.02, valueLabel: 'ca. 2,02 €' },
          { label: 'Sixpack 6 × 0,33 l für 5,49 €', sublabel: '1,98 Liter', value: 2.77, valueLabel: 'ca. 2,77 €', fill: T.amberDark }
        ],
        note: 'Der Kasten mit mehr Flaschen ist hier der teurere: 24 kleine Flaschen enthalten weniger Bier als 20 große. Das Sixpack kostet je Liter gut die Hälfte mehr als der große Kasten.',
        source: 'Rechenbeispiele aus der Tabelle dieser Seite. Pfand bleibt außen vor, weil es bei Rückgabe erstattet wird.'
      },
      alt: 'Balkendiagramm dreier Bierangebote nach Preis je Liter: 20 mal 0,5 Liter für 18 Euro ergeben 1,80 Euro je Liter, 24 mal 0,33 Liter für 16 Euro rund 2,02 Euro und ein Sixpack rund 2,77 Euro je Liter.',
      caption: 'Mehr Flaschen heißt nicht mehr Bier. Der Kasten mit 24 kleinen Flaschen ist je Liter teurer als der mit 20 großen.'
    },
    {
      slug: '/bier-rechner/fassbier/',
      file: 'rechner-fassbier',
      template: 'balken',
      props: {
        eyebrow: 'Bierrechner', title: 'Was der Ausschankverlust aus einem Fass macht',
        subtitle: 'Die rechnerische Glaszahl ist eine Obergrenze. Schaum, Anstich und Restmengen gehen davon ab — der Rechner weist beides getrennt aus.',
        unit: 'HALBE LITER AUS EINEM 50-LITER-FASS',
        items: [
          { label: 'ohne Verlust', sublabel: 'die rechnerische Obergrenze', value: 100, valueLabel: '100 Gläser' },
          { label: '5 Prozent Verlust', sublabel: 'gut eingestellte Anlage', value: 95, valueLabel: '95 Gläser', fill: T.green },
          { label: '10 Prozent Verlust', sublabel: 'realistisch im laufenden Betrieb', value: 90, valueLabel: '90 Gläser', fill: T.green }
        ],
        note: 'Die Glaszahl wird immer abgerundet, weil ein Rest kein volles Getränk ergibt. Für die Planung lohnt es sich, mit der unteren Zahl zu rechnen.',
        source: 'Rechenweg dieser Seite: nutzbare Liter = Fassgröße × (1 − Verlust ÷ 100), geteilt durch die Glasgröße.'
      },
      alt: 'Balkendiagramm der Glaszahl aus einem 50-Liter-Fass: 100 halbe Liter ohne Verlust, 95 bei 5 Prozent Ausschankverlust und 90 bei 10 Prozent.',
      caption: 'Zehn Prozent Verlust kosten zehn Gläser. Für die Planung einer Feier ist die untere Zahl die ehrlichere.'
    },
    {
      slug: '/bier-rechner/bier-kuehlzeit/',
      file: 'rechner-kuehlzeit',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierrechner', title: 'Was die geschätzte Kühlzeit verschiebt',
        subtitle: 'Hinter dem Rechner stehen konservativ gewählte Zeitbereiche, keine physikalische Simulation. Drei Größen verändern das Ergebnis am stärksten.',
        tiles: [
          { value: 'Differenz', unit: 'START ZU ZIEL', label: 'je weiter Start- und Wunschtemperatur auseinanderliegen, desto länger' },
          { value: 'Gebinde', unit: 'DOSE ODER GLAS', label: 'Dose kühlt schneller als Glas, 0,33 l schneller als 0,5 l' },
          { value: 'Menge', unit: 'EINZELN ODER KASTEN', label: 'mehrere Gebinde wärmen sich gegenseitig, dafür gibt es einen Aufschlag' }
        ],
        note: 'Der Rechner gibt „ungefähr 2 bis 4 Stunden“ aus statt „2 Stunden 17 Minuten“. Ohne Messung der tatsächlichen Wärmeübertragung wäre eine minutengenaue Zahl irreführend.',
        source: 'Rechenlogik dieser Seite. Das Gefrierfach bieten wir bewusst nicht als Standardmethode an.'
      },
      alt: 'Drei Einflussgrößen auf die geschätzte Kühlzeit: die Temperaturdifferenz zwischen Start und Ziel, das Gebinde aus Dose oder Glas und die Menge von einzelner Flasche bis ganzem Kasten.',
      caption: 'Deshalb gibt der Rechner Zeitbereiche aus. Eine minutengenaue Zahl wäre ohne Temperaturmessung erfunden.'
    },
    {
      slug: '/bier-rechner/biermenge-party/',
      file: 'rechner-biermenge',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierrechner', title: 'Drei Szenarien statt einer Zahl',
        subtitle: 'Der Rechner gibt nicht ein Ergebnis aus, sondern drei. Das macht sichtbar, dass es sich um eine Schätzung für den Einkauf handelt.',
        tiles: [
          { value: 'knapp', unit: 'WENIG RESERVE', label: 'wenn viele andere Getränke im Angebot sind' },
          { value: 'normal', unit: 'AUSGEWOGEN', label: 'die mittlere Annahme — kein Richtwert für den Konsum' },
          { value: 'großzügig', unit: 'MIT PUFFER', label: 'längere Veranstaltung oder unsichere Gästezahl' }
        ],
        note: 'Die Zahlen gelten der Einkaufsplanung für erwachsene Gäste und sind kein Konsumziel. Wasser und alkoholfreie Getränke gehören in jede Planung.',
        source: 'Rechenlogik dieser Seite. Das Ergebnis wird auf ganze Flaschen und anschließend auf ganze Kästen aufgerundet.'
      },
      alt: 'Drei Planungsszenarien des Biermengenrechners: knapp mit wenig Reserve, normal als ausgewogene Annahme und großzügig mit Puffer für längere Feiern.',
      caption: 'Das mittlere Szenario ist ein Einkaufsvorschlag, keine richtige Trinkmenge. Deshalb nennt der Rechner alle drei.'
    }
  ];
}

// -------------------------------------------------- Dritte Welle: Bierwissen
// Die sechzehn Seiten, die am 3. Dezember 2026 freigeschaltet wurden. Sie
// waren die einzigen Bierwissen-Seiten ohne Abbildung.
function waveThreeFigures() {
  return [
    {
      slug: '/bierwissen/aus-welchen-zutaten-besteht-bier/',
      file: 'bierwissen-zutaten',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Vier Zutaten, vier Aufgaben',
        subtitle: 'Wasser, Malz, Hopfen und Hefe. Jede Zutat erfüllt mehrere Aufgaben zugleich und prägt das fertige Bier stärker, als die kurze Liste vermuten lässt.',
        steps: [
          { title: 'Wasser', body: 'Macht den größten Teil des Bieres aus. Mineralgehalt und Härte beeinflussen Maische, Gärung und Geschmack.' },
          { title: 'Malz', body: 'Gekeimtes und gedarrtes Getreide. Helle Malze schmecken brotig, dunkle bringen Karamell, Kaffee oder Kakao.' },
          { title: 'Hopfen', body: 'Liefert Bitterkeit und Aroma, trägt zur mikrobiologischen Stabilität bei und stützt den Schaum.' },
          { title: 'Hefe', body: 'Macht aus Würze Bier. Neben Alkohol und Kohlensäure erzeugt sie die Aromastoffe des Gärcharakters.' }
        ],
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Die vier Grundzutaten des Bieres und ihre Aufgaben: Wasser prägt Maische, Gärung und Geschmack, Malz liefert Farbe und Getreidearomen, Hopfen Bitterkeit, Aroma und Stabilität, Hefe Alkohol, Kohlensäure und Gäraromen.',
      caption: 'Wasser, Malz, Hopfen und Hefe im Überblick. Welche weiteren Zutaten erlaubt sind, hängt von Bierart und Herstellungsort ab.'
    },
    {
      slug: '/bierwissen/bier-schnell-kuehlen/',
      file: 'bierwissen-schnell-kuehlen',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Wie lange das Kühlen dauert',
        subtitle: 'Am schnellsten kühlt Bier, wenn die Verpackung engen Kontakt mit einer kalten Flüssigkeit hat. Kalte Luft allein braucht ein Vielfaches der Zeit.',
        tiles: [
          { value: '5 – 10 Min.', unit: 'EISWASSER MIT SALZ', label: 'für eine 0,33-Liter-Flasche; eine 0,5-Liter-Flasche braucht etwas länger' },
          { value: 'Stunden', unit: 'KÜHLSCHRANK', label: 'langsam, dafür ohne jedes Risiko für die Verpackung' },
          { value: 'Minuten', unit: 'GEFRIERFACH', label: 'schnell, aber nur mit Timer — vergessenes Bier gefriert und sprengt die Verpackung' }
        ],
        note: 'Salz senkt den Schmelzpunkt des Eises, sodass das Wasser unter 0 °C kalt wird. Die größere Temperaturdifferenz zieht die Wärme schneller aus der Flasche.',
        source: 'Angaben aus dem Text dieser Seite.'
      },
      alt: 'Kühldauer im Vergleich: In Eiswasser mit Salz ist eine 0,33-Liter-Flasche nach 5 bis 10 Minuten trinkfertig, im Kühlschrank dauert es Stunden, im Gefrierfach wenige Minuten, dort aber nur mit Timer.',
      caption: 'Eiswasser mit Salz ist die schnellste sichere Methode. Das Gefrierfach geht ebenfalls schnell, verzeiht aber kein Vergessen.'
    },
    {
      slug: '/bierwissen/bier-warm-und-wieder-kalt/',
      file: 'bierwissen-warm-wieder-kalt',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Kurz warm oder lange heiß?',
        subtitle: 'Erneutes Kühlen macht ein ungeöffnetes Bier nicht schlecht. Entscheidend ist, wie lange und wie warm es stand.',
        columns: [
          {
            title: 'Unproblematisch',
            rows: [
              ['DAUER', 'einige Stunden bei normaler Raumtemperatur'],
              ['ORT', 'Wohnung, schattiger Kofferraum, kurzer Transport'],
              ['FOLGE', 'wieder kühlen und trinken'],
              ['GESCHMACK', 'in der Regel unverändert']
            ]
          },
          {
            title: 'Heikel',
            rows: [
              ['DAUER', 'tagelang in direkter Sonne oder im heißen Auto'],
              ['ORT', 'geschlossenes Auto im Sommer, Fensterbank, Heizungsnähe'],
              ['FOLGE', 'Alterungsreaktionen laufen beschleunigt ab'],
              ['GESCHMACK', 'pappig, leicht süßlich; Hopfenaromen verschwinden zuerst']
            ]
          }
        ],
        note: 'Warmes Bier wird nicht gesundheitsschädlich. Geprüft werden sollten Verpackung, Mindesthaltbarkeitsdatum, Geruch und ungewöhnliche Trübung.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Zwei Fälle im Vergleich: Einige Stunden bei Raumtemperatur sind unproblematisch, das Bier kann wieder gekühlt und getrunken werden. Tagelange Hitze im Auto oder in der Sonne beschleunigt Alterungsreaktionen, das Bier schmeckt dann pappig und verliert zuerst die Hopfenaromen.',
      caption: 'Nicht die Temperaturschwankung allein zählt, sondern Dauer und Höhe der Wärme.'
    },
    {
      slug: '/bierwissen/bieretikett-lesen/',
      file: 'bierwissen-etikett',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Was auf dem Etikett stehen muss',
        subtitle: 'Ein Bieretikett verrät mehr als Marke und Sorte. Manche Angaben sind vorgeschrieben, andere gibt die Brauerei freiwillig dazu.',
        columns: [
          {
            title: 'Vorgeschrieben',
            rows: [
              ['ALKOHOL', 'in Volumenprozent, bei Getränken über 1,2 % vol'],
              ['FÜLLMENGE', 'Inhalt der Flasche oder Dose'],
              ['ZUTATEN', 'in absteigender Reihenfolge, Allergene hervorgehoben'],
              ['MHD UND LOS', 'Mindesthaltbarkeit und Zuordnung zur Charge']
            ]
          },
          {
            title: 'Oft freiwillig',
            rows: [
              ['NÄHRWERTE', 'Energie, Kohlenhydrate, Zucker und weitere Werte'],
              ['STAMMWÜRZE', 'auf deutschen Standardbieren nicht immer zu finden'],
              ['IBU', 'die analytische Bittere, häufiger bei Craftbrauereien'],
              ['BRAUART', 'Hinweise wie naturtrüb, unfiltriert oder kaltgehopft']
            ]
          }
        ],
        note: 'Getreide wie Gerste oder Weizen enthält Gluten und wird in der Zutatenliste hervorgehoben. Der Stilname allein ist dafür keine verlässliche Auskunft.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Pflichtangaben auf dem Bieretikett sind Alkoholgehalt in Volumenprozent bei über 1,2 Prozent, Füllmenge, Zutaten mit hervorgehobenen Allergenen sowie Mindesthaltbarkeitsdatum und Loskennzeichnung. Freiwillig sind meist Nährwerte, Stammwürze, IBU und Hinweise zur Brauart.',
      caption: 'Pflicht und Kür auf dem Etikett. Nährwerte sind bei Bier über 1,2 Prozent nicht im gleichen Umfang verpflichtend wie bei Lebensmitteln.'
    },
    {
      slug: '/bierwissen/bierflaschen-groessen/',
      file: 'bierwissen-flaschengroessen',
      template: 'balken',
      props: {
        eyebrow: 'Bierwissen', title: 'Bierflaschen-Größen in Deutschland',
        subtitle: 'Zwei Größen decken den größten Teil des Marktes ab. Daneben gibt es kleine Portionsflaschen und große Spezialformate.',
        unit: 'INHALT IN LITERN',
        items: [
          { label: '0,5 Liter', sublabel: 'Helles, Weizen, Export, viele Mehrwegbiere', value: 0.5, valueLabel: '0,5 l' },
          { label: '0,33 Liter', sublabel: 'Pils, Craftbier, Longneck und Steinie', value: 0.33, valueLabel: '0,33 l' },
          { label: '0,25 Liter', sublabel: 'kleine Portionen, einzelne regionale Produkte', value: 0.25, valueLabel: '0,25 l', fill: T.green },
          { label: '0,75 Liter', sublabel: 'Spezialbiere und Flaschenreifung', value: 0.75, valueLabel: '0,75 l', fill: T.green }
        ],
        note: 'Longneck, NRW-Flasche, Euroflasche und Steinie beschreiben Formen, nicht Inhalte. Mehrere Formen können dieselbe Füllmenge haben.',
        source: 'Zusammenstellung aus der Tabelle dieser Seite.'
      },
      alt: 'Die verbreiteten Bierflaschengrößen in Deutschland: 0,5 Liter für Helles, Weizen und Export, 0,33 Liter für Pils und Craftbier, dazu 0,25 Liter für kleine Portionen und 0,75 Liter für Spezialbiere.',
      caption: 'Vier gängige Füllmengen. Für den Mengen- und Preisvergleich zählt die Volumenangabe, nicht die Flaschenform.'
    },
    {
      slug: '/bierwissen/bierkasten-groessen/',
      file: 'bierwissen-kastengroessen',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Die verbreiteten Kastengrößen',
        subtitle: 'Bierkästen sind nicht einheitlich genormt. Zwei Gebinde decken den Alltag ab, daneben gibt es halbe, kompakte und gemischte Kästen.',
        tiles: [
          { value: '20 × 0,5 l', unit: 'KLASSISCHER VOLLKASTEN', label: 'ergibt rund 10 Liter Bier' },
          { value: '24 × 0,33 l', unit: 'DER ZWEITE STANDARD', label: 'ergibt rund 8 Liter Bier' },
          { value: '11er-Kasten', unit: 'KOMPAKT', label: 'leichter zu tragen, enthält aber nur rund die Hälfte' }
        ],
        note: 'Die Außenmaße hängen vom Flaschenpool ab. Für Regale, Kühlschränke oder Transportboxen sollte immer der konkrete Kasten gemessen werden.',
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Die verbreiteten Bierkästen: 20 Flaschen à 0,5 Liter ergeben rund 10 Liter, 24 Flaschen à 0,33 Liter rund 8 Liter. Ein kompakter 11er-Kasten ist leichter zu tragen, enthält aber nur rund die Hälfte.',
      caption: 'Für den Preisvergleich zählt die Gesamtmenge in Litern, nicht die Zahl der Flaschen.'
    },
    {
      slug: '/bierwissen/dosenbier-haltbarkeit/',
      file: 'bierwissen-dosenhaltbarkeit',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Dose prüfen: trinken oder entsorgen?',
        subtitle: 'Die Dose schützt den Inhalt vollständig vor Licht und sehr gut vor Sauerstoff. Entscheidend ist ihr Zustand, nicht allein das aufgedruckte Datum.',
        columns: [
          {
            title: 'Unbedenklich',
            rows: [
              ['DOSE', 'dicht, Naht und Deckel unbeschädigt'],
              ['DELLE', 'kleine äußere Delle ohne Beschädigung der Naht'],
              ['MHD', 'überschritten, Dose aber unversehrt'],
              ['PRÜFUNG', 'Augen, Nase und ein kleiner Probeschluck']
            ]
          },
          {
            title: 'Nicht mehr trinken',
            rows: [
              ['DOSE', 'undicht oder stark aufgebläht'],
              ['NAHT', 'korrodiert oder tief beschädigt'],
              ['WÖLBUNG', 'deutet auf Gasbildung hin — ungeöffnet entsorgen'],
              ['GERUCH', 'ungewöhnlich oder auffällig beim Öffnen']
            ]
          }
        ],
        note: 'Das Mindesthaltbarkeitsdatum ist kein Verbrauchsdatum. Die ursprüngliche Frische ist danach allerdings nicht mehr garantiert.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Dosenbier prüfen: Eine dichte Dose mit unbeschädigter Naht ist auch nach dem Mindesthaltbarkeitsdatum unbedenklich, eine kleine Delle ebenfalls. Undichte, stark aufgeblähte oder an der Naht korrodierte Dosen gehören ungeöffnet entsorgt.',
      caption: 'Der Zustand der Dose sagt mehr als das aufgedruckte Datum.'
    },
    {
      slug: '/bierwissen/gefriertemperatur-bier/',
      file: 'bierwissen-gefrierpunkt',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Wann Bier gefriert',
        subtitle: 'Bier gefriert nicht bei 0 °C. Alkohol und gelöste Stoffe senken den Gefrierpunkt, und zwar je nach Stärke unterschiedlich weit.',
        tiles: [
          { value: '−2 bis −3 °C', unit: 'VIELE VOLLBIERE', label: 'grober Bereich, in dem sich die ersten Eiskristalle bilden' },
          { value: 'früher', unit: 'ALKOHOLFREIES BIER', label: 'ihm fehlt der gefrierpunktsenkende Alkohol weitgehend' },
          { value: 'später', unit: 'STARKBIER', label: 'verträgt etwas niedrigere Temperaturen' }
        ],
        note: 'Haushaltsgefriergeräte arbeiten deutlich unter diesen Werten. Bleibt eine Flasche lange genug darin, dehnt sich der Inhalt aus und kann Glas oder Dose beschädigen.',
        source: 'Näherungswerte aus dem Text dieser Seite, keine Garantie für ein konkretes Produkt.'
      },
      alt: 'Gefrierpunkte von Bier: Viele Vollbiere beginnen grob bei minus 2 bis minus 3 Grad zu gefrieren. Alkoholfreies Bier gefriert früher, weil ihm der Alkohol fehlt, Starkbier verträgt etwas niedrigere Temperaturen.',
      caption: 'Der Gefrierpunkt hängt am Alkoholgehalt. Das Gefrierfach liegt bei jedem Bier deutlich darunter.'
    },
    {
      slug: '/bierwissen/geoeffnetes-bier-haltbar/',
      file: 'bierwissen-geoeffnet',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Angebrochenes Bier: aufheben oder weg?',
        subtitle: 'Geöffnetes Bier ist vor allem ein Qualitätsproblem. Kohlensäure entweicht, Sauerstoff verändert das Aroma, und Fremdgerüche werden aufgenommen.',
        columns: [
          {
            title: 'Noch verwendbar',
            rows: [
              ['ZUSTAND', 'gut verschlossen und durchgehend kalt gestellt'],
              ['ZEIT', 'meist bis zum nächsten Tag'],
              ['GESCHMACK', 'trinkbar, aber deutlich weniger frisch'],
              ['SONST', 'schales, unauffälliges Bier passt je nach Rezept zum Kochen']
            ]
          },
          {
            title: 'Besser entsorgen',
            rows: [
              ['GERUCH', 'ungewöhnlich oder auffällig'],
              ['TRINKEN', 'direkt aus der Flasche getrunken und danach warm gelagert'],
              ['SICHTBAR', 'Verunreinigung im Gebinde'],
              ['PERSONEN', 'für empfindliche Personen gar nicht erst aufbewahren']
            ]
          }
        ],
        note: 'Ein verdorben wirkendes Bier wird auch durch Kochen oder Backen nicht wieder geeignet.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Angebrochenes Bier ist gut verschlossen und kalt meist bis zum nächsten Tag verwendbar, schmeckt dann aber weniger frisch. Entsorgt werden sollte es bei ungewöhnlichem Geruch, sichtbarer Verunreinigung oder wenn direkt aus der Flasche getrunken und danach warm gelagert wurde.',
      caption: 'Ein dichter Verschluss und Kälte entscheiden, nicht die verstrichene Zeit allein.'
    },
    {
      slug: '/bierwissen/kohlenhydrate-bier/',
      file: 'bierwissen-kohlenhydrate',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Vom Etikett zur Flasche rechnen',
        subtitle: 'Nährwerte stehen je 100 Milliliter. Für das ganze Gebinde wird der Wert mit dem passenden Faktor multipliziert.',
        tiles: [
          { value: '× 3,3', unit: '0,33-LITER-FLASCHE', label: 'Wert je 100 Milliliter mal 3,3' },
          { value: '× 5', unit: '0,5-LITER-FLASCHE', label: 'Beispiel: 3 Gramm je 100 Milliliter ergeben 15 Gramm' },
          { value: '× 10', unit: 'EINE MASS', label: 'Wert je 100 Milliliter mal 10' }
        ],
        note: 'Die Angabe „Kohlenhydrate“ umfasst mehr als Zucker. Zwei Produkte können denselben Zuckergehalt, aber unterschiedliche Gesamtkohlenhydrate haben.',
        source: 'Rechenweg aus dem Text dieser Seite.'
      },
      alt: 'Umrechnung der Nährwerte vom Etikett: Der Wert je 100 Milliliter wird für eine 0,33-Liter-Flasche mit 3,3 multipliziert, für eine 0,5-Liter-Flasche mit 5 und für eine Maß mit 10. Beispiel: 3 Gramm je 100 Milliliter ergeben 15 Gramm in 0,5 Litern.',
      caption: 'Für verlässliche Werte zählt die Nährwerttabelle des konkreten Produkts, nicht der Bierstil.'
    },
    {
      slug: '/bierwissen/naturtrueb-unfiltriert/',
      file: 'bierwissen-naturtrueb',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Naturtrüb oder filtriert',
        subtitle: 'Naturtrübes Bier wurde nicht vollständig von Hefe und Trubstoffen befreit. Das ist bei entsprechend gekennzeichneten Bieren normal und kein Zeichen für Verderb.',
        columns: [
          {
            title: 'Naturtrüb',
            rows: [
              ['AUSSEHEN', 'wolkig, bildet mit der Zeit Bodensatz'],
              ['MUNDGEFÜHL', 'oft voller und weicher durch die Trubstoffe'],
              ['LAGERUNG', 'empfindlicher gegen lange und warme Lagerung'],
              ['EINSCHENKEN', 'beim Hefeweizen wird der Satz bewusst aufgeschwenkt']
            ]
          },
          {
            title: 'Filtriert',
            rows: [
              ['AUSSEHEN', 'klar, ohne Bodensatz'],
              ['MUNDGEFÜHL', 'schlanker, wirkt häufig trockener'],
              ['LAGERUNG', 'etwas unempfindlicher'],
              ['EINSCHENKEN', 'ohne Rücksicht auf einen Satz']
            ]
          }
        ],
        note: 'Der Geschmack hängt weiterhin vom Grundbier ab: Ein naturtrübes Pils bleibt hopfenbetont, ein Kellerbier eher malzig und hefig.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Naturtrübes Bier sieht wolkig aus, bildet Bodensatz, wirkt voller und weicher und reagiert empfindlicher auf warme Lagerung. Filtriertes Bier ist klar, wirkt schlanker und trockener und ist etwas unempfindlicher.',
      caption: 'Die Trübung verändert Aussehen und Mundgefühl, nicht den Charakter des Grundbiers.'
    },
    {
      slug: '/bierwissen/partyfass-haltbarkeit/',
      file: 'bierwissen-partyfass',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Das 5-Liter-Fass in Zahlen',
        subtitle: 'Wie lange ein angestochenes Fass hält, entscheidet das System. Strömt beim Zapfen Luft nach, verliert das Bier schnell Kohlensäure und Frische.',
        tiles: [
          { value: '10', unit: 'HALBE, THEORETISCH', label: 'fünf Liter geteilt durch 0,5 Liter' },
          { value: '8 – 9', unit: 'HALBE, PRAKTISCH', label: 'durch Schaum und Restmenge im Fass' },
          { value: 'Stunden', unit: 'OHNE CO₂-DRUCK', label: 'möglichst am selben Tag verbrauchen; Systeme mit Druck schützen länger' }
        ],
        note: 'Nach dem Transport sollte das Fass einige Stunden kühl und aufrecht stehen, sonst schäumt es beim Zapfen stark über.',
        source: 'Angaben aus dem Text dieser Seite. Maßgeblich sind die Herstellerhinweise.'
      },
      alt: 'Ein 5-Liter-Partyfass ergibt theoretisch zehn Halbe, praktisch meist acht bis neun. Ohne CO₂-Druck hält ein angestochenes Fass nur Stunden und sollte am selben Tag verbraucht werden.',
      caption: 'Theorie und Praxis liegen beim Partyfass rund ein bis zwei Gläser auseinander.'
    },
    {
      slug: '/bierwissen/reiner-alkohol-im-bier/',
      file: 'bierwissen-reiner-alkohol',
      template: 'balken',
      props: {
        eyebrow: 'Bierwissen', title: 'Reiner Alkohol je Gebinde',
        subtitle: 'Die Grammmenge folgt aus Volumen und Alkoholgehalt. Ein halber Liter mit 5 Prozent enthält rund 20 Gramm reinen Alkohol.',
        unit: 'REINER ALKOHOL IN GRAMM',
        items: [
          { label: '0,5 l mit 0,5 % vol', sublabel: 'alkoholfreies Bier', value: 2, valueLabel: '2 g', fill: T.green },
          { label: '0,33 l mit 5 % vol', sublabel: 'kleine Flasche', value: 13, valueLabel: '13 g' },
          { label: '0,5 l mit 5 % vol', sublabel: 'die Halbe', value: 20, valueLabel: '20 g' },
          { label: '1,0 l mit 6 % vol', sublabel: 'eine Maß Festbier', value: 47, valueLabel: '47 g' }
        ],
        note: 'Die Rechnung sagt nichts über die Blutalkoholkonzentration aus. Diese hängt von Körper, Zeit, Essen und weiteren Faktoren ab.',
        source: 'Werte aus der Tabelle dieser Seite, gerechnet mit 0,789 Gramm je Milliliter Ethanol.'
      },
      alt: 'Reiner Alkohol je Gebinde: 0,5 Liter alkoholfreies Bier mit 0,5 Prozent enthalten 2 Gramm, 0,33 Liter mit 5 Prozent 13 Gramm, 0,5 Liter mit 5 Prozent 20 Gramm und ein Liter mit 6 Prozent 47 Gramm.',
      caption: 'Dieselbe Menge, andere Stärke: Zwischen 2 und 47 Gramm liegt der Unterschied zwischen alkoholfrei und einer Maß Festbier.'
    },
    {
      slug: '/bierwissen/warum-bierflaschen-braun-gruen/',
      file: 'bierwissen-flaschenfarbe',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Braunes und grünes Glas im Vergleich',
        subtitle: 'Licht reagiert mit Hopfenbestandteilen und erzeugt einen unangenehmen, oft als „skunkig“ beschriebenen Geruch. Die Glasfarbe entscheidet, wie viel davon durchkommt.',
        columns: [
          {
            title: 'Braunglas',
            rows: [
              ['LICHTSCHUTZ', 'filtert den kritischen blauen Lichtanteil am besten'],
              ['VERBREITUNG', 'Standard für lichtempfindliche Biere'],
              ['LAGERUNG', 'verzeiht helle Standorte eher'],
              ['TRADITION', 'rein funktional gewählt']
            ]
          },
          {
            title: 'Grünglas',
            rows: [
              ['LICHTSCHUTZ', 'lässt mehr vom kritischen Lichtanteil durch'],
              ['VERBREITUNG', 'bei einzelnen Marken Teil der Gestaltung'],
              ['LAGERUNG', 'auf Karton und dunkle Lagerung angewiesen'],
              ['TRADITION', 'gewachsene Markenoptik, teils mit stabileren Hopfenextrakten']
            ]
          }
        ],
        note: 'Eine Dose schirmt den Inhalt vollständig ab. Das bedeutet nicht automatisch besseren Geschmack — Rezeptur, Frische, Lagerung und sauberer Ausschank bleiben entscheidend.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Braunes Glas filtert den kritischen blauen Lichtanteil am besten und ist Standard für lichtempfindliche Biere. Grünes Glas lässt mehr Licht durch und ist auf Karton und dunkle Lagerung angewiesen, wird aber von einzelnen Marken aus Tradition verwendet.',
      caption: 'Unabhängig von der Farbe gilt: Bierflaschen gehören dunkel. Direkte Sonne ist für jede Flasche ungünstig.'
    },
    {
      slug: '/bierwissen/wie-viel-ist-eine-mass/',
      file: 'bierwissen-mass',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bierwissen', title: 'Eine Maß in anderen Maßen',
        subtitle: 'Eine Maß entspricht einem Liter. Das Wort bezeichnet die Volumenmenge und im Alltag auch den großen Krug, in dem auf dem Oktoberfest ausgeschenkt wird.',
        tiles: [
          { value: '1 Liter', unit: 'EINE MASS', label: 'die Volumenmenge, nicht die Krugform' },
          { value: '2 Halbe', unit: 'ZU 0,5 LITER', label: 'entsprechend doppelter Alkohol- und Kaloriengehalt' },
          { value: '3 Flaschen', unit: 'ZU 0,33 LITER', label: 'ungefähr; drei Flaschen ergeben nur 0,99 Liter' }
        ],
        note: 'Entscheidend ist der Eich- beziehungsweise Füllstrich am Glas. Schaum gehört zum Bier, darf die Flüssigkeitsmenge aber nicht dauerhaft deutlich darunter drücken.',
        source: 'Umrechnung aus dem Text dieser Seite.'
      },
      alt: 'Eine Maß entspricht einem Liter, also zwei Halben zu 0,5 Liter oder ungefähr drei Flaschen zu 0,33 Liter, die zusammen allerdings nur 0,99 Liter ergeben.',
      caption: 'Doppelte Menge heißt doppelter Alkohol und doppelte Kalorien gegenüber einer Halben desselben Biers.'
    },
    {
      slug: '/bierwissen/zucker-im-bier/',
      file: 'bierwissen-zucker',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Wo der Zucker im Bier sitzt',
        subtitle: 'Der Zuckergehalt hängt an Bierstil und Herstellungsverfahren. Durchgegorene Biere liegen niedrig, Mischgetränke und manche alkoholfreien Produkte deutlich darüber.',
        columns: [
          {
            title: 'Eher wenig',
            rows: [
              ['TYPISCH', 'durchgegorene Biere wie Pils oder Helles'],
              ['GRÖSSENORDNUNG', 'häufig unter einem Gramm je 100 Milliliter'],
              ['URSACHE', 'die Hefe hat fast den gesamten Malzzucker vergoren'],
              ['ACHTUNG', 'wenig Zucker heißt nicht wenig Kohlenhydrate']
            ]
          },
          {
            title: 'Eher mehr',
            rows: [
              ['TYPISCH', 'Radler, Biermischgetränke, manche alkoholfreien Biere'],
              ['URSACHE BEI RADLER', 'die Limonade bringt zusätzlichen Zucker mit'],
              ['URSACHE ALKOHOLFREI', 'bei gestoppter Gärung bleibt Malzzucker unvergoren'],
              ['ACHTUNG', 'alkoholfrei bedeutet nicht automatisch zuckerarm']
            ]
          }
        ],
        note: 'In der Nährwerttabelle steht der Wert je 100 Milliliter. Für die ganze Flasche wird er mit 3,3 oder 5 multipliziert.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Durchgegorene Biere wie Pils oder Helles enthalten häufig unter einem Gramm Zucker je 100 Milliliter, weil die Hefe fast den gesamten Malzzucker vergoren hat. Radler, Biermischgetränke und manche alkoholfreien Biere liegen deutlich darüber.',
      caption: 'Alkoholfrei heißt nicht zuckerarm: Wird die Gärung gestoppt, bleibt Malzzucker im Bier.'
    },
    {
      slug: '/bierwissen/bier-und-essen/',
      file: 'bierwissen-bier-und-essen',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierwissen', title: 'Drei Regeln, in dieser Reihenfolge',
        subtitle: 'Entscheidend ist zuerst die Intensität — ein kräftiges Gericht übertönt ein zartes Bier und umgekehrt. Stimmt die Stärke, bleiben zwei Wege.',
        steps: [
          { title: 'Intensität vor Geschmack', body: 'Je länger ein Gericht gegart wurde und je dunkler es aussieht, desto kräftiger darf das Bier sein. Diese Regel schlägt die beiden folgenden.' },
          { title: 'Verstärken', body: 'Gleiche Aromen vertiefen sich gegenseitig: Röstmalz zu Gegrilltem, Karamell zu Gebratenem, Fruchtester zu Obst.' },
          { title: 'Ausgleichen', body: 'Gegensätze räumen auf: Bittere und Kohlensäure gegen Fett, Säure gegen Süße, Malzsüße gegen Schärfe.' }
        ],
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Drei Regeln für Bier und Essen in ihrer Reihenfolge: Erst die Intensität abgleichen, denn ein kräftiges Gericht übertönt ein zartes Bier. Dann entweder gleiche Aromen verstärken oder Gegensätze ausgleichen.',
      caption: 'Die Intensitätsregel steht vor den beiden anderen. Ein aromatisch perfekt gewähltes Bier nützt nichts, wenn es das Essen erschlägt.'
    }
  ];
}

// ------------------------------------------------------------- Vierte Welle
// Die 16 Seiten aus der Warteschlange -- neun Bestenlisten, sechs Regionen,
// ein Rechner -- plus die neue Seite /bierwissen/bier-verkosten/, auf die die
// vier Stil-Bestenlisten ihre Verkostungshinweise ausgelagert haben.
function waveFourFigures() {
  return [
    {
      slug: '/bestenlisten/beste-pilsbiere-deutschland/',
      file: 'bestenliste-pils-ibu',
      template: 'skala',
      props: {
        eyebrow: 'Bestenlisten', title: 'Wie weit Pils gespannt ist',
        subtitle: 'Pils hat die weiteste Bitterkeitsspanne der hellen Lagerstile. Zwei Pilsbiere koennen weiter auseinanderliegen als ein mildes Pils und ein kraeftiges Helles.',
        axisLabel: 'INTERNATIONAL BITTERNESS UNITS',
        bands: [
          { value: '8 – 15', label: 'Weißbier', fill: '#fdf0c8', examples: 'Bitterkeit spielt keine Rolle; der Geschmack entsteht bei der Gärung' },
          { value: '16 – 22', label: 'Helles', fill: '#f8dc8a', examples: 'schmale Spanne, der Stil laesst wenig Spielraum' },
          { value: '25 – 45', label: 'Pils', fill: '#f3a712', examples: 'vom milden sueddeutschen bis zum trockenen norddeutschen Ende' }
        ],
        source: 'Werte aus dem Text dieser Seite.'
      },
      alt: 'Bitterkeitsspannen im Vergleich: Weißbier liegt bei 8 bis 15 IBU, Helles bei 16 bis 22 IBU, Pils bei 25 bis 45 IBU und deckt damit die weiteste Spanne der hellen Lagerstile ab.',
      caption: 'Die zehn Biere der Liste sollen diese Spanne ausmessen, vom milden bis zum trockenen Ende.'
    },
    {
      slug: '/bestenlisten/beste-helle-deutschland/',
      file: 'bestenliste-helles-spanne',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bestenlisten', title: 'Ein Stil mit wenig Spielraum',
        subtitle: 'Helles ist eng gefasst. Was die zehn unterscheidet, sind Nuancen des Malzkoerpers und der Trockenheit im Abgang, nicht die Eckwerte.',
        tiles: [
          { value: '16 – 22', unit: 'IBU', label: 'die schmalste Bitterkeitsspanne der verbreiteten deutschen Stile' },
          { value: '4,7 – 5,4', unit: 'PROZENT VOL', label: 'auch bei der Staerke liegen die Vertreter dicht beieinander' }
        ],
        note: 'Weil der Stil so wenig Spielraum laesst, versteckt ein Helles nichts: Gaerfehler, die in einem kraeftigen Bier verschwinden, stehen hier offen im Glas.',
        source: 'Werte aus dem Text dieser Seite.'
      },
      alt: 'Zwei Kennzahlen zum Hellen: 16 bis 22 IBU als schmalste Bitterkeitsspanne der verbreiteten deutschen Stile und 4,7 bis 5,4 Prozent vol als ebenso enge Spanne bei der Stärke.',
      caption: 'Bei so engen Eckwerten entscheidet die Ausfuehrung, nicht das Rezept.'
    },
    {
      slug: '/bestenlisten/beste-weizenbiere-deutschland/',
      file: 'bestenliste-weizen-achse',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bestenlisten', title: 'Banane oder Nelke',
        subtitle: 'Beide Aromen stammen von derselben Hefe, aber aus verschiedenen Stoffwechselwegen. Zwischen diesen Polen liegt alles, was deutsche Weizenbiere unterscheidet.',
        columns: [
          {
            title: 'Richtung Banane',
            rows: [
              ['ENTSTEHT DURCH', 'warme Gaerfuehrung'],
              ['AROMA', 'fruchtig, weich, oft mit spuerbarer Restsuesse'],
              ['WIRKT', 'zugaenglich, der uebliche Einstieg in den Stil'],
              ['IN DER LISTE', 'die Muenchner Vertreter am fruchtigen Ende']
            ]
          },
          {
            title: 'Richtung Nelke',
            rows: [
              ['ENTSTEHT DURCH', 'kuehlere Fuehrung und bestimmte Hefestaemme'],
              ['AROMA', 'wuerzig, pfeffrig, trockener im Abgang'],
              ['WIRKT', 'sperriger, naeher am historischen Weißbier'],
              ['IN DER LISTE', 'die dunkleren und fraenkischen Vertreter']
            ]
          }
        ],
        note: 'Hopfen spielt dabei keine Rolle: 8 bis 15 IBU sind die niedrigsten Werte aller verbreiteten deutschen Stile. Serviert wird Hefeweizen bei 7 bis 9 °C, Kristallweizen bei 6 bis 8 °C, beide mit 4,3 bis 5,6 % vol.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Zwei Richtungen im Weizenbier: Warme Gärführung bringt fruchtige Bananenaromen, kühlere Führung und bestimmte Hefestämme bringen würzige Nelkennoten. Hopfen spielt mit 8 bis 15 IBU keine Rolle, Hefeweizen wird bei 7 bis 9 °C serviert, Kristallweizen bei 6 bis 8 °C, beide mit 4,3 bis 5,6 Prozent vol.',
      caption: 'Ein gutes Weizenbier muss weder moeglichst bananig noch moeglichst wuerzig sein — Frucht, Wuerze und Spritzigkeit muessen zusammenpassen.'
    },
    {
      slug: '/bestenlisten/beste-alkoholfreie-biere-deutschland/',
      file: 'bestenliste-alkoholfrei-wege',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bestenlisten', title: 'Zwei Herstellungswege',
        subtitle: 'Wer den Unterschied kennt, versteht die meisten Geschmacksurteile ueber alkoholfreies Bier. Es ist keine Qualitaetsfrage, sondern eine Richtungsentscheidung.',
        columns: [
          {
            title: 'Gestoppte Gärung',
            rows: [
              ['VERFAHREN', 'die Gaerung wird abgebrochen, bevor nennenswerter Alkohol entsteht'],
              ['FOLGE', 'unvergorener Zucker bleibt im Bier'],
              ['GESCHMACK', 'suesslicher und wuerziger, von manchen als malzbiernah beschrieben'],
              ['SCHWAECHE', 'trifft das Ausgangsbier nur ungefaehr']
            ]
          },
          {
            title: 'Entalkoholisierung',
            rows: [
              ['VERFAHREN', 'das Bier wird fertig gebraut, danach wird der Alkohol entzogen'],
              ['FOLGE', 'fluechtige Aromastoffe gehen mit dem Alkohol verloren'],
              ['GESCHMACK', 'naeher am Ausgangsbier, dafuer duenner im Aroma'],
              ['SCHWAECHE', 'verliert Koerper, den der Alkohol vorher getragen hat']
            ]
          }
        ],
        note: 'Unabhaengig vom Verfahren gilt die Kennzeichnung: „alkoholfrei“ erlaubt bis zu 0,5 % vol, „0,0“ steht fuer praktisch null. Serviert werden beide bei 4 bis 7 °C.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Zwei Herstellungswege: Bei gestoppter Gärung bleibt unvergorener Zucker zurück, das Bier schmeckt süßlicher. Bei der Entalkoholisierung wird der Alkohol nach dem Brauen entzogen, wobei Aroma verloren geht. „Alkoholfrei“ erlaubt bis zu 0,5 Prozent vol, „0,0“ steht für praktisch null.',
      caption: 'Wem gestoppt vergorene Biere zu suess sind, findet unter den entalkoholisierten eher etwas — und umgekehrt.'
    },
    {
      slug: '/bestenlisten/bestes-bier-deutschland/',
      file: 'bestenliste-einstiege',
      template: 'ablauf',
      props: {
        eyebrow: 'Bestenlisten', title: 'Vier Einstiege nach Geschmack',
        subtitle: 'Statt nach dem einen besten Bier zu suchen, ist es einfacher, von der bevorzugten Geschmacksrichtung aus zu starten.',
        steps: [
          { title: 'Herb: Pils', body: 'Trocken, klar und hopfenbetont. Norddeutsche Vertreter wirken oft besonders herb.' },
          { title: 'Mild: Helles', body: 'Weich, malzig und weniger bitter. Besonders in Bayern verwurzelt, inzwischen bundesweit beliebt.' },
          { title: 'Fruchtig: Weizenbier', body: 'Hohe Kohlensaeure mit Banane, Nelke und weiteren Hefearomen. Hefeweizen, Kristallweizen und dunkles Weizen unterscheiden sich deutlich.' },
          { title: 'Kraeftig: Bock oder Stout', body: 'Bockbier ist malzbetont und stark, Stout bringt Kaffee- und Kakaoaromen. Beide eignen sich eher zum langsamen Genuss als zum Durstloeschen.' }
        ],
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Vier Einstiege nach Geschmacksrichtung: Pils für herb, Helles für mild, Weizenbier für fruchtig, Bock oder Stout für kräftig.',
      caption: 'Die Frage nach dem besten Bier laesst sich nicht beantworten, die nach dem passenden Einstieg schon.'
    },
    {
      slug: '/bestenlisten/aelteste-brauereien-deutschland/',
      file: 'bestenliste-aelteste-brauereien',
      template: 'kennzahlen',
      props: {
        eyebrow: 'Bestenlisten', title: 'Vier Jahreszahlen, vier Definitionen',
        subtitle: 'Welche Brauerei „die aelteste“ ist, haengt davon ab, was gezaehlt wird: ein Braurecht, die erste Urkunde, der Standort oder eine ununterbrochene Unternehmensgeschichte.',
        tiles: [
          { value: '1040', unit: 'WEIHENSTEPHAN', label: 'nach eigener Darstellung aelteste noch bestehende Braustaette der Welt' },
          { value: '1050', unit: 'WELTENBURG', label: 'nach eigener Darstellung aelteste Klosterbrauerei der Welt' },
          { value: '1266', unit: 'BOLTEN', label: 'nach eigener Darstellung aelteste Altbierbrauerei der Welt' },
          { value: '1328', unit: 'AUGUSTINER', label: 'aelteste noch bestehende Muenchner Brauerei' }
        ],
        note: 'Alle vier Angaben stammen von den Brauereien selbst. Historische Betriebe wurden zerstoert, verlegt, verstaatlicht oder zeitweise geschlossen — Superlative gehoeren deshalb immer mit ihrer Definition genannt.',
        source: 'Jahresangaben aus der Tabelle dieser Seite.'
      },
      alt: 'Vier Jahreszahlen: Weihenstephan 1040 als älteste noch bestehende Braustätte, Weltenburg 1050 als älteste Klosterbrauerei, Bolten 1266 als älteste Altbierbrauerei, Augustiner 1328 als älteste noch bestehende Münchner Brauerei.',
      caption: 'Jede der vier Zahlen steht fuer einen anderen Superlativ — vergleichbar sind sie nicht.'
    },
    {
      slug: '/bestenlisten/beliebteste-biermarken-deutschland/',
      file: 'bestenliste-markenbekanntheit',
      template: 'balken',
      props: {
        eyebrow: 'Bestenlisten', title: 'Gestuetzte Markenbekanntheit 2025',
        subtitle: 'Bekanntheit ist nur eine von mehreren Lesarten von „beliebt“. Absatz, Kaufbereitschaft und Umfragewerte ergeben jeweils andere Reihenfolgen.',
        unit: 'ANTEIL DER BEFRAGTEN',
        items: [
          { label: 'Krombacher', value: 90, valueLabel: '90 %' },
          { label: 'Bitburger', value: 87, valueLabel: '87 %' },
          { label: 'Beck’s', value: 86, valueLabel: '86 %' }
        ],
        note: 'Gestuetzte Bekanntheit heisst: Die Marke wurde vorgelesen oder gezeigt und die Befragten gaben an, sie zu kennen. Das sagt nichts darueber, ob sie sie trinken.',
        source: 'Werte aus dem Text dieser Seite.'
      },
      alt: 'Gestützte Markenbekanntheit 2025: Krombacher 90 Prozent, Bitburger 87 Prozent, Beck’s 86 Prozent der Befragten.',
      caption: 'Eine bundesweite Liste misst vor allem Vertriebsreichweite — nicht, was in einer bestimmten Gegend im Glas landet.'
    },
    {
      slug: '/bestenlisten/groesste-brauereien-deutschland/',
      file: 'bestenliste-groesste-gruppen',
      template: 'balken',
      props: {
        eyebrow: 'Bestenlisten', title: 'Bierausstoss der groessten Gruppen 2025',
        subtitle: 'Die Werte beziehen sich auf Brauereigruppen, nicht auf einzelne Marken. Ein Vergleich einzelner Marken waere eine andere Rangliste.',
        unit: 'MILLIONEN HEKTOLITER',
        items: [
          { label: 'Radeberger Gruppe', value: 9.95, valueLabel: '9,95' },
          { label: 'Paulaner Gruppe', value: 7.59, valueLabel: '7,59' },
          { label: 'TCB Beteiligungsgesellschaft', value: 7.20, valueLabel: '7,20' },
          { label: 'Oettinger Gruppe', value: 6.74, valueLabel: '6,74' },
          { label: 'Krombacher Gruppe', value: 5.95, valueLabel: '5,95' },
          { label: 'Bitburger Braugruppe', value: 5.20, valueLabel: '5,20' }
        ],
        note: 'Ein Hektoliter entspricht 100 Litern. Internationale Branchenrankings beruhen teilweise auf Unternehmensangaben und Schaetzungen.',
        source: 'Werte aus der Tabelle dieser Seite.'
      },
      alt: 'Bierausstoß 2025 der größten deutschen Brauereigruppen in Millionen Hektolitern: Radeberger 9,95, Paulaner 7,59, TCB 7,20, Oettinger 6,74, Krombacher 5,95, Bitburger 5,20.',
      caption: 'Radeberger blieb vorne, verlor aber Ausstoss; Paulaner legte zu und stieg auf Platz zwei.'
    },
    {
      slug: '/bestenlisten/meistgetrunkenes-bier-deutschland/',
      file: 'bestenliste-meistgetrunken',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bestenlisten', title: 'Nach Sorte oder nach Marke?',
        subtitle: 'Die Frage nach dem meistgetrunkenen Bier hat zwei Antworten, und nur eine davon laesst sich sauber belegen.',
        columns: [
          {
            title: 'Nach Sorte',
            rows: [
              ['ANTWORT', 'Pils, mit deutlichem Abstand'],
              ['BELEG', 'Marktanteile sind erhoben und veroeffentlicht'],
              ['ABSTAND', 'rund viermal so hoch wie der Anteil des Hellen'],
              ['SICHERHEIT', 'belastbar']
            ]
          },
          {
            title: 'Nach Marke',
            rows: [
              ['ANTWORT', 'haeufig Krombacher Pils'],
              ['BELEG', 'Branchenmedien und Unternehmensangaben, keine amtliche Rangliste'],
              ['ABSTAND', 'je nach Zaehlweise unterschiedlich'],
              ['SICHERHEIT', 'eingeschraenkt']
            ]
          }
        ],
        note: 'Das Statistische Bundesamt veroeffentlicht den gesamten Bierabsatz, aber keine vollstaendige Markenrangliste. Biere mit 0,5 Prozent Alkohol oder weniger zaehlen in der Verbrauchsteuerstatistik gar nicht mit.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Zwei Antworten auf dieselbe Frage: Nach Sorte ist es Pils mit rund viermal so hohem Anteil wie Helles, belegt durch erhobene Marktanteile. Nach Marke wird häufig Krombacher Pils genannt, belegt nur durch Branchenmedien und Unternehmensangaben.',
      caption: 'Absatz beantwortet keine Geschmacksfrage: Verfuegbarkeit, Preisaktionen und Gastronomievertraege wirken stark mit.'
    },
    {
      slug: '/bierregionen/bier-in-berlin/',
      file: 'region-berlin-weisse',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierregionen', title: 'Berliner Weisse pur oder mit Sirup',
        subtitle: 'Der Sirup ist Tradition, aber keine Pflicht. Wer den Stil kennenlernen will, probiert erst pur.',
        columns: [
          {
            title: 'Pur',
            rows: [
              ['GESCHMACK', 'klare Saeure, spritzig, sehr leicht'],
              ['FARBE', 'sehr hell'],
              ['PASST ZU', 'Ziegenkaese, Salate, Fisch, leichte Vorspeisen'],
              ['VORSICHT', 'sehr bittere Gerichte werden durch die Saeure unangenehm verstaerkt']
            ]
          },
          {
            title: 'Mit Sirup',
            rows: [
              ['GESCHMACK', 'die Saeure wird gemildert, das Getraenk wird suesser'],
              ['FARBE', 'gruen bei Waldmeister, rot bei Himbeere'],
              ['PASST ZU', 'fruchtige Desserts, warmes Wetter'],
              ['VORSICHT', 'der eigentliche Bierstil tritt in den Hintergrund']
            ]
          }
        ],
        note: 'Traditionelle Varianten liegen haeufig nur bei etwa 2,5 bis 3,5 Prozent Alkohol. Im Berliner Alltag sind Pils und helle Lagerbiere allerdings deutlich verbreiteter als Sauerbier.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Berliner Weisse pur oder mit Sirup: Pur bleibt sie sehr hell mit klarer Säure und passt zu Ziegenkäse, Salaten und Fisch. Mit Waldmeister- oder Himbeersirup wird sie grün oder rot und süßer. Traditionelle Varianten liegen bei etwa 2,5 bis 3,5 Prozent Alkohol.',
      caption: 'Die gruene Farbe kommt vom Waldmeistersirup — das Bier selbst ist sehr hell.'
    },
    {
      slug: '/bierregionen/bier-in-koeln/',
      file: 'region-koeln-ablauf',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierregionen', title: 'Wie der Koelsch-Ausschank funktioniert',
        subtitle: 'Im Koelner Brauhaus muss nichts bestellt werden. Der Nachschub laeuft von allein, bis der Gast ihn stoppt.',
        steps: [
          { title: 'Die Stange', body: 'Koelsch kommt in einer schmalen 0,2-Liter-Stange. Das kleine Glas sorgt dafuer, dass das Bier frisch und kuehl getrunken wird.' },
          { title: 'Der Kranz', body: 'Mehrere Stangen werden in einem runden Kranz zum Tisch getragen.' },
          { title: 'Der Bierdeckel', body: 'Auf dem Bierdeckel markiert der Koebes jedes bestellte Glas mit einem Strich.' },
          { title: 'Das Ende', body: 'Wer genug hat, legt den Bierdeckel auf das Glas und bittet um die Rechnung. Vorher bringt der Koebes automatisch nach.' }
        ],
        source: 'Ablauf aus dem Text dieser Seite.'
      },
      alt: 'Der Kölsch-Ausschank in vier Schritten: Kölsch kommt in der schmalen 0,2-Liter-Stange, mehrere Stangen werden im Kranz getragen, der Köbes markiert jedes Glas auf dem Bierdeckel, und wer genug hat, legt den Bierdeckel auf das Glas.',
      caption: 'Der direkte, manchmal rau wirkende Ton des Koebes gehoert zur Inszenierung und ist kein schlechter Service.'
    },
    {
      slug: '/bierregionen/bier-in-duesseldorf/',
      file: 'region-duesseldorf-alt',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierregionen', title: 'Was „alt“ bei Altbier bedeutet',
        subtitle: 'Der Name wird regelmaessig missverstanden. Er beschreibt die Brauweise, nicht das Bier im Glas.',
        columns: [
          {
            title: 'Was gemeint ist',
            rows: [
              ['BRAUWEISE', 'die aeltere obergaerige Art, die am Niederrhein erhalten blieb'],
              ['HINTERGRUND', 'als sich untergaerige Lagerbiere verbreiteten, blieb Duesseldorf bei der Tradition'],
              ['FARBE', 'kupferrot bis dunkelbraun'],
              ['GESCHMACK', 'deutliche Hopfenbittere, Malznoten von Brot, Karamell oder Nuss']
            ]
          },
          {
            title: 'Was nicht gemeint ist',
            rows: [
              ['LAGERDAUER', 'Alt wird nicht laenger gelagert als andere Biere'],
              ['ALTERUNG', 'es soll nicht alt schmecken, sondern frisch'],
              ['BIERTYP', 'kein dunkles Lager — die kuehle Reifung erinnert nur daran'],
              ['HERKUNFTSSCHUTZ', 'nicht so eng geschuetzt wie Koelsch, aber kulturell an Duesseldorf gebunden']
            ]
          }
        ],
        note: 'Ausgeschenkt wird in kleinen zylindrischen Glaesern, meist mit 0,2 oder 0,25 Litern. Wie in Koeln bringt der Koebes automatisch nach, bis der Bierdeckel auf dem Glas liegt.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Was „alt“ bei Altbier bedeutet: die ältere obergärige Brauweise, die am Niederrhein erhalten blieb, kupferrot bis dunkelbraun und deutlich hopfenbitter. Nicht gemeint sind längere Lagerung, gealterter Geschmack oder ein dunkles Lager. Ausgeschenkt wird in Gläsern mit 0,2 oder 0,25 Litern.',
      caption: 'Der Name sagt nichts darueber, dass das Bier lange gelagert wurde oder alt schmecken soll.'
    },
    {
      slug: '/bierregionen/bier-in-franken/',
      file: 'region-franken-probe',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierregionen', title: 'Eine fraenkische Bierprobe',
        subtitle: 'Franken ist weniger durch eine dominante Sorte gepraegt als durch die Vielfalt kleiner Brauereien. Diese Reihenfolge haelt den Vergleich uebersichtlich.',
        steps: [
          { title: 'Helles Kellerbier', body: 'Naturtrueb, oft weich und malzig. Der mildeste Einstieg und die bekannteste fraenkische Spezialitaet.' },
          { title: 'Pils oder staerker gehopftes Lager', body: 'Klar und herber. Zeigt, wie weit der Abstand zum Kellerbier reicht.' },
          { title: 'Dunkel oder Landbier', body: 'Malzbetont und dunkler. Der Uebergang von hell zu kraeftig.' },
          { title: 'Rauchbier', body: 'Rauchmalz erzeugt Aromen von Lagerfeuer, Holz und geraeuchertem Speck. Bamberg ist dafuer weltweit bekannt.' },
          { title: 'Saisonaler Bock', body: 'Zum Schluss das staerkste Bier. Davor haette es alles andere ueberdeckt.' }
        ],
        source: 'Reihenfolge aus dem Text dieser Seite.'
      },
      alt: 'Fünf Schritte einer fränkischen Bierprobe: helles Kellerbier, dann Pils oder stärker gehopftes Lager, dann Dunkel oder Landbier, dann Rauchbier, zuletzt ein saisonaler Bock.',
      caption: 'Mit kleinen Glaesern bleibt der Vergleich uebersichtlich. Fuer Brauereitouren sind Bahn, Bus oder eine Uebernachtung sinnvoll.'
    },
    {
      slug: '/bierregionen/bier-in-baden-wuerttemberg/',
      file: 'region-bawue-stile',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierregionen', title: 'Export und Kristallweizen',
        subtitle: 'Baden-Wuerttemberg hat keine einzelne dominierende Sorte. Zwei Stile sind hier aber traditionell staerker vertreten als anderswo.',
        columns: [
          {
            title: 'Exportbier',
            rows: [
              ['CHARAKTER', 'kraeftiger und malzbetonter als viele Helle'],
              ['HERKUNFT', 'historisch fuer laengere Transportwege staerker eingebraut'],
              ['SCHWERPUNKT', 'in Wuerttemberg lange besonders stark'],
              ['PASST ZU', 'schwaebischer Braten, Maultaschen, Wurstsalat']
            ]
          },
          {
            title: 'Kristallweizen',
            rows: [
              ['CHARAKTER', 'filtriertes Weizenbier, klarer und spritziger als Hefeweizen'],
              ['HERKUNFT', 'dieselbe Wuerze, nur die Hefe wird herausgefiltert'],
              ['SCHWERPUNKT', 'im Sueden des Landes besonders bekannt'],
              ['PASST ZU', 'Gefluegel und milder Kaese']
            ]
          }
        ],
        note: 'Das Bundesland ist keine einheitliche Bierregion: Baden, Wuerttemberg, Schwarzwald, Oberschwaben und der Nordosten haben eigene Marken und Vorlieben.',
        source: 'Einordnung aus dem Text dieser Seite.'
      },
      alt: 'Zwei für Baden-Württemberg typische Stile: Exportbier ist kräftiger und malzbetonter als viele Helle und wurde historisch für längere Transportwege stärker eingebraut; Kristallweizen ist filtriertes Weizenbier, klarer und spritziger als Hefeweizen.',
      caption: 'Wer vom „baden-wuerttembergischen Bier“ spricht, meint je nach Gegend etwas anderes.'
    },
    {
      slug: '/bierregionen/bier-in-sachsen-und-thueringen/',
      file: 'region-sachsen-thueringen',
      template: 'ablauf',
      props: {
        eyebrow: 'Bierregionen', title: 'Drei Stile, drei Geschichten',
        subtitle: 'Die Region verbindet dunkle Lagertradition mit einem wiederbelebten Sauerbier und einem breiten Pilsmarkt.',
        steps: [
          { title: 'Schwarzbier', body: 'Untergaerig, dunkel und von Roestmalz gepraegt. Typisch sind Kaffee, Kakao und dunkle Schokolade — trotz der Farbe bleibt der Stil haeufig schlank und erfrischend.' },
          { title: 'Pils', body: 'Hat auch hier grosse Bedeutung. Bekannte regionale Marken haben das Bild des ostdeutschen Biermarkts gepraegt, die Bandbreite reicht von mild bis deutlich herb.' },
          { title: 'Leipziger Gose', body: 'Saeuerlich, obergaerig, traditionell mit Salz und Koriander verbunden. Der Name geht auf Goslar zurueck, bekannt wurde der Stil durch Leipzig — nach starkem Niedergang wiederbelebt.' }
        ],
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Drei Stile der Region: Schwarzbier, untergärig und von Röstmalz geprägt; Pils mit großer Bedeutung und einer Bandbreite von mild bis herb; Leipziger Gose, säuerlich und traditionell mit Salz und Koriander verbunden.',
      caption: 'Thueringen braut Schwarzbier durchgehend seit Jahrhunderten, Leipzig verdankt seinen Ruf einem Stil, der fast verschwunden war.'
    },
    {
      slug: '/bier-rechner/alkoholmenge/',
      file: 'rechner-alkoholmenge',
      template: 'balken',
      props: {
        eyebrow: 'Bierrechner', title: 'Reiner Alkohol in uebliche Mengen',
        subtitle: 'Gramm Alkohol = Milliliter mal Volumenprozent geteilt durch 100 mal 0,789. Der Faktor ist die Dichte von Ethanol.',
        unit: 'GRAMM REINER ALKOHOL',
        items: [
          { label: '0,5 l mit 0,5 % vol', sublabel: 'die gesetzliche Obergrenze fuer die Angabe „alkoholfrei“', value: 2.0, valueLabel: '2,0 g' },
          { label: '0,33 l mit 4,8 % vol', sublabel: 'eine uebliche Flasche Pils', value: 12.5, valueLabel: '12,5 g' },
          { label: '0,5 l mit 4,8 % vol', sublabel: 'eine Halbe', value: 18.9, valueLabel: '18,9 g' },
          { label: '0,5 l mit 5,4 % vol', sublabel: 'eine Halbe eines staerkeren Bieres', value: 21.3, valueLabel: '21,3 g' },
          { label: '1,0 l mit 6,0 % vol', sublabel: 'eine Mass Festbier', value: 47.3, valueLabel: '47,3 g' }
        ],
        note: 'Die Rechnung sagt nichts ueber Promille aus. Koerpergewicht, Koerperwasseranteil, Trinkdauer und Mageninhalt gehen nicht ein — nach Alkoholkonsum gehoert niemand ans Steuer.',
        source: 'Werte aus der Tabelle dieser Seite.'
      },
      alt: 'Reiner Alkohol in üblichen Mengen: 0,5 Liter mit 0,5 Prozent vol ergeben 2,0 Gramm, 0,33 Liter mit 4,8 Prozent vol 12,5 Gramm, 0,5 Liter mit 4,8 Prozent vol 18,9 Gramm, 0,5 Liter mit 5,4 Prozent vol 21,3 Gramm und 1,0 Liter mit 6,0 Prozent vol 47,3 Gramm.',
      caption: 'Selbst bei der Obergrenze fuer „alkoholfrei“ bleibt eine messbare Menge uebrig.'
    },
    {
      slug: '/bierwissen/bier-verkosten/',
      file: 'bierwissen-verkosten',
      template: 'zweiwege',
      props: {
        eyebrow: 'Bierwissen', title: 'Was den Vergleich traegt und was ihn kippt',
        subtitle: 'Sechs Merkmale einzeln bewerten statt „lecker“ oder „nicht lecker“ — und drei Fehler vermeiden, die jeden Vergleich vorher zunichtemachen.',
        columns: [
          {
            title: 'Die sechs Merkmale',
            rows: [
              ['AROMA', 'was aufsteigt, bevor der erste Schluck kommt'],
              ['BITTERKEIT', 'wie stark und vor allem wie lange sie bleibt'],
              ['MALZKOERPER UND KOHLENSAEURE', 'Gewicht im Mund, fein cremig oder grob stechend'],
              ['NACHGESCHMACK UND TRINKBARKEIT', 'was nach zehn Sekunden bleibt, und ob man ein zweites Glas will']
            ]
          },
          {
            title: 'Die drei Fehler',
            rows: [
              ['UNGLEICHE TEMPERATUR', 'Kaelte unterdrueckt Aroma — dann vergleicht man die Temperaturen, nicht die Biere'],
              ['UNGLEICHE GLAESER', 'Form und Oeffnung bestimmen, wie viel Aroma ankommt'],
              ['SICHTBARE ETIKETTEN', 'wer sieht, was er trinkt, schmeckt den Ruf mit'],
              ['ZU VIELE BIERE', 'der Geschmackssinn ermuedet, Bitterkeit baut sich auf']
            ]
          }
        ],
        note: '0,1 bis 0,15 Liter je Bier reichen fuer alle sechs Merkmale. Die ersten drei Schlucke zeigen das meiste, und weniger Alkohol haelt das Urteil laenger stabil.',
        source: 'Zusammenstellung aus dem Text dieser Seite.'
      },
      alt: 'Was einen Biervergleich trägt: Aroma, Bitterkeit, Malzkörper, Kohlensäure, Nachgeschmack und Trinkbarkeit einzeln bewerten. Was ihn kippt: ungleiche Temperatur, ungleiche Gläser, sichtbare Etiketten und zu viele Biere. 0,1 bis 0,15 Liter je Bier reichen aus.',
      caption: 'Drei Biere desselben Stils lassen sich noch zuverlaessig gegeneinander stellen, zehn nicht mehr.'
    }
  ];
}

export function catalogue() {
  const published = publishedSlugs();
  const all = [...styleFigures(), ...duelFigures(), ...manualFigures(), ...waveTwoFigures(), ...waveThreeFigures(), ...waveFourFigures()];
  const kept = all.filter((figure) => published.has(figure.slug));
  const dropped = all.filter((figure) => !published.has(figure.slug));
  return { figures: kept, dropped };
}
