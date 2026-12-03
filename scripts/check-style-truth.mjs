// Eine Wahrheit je Bierstil.
//
// Die Werte eines Stils standen an drei Stellen: in der Steckbrief-Tabelle der
// Sortenseite, in der Gegenueberstellung jeder Vergleichsseite und in
// data/beer-styles.json, aus der das Bierkompendium baut. Alle drei wurden
// unabhaengig gepflegt und liefen auseinander -- /biersorten/pils/ nannte
// 5 bis 8 Grad, /bierkompendium/pils/ nannte 6 bis 8.
//
// Jetzt gilt: data/beer-styles.json ist die eine Quelle. Das Feld "page"
// verbindet einen Stil mit seiner Sortenseite; diese Pruefung faellt durch,
// sobald die Tabelle dort etwas anderes sagt als die Datei.
//
// Welche Seite bei einem Widerspruch gewinnt, entschied, ob die zitierte
// Quelle das Feld ueberhaupt deckt:
//   Alkohol         -> Stilrichtlinie (BJCP, Brewers Association, Brauer-Bund)
//   Trinktemperatur -> veroeffentlichter Text; keine der Richtlinien nennt eine
//   Passendes Glas  -> veroeffentlichter Text, aus demselben Grund
//
// Aufruf: node scripts/check-style-truth.mjs

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { keyedTable, readBody } from './figures/content.mjs';

const NUMBERS = /\d+(?:[.,]\d+)?/g;

// Kleinster und groesster Wert der Zelle. So tragen auch Zellen mit zwei
// Spannen ("Pale Ale 4,5 bis 6 % vol, IPA 5,5 bis 7,5 % vol") die richtigen
// Eckwerte, und ein "von ... bis ..." mit Zwischentext ebenso.
function cellSpan(cell) {
  const list = (String(cell ?? '').match(NUMBERS) ?? []).map((t) => Number(t.replace(',', '.')));
  return list.length ? [Math.min(...list), Math.max(...list)] : null;
}
const union = (list) => [Math.min(...list.map((r) => r[0])), Math.max(...list.map((r) => r[1]))];
const fmt = (r) => (r ? r.join('–') : '—');

// Spalten der Vergleichsseiten. Ein Eintrag ist eine Liste von Stil-Slugs oder
// {page} fuer eine Dachseite wie Lagerbier, die keinen einzelnen Stil
// beschreibt -- dann gilt deren eigene Steckbrief-Tabelle als Massstab.
const SPALTEN = {
  'altbier-oder-pils': [['altbier'], ['pils']],
  'bockbier-oder-doppelbock': [['bockbier'], ['doppelbock']],
  'bockbier-oder-weizenbock': [['bockbier'], ['weizenbock']],
  'dunkelbier-oder-schwarzbier': [['dunkelbier'], ['schwarzbier']],
  'hefeweizen-oder-kristallweizen': [['weissbier'], ['kristallweizen']],
  'helles-oder-export': [['helles'], ['dortmunder-export']],
  'helles-oder-weizenbier': [['helles'], { page: 'weizenbier' }],
  'ipa-oder-pils': [['india-pale-ale', 'pale-ale'], ['pils']],
  'koelsch-oder-altbier': [['koelsch'], ['altbier']],
  'koelsch-oder-pils': [['koelsch'], ['pils']],
  'lager-oder-helles': [{ page: 'lagerbier' }, ['helles']],
  'maerzen-oder-festbier': [['maerzen'], ['festbier']],
  'pils-oder-export': [['pils'], ['dortmunder-export']],
  'pils-oder-helles': [['pils'], ['helles']],
  'pils-oder-lager': [['pils'], { page: 'lagerbier' }],
  'porter-oder-stout': [['porter'], ['stout']]
};

const styles = JSON.parse(readFileSync('data/beer-styles.json', 'utf8'));
const bySlug = Object.fromEntries(styles.map((s) => [s.slug, s]));
const problems = [];
const pages = {};
for (const style of styles) {
  if (!style.page) continue;
  (pages[style.page] ??= []).push(style);
}

for (const [page, group] of Object.entries(pages)) {
  const file = `content/biersorten/${page}/index.md`;
  if (!existsSync(file)) {
    problems.push(`${group.map((s) => s.slug).join(', ')}: "page" zeigt auf ${file}, die es nicht gibt`);
    continue;
  }
  const table = keyedTable(readBody(file));
  const checks = [
    ['Alkohol', cellSpan(table['Alkohol']), union(group.map((s) => s.alcohol))],
    ['Trinktemperatur', cellSpan(table['Trinktemperatur']), union(group.map((s) => s.temperature))]
  ];
  for (const [field, md, json] of checks) {
    if (!md) { problems.push(`${page}: Tabellenzeile "${field}" fehlt oder nennt keine Zahl`); continue; }
    if (md[0] !== json[0] || md[1] !== json[1]) {
      problems.push(`${page}: ${field} — Tabelle sagt ${fmt(md)}, beer-styles.json sagt ${fmt(json)} (${group.map((s) => s.slug).join(' + ')})`);
    }
  }
}

// Die Gegenueberstellungen tragen dieselben Werte ein drittes Mal. Sie muessen
// zur selben Quelle passen wie die Sortenseite.
for (const [page, columns] of Object.entries(SPALTEN)) {
  const file = `content/biervergleich/${page}/index.md`;
  if (!existsSync(file)) { problems.push(`${page}: Vergleichsseite fehlt, steht aber in SPALTEN`); continue; }
  const raw = readFileSync(file, 'utf8');
  for (const field of ['Alkohol', 'Trinktemperatur']) {
    const row = raw.match(new RegExp(`^\\| ${field} \\| (.*?) \\| (.*?) \\|$`, 'm'));
    if (!row) continue;
    columns.forEach((spec, index) => {
      const md = cellSpan(row[index + 1]);
      let soll;
      if (Array.isArray(spec)) {
        soll = union(spec.map((slug) => (field === 'Alkohol' ? bySlug[slug].alcohol : bySlug[slug].temperature)));
      } else {
        soll = cellSpan(keyedTable(readBody(`content/biersorten/${spec.page}/index.md`))[field]);
      }
      if (!md || !soll) return;
      if (md[0] !== soll[0] || md[1] !== soll[1]) {
        const quelle = Array.isArray(spec) ? spec.join(' + ') : `Dachseite ${spec.page}`;
        problems.push(`${page}, Spalte ${index + 1}: ${field} — Tabelle sagt ${fmt(md)}, ${quelle} sagt ${fmt(soll)}`);
      }
    });
  }
}

// Vorspann und FAQ wiederholen die Alkoholspanne im Fliesstext. Lief die
// Tabelle der Quelle nach und der Satz darueber nicht mit, widersprach die
// Seite sich selbst -- auf /biersorten/pils/ stand im Vorspann 4,5 und in der
// Tabelle zwei Zeilen tiefer 4,4. Geprueft wird hier nur, ob eine Spanne im
// Text ausserhalb der Tabellenspanne liegt; engere Angaben im Text sind in
// Ordnung, sie konkretisieren.
const PROSA = /(\d+(?:,\d+)?)\s*(?:bis|–)\s*(\d+(?:,\d+)?)\s*(?:%|Prozent)/g;

// Eine Seite darf die Spanne eines anderen Stils nennen, wenn sie ihn dabei
// benennt: "6,5 bis 9 % vol gegenueber 4,3 bis 5,6 % vol beim Hefeweizen"
// steht auf der Weizenbock-Seite zu Recht. Geprueft wird deshalb der Satz --
// nennt er einen anderen Stil, dessen hinterlegte Spanne genau passt, ist die
// Zahl nicht die eigene und gehoert nicht gegen die eigene Tabelle gehalten.
const fremdeSpannen = styles
  .filter((s) => Array.isArray(s.alcohol))
  // Auch die Sortenseite zaehlt als Name: Der Stil "weissbier" heisst im Text
  // "Hefeweizen", weil dort seine Seite liegt.
  .map((s) => ({
    namen: [s.name, s.slug, s.page].filter(Boolean).map((n) => String(n).toLowerCase()),
    span: s.alcohol
  }));

function gehoertAnderemStil(prosa, index, von, bis) {
  const anfang = Math.max(0, prosa.lastIndexOf('.', index - 1) + 1);
  const punkt = prosa.indexOf('.', index);
  const satz = prosa.slice(anfang, punkt === -1 ? prosa.length : punkt + 1).toLowerCase();
  return fremdeSpannen.some(
    (f) => f.span[0] === von && f.span[1] === bis && f.namen.some((n) => satz.includes(n))
  );
}

for (const dir of ['content/biersorten', 'content/biervergleich']) {
  for (const entry of readdirSync(dir)) {
    const file = `${dir}/${entry}/index.md`;
    if (!existsSync(file)) continue;
    const raw = readFileSync(file, 'utf8');
    const row = raw.match(/^\| Alkohol \|([^\n]*)\|$/m);
    if (!row) continue;
    // Eine Vergleichsseite hat zwei Spalten, und beide gelten. Geprueft
    // wurde bisher nur die erste: Auf sechs Seiten hatte der Fliesstext
    // eine Ziffer aus der anderen Spalte uebernommen -- "Pils liegt meist
    // bei 4,3 bis 5,5 % vol" war Altbiers Spanne -- und blieb unbemerkt,
    // weil der Wert innerhalb der ersten Spalte lag.
    const spalten = row[1]
      .split('|')
      .map((zelle) => cellSpan(zelle))
      .filter(Boolean);
    if (!spalten.length) continue;
    const prosa = raw.split('\n').filter((zeile) => !zeile.startsWith('|')).join('\n');
    for (const hit of prosa.matchAll(PROSA)) {
      const von = Number(hit[1].replace(',', '.'));
      const bis = Number(hit[2].replace(',', '.'));
      // Ueber 15 % ist keine Alkoholangabe mehr, sondern Stammwuerze o. ae.
      if (bis > 15) continue;
      if (spalten.some((s) => von >= s[0] && bis <= s[1])) continue;
      if (gehoertAnderemStil(prosa, hit.index, von, bis)) continue;
      const gezeigt = spalten.map((s) => fmt(s)).join(' bzw. ');
      problems.push(`${entry}: Fliesstext nennt ${hit[1]}–${hit[2]} %, die Tabelle derselben Seite ${gezeigt}`);
    }
  }
}

// Auf einer Vergleichsseite stehen zwei gueltige Alkoholspannen nebeneinander.
// Die Spannenpruefung oben kann deshalb nichts ausrichten: Traegt der Satz
// ueber Stil B versehentlich den Wert von Stil A, liegt dieser Wert ja
// innerhalb einer gueltigen Spalte. Auf sechs Seiten war genau das passiert,
// drei davon veroeffentlicht -- "Pils liegt meist bei 4,3 bis 5,5 % vol" war
// Altbiers Spanne. Geprueft wird deshalb das Paar aus genanntem Stil und
// Wert. Ueber den Namen geht das nicht zuverlaessig -- Prosa schreibt mal
// "Export", mal "Exportbier" -- also ueber die Vollstaendigkeit: Der
// Abschnitt "Was ist staerker?" beantwortet genau diese Frage und muss
// deshalb beide Spalten nennen. Genau das war der Fehler: Dort stand
// zweimal derselbe Wert, und die Spanne des zweiten Stils fehlte ganz.
{
  for (const entry of readdirSync('content/biervergleich')) {
    const datei = `content/biervergleich/${entry}/index.md`;
    if (!existsSync(datei)) continue;
    const raw = readFileSync(datei, 'utf8');
    const kopf = raw.match(/^\| Merkmal \| ([^|]+)\| ([^|]+)\|$/m);
    const zeile = raw.match(/^\| Alkohol \| ([^|]+)\| ([^|]+)\|$/m);
    const abschnitt = raw.match(/\n## Was ist stärker\?\n([\s\S]*?)(?=\n## )/);
    if (!kopf || !zeile || !abschnitt) continue;

    const namen = [kopf[1].trim(), kopf[2].trim()];
    const spalten = [cellSpan(zeile[1]), cellSpan(zeile[2])];
    const genannt = [...abschnitt[1].matchAll(PROSA)].map((h) => [
      Number(h[1].replace(',', '.')),
      Number(h[2].replace(',', '.'))
    ]);

    spalten.forEach((spalte, i) => {
      if (!spalte) return;
      if (genannt.some(([von, bis]) => von === spalte[0] && bis === spalte[1])) return;
      // Eine Zelle kann zwei Spannen fuehren -- "Pale Ale haeufig 4,5 bis
      // 6,2 % vol, IPA oft 5,5 bis 7,5 %". Nennt der Text sie einzeln, ist
      // die Spalte ebenso abgedeckt, sobald beide Enden erreicht sind.
      const innen = genannt.filter(([von, bis]) => von >= spalte[0] && bis <= spalte[1]);
      if (innen.length && Math.min(...innen.map((s) => s[0])) === spalte[0] && Math.max(...innen.map((s) => s[1])) === spalte[1]) return;
      problems.push(
        `${entry}: "Was ist stärker?" nennt die Spanne von ${namen[i]} (${fmt(spalte)}) nicht` +
          (genannt.length ? `, sondern ${genannt.map((s) => fmt(s)).join(' und ')}` : '')
      );
    });
  }
}

// Die Uebersichtstabelle auf /biersorten/ fuehrt eine eigene Alkoholspalte --
// die fuenfte Stelle, an der dieselbe Zahl steht. Fuenfzehn ihrer 29 Zeilen
// widersprachen der jeweiligen Sortenseite, teils deutlich: Hefeweizen stand
// dort mit 4,8 statt 4,3 % vol, Weizenbock mit 7,5 statt 9 % vol Obergrenze.
// Der Hub ist eine Live-Seite mit hoher Prioritaet, also gilt auch fuer ihn
// die Sortenseite als Quelle.
let hubZeilen = 0;
{
  const hub = readFileSync('content/biersorten/index.md', 'utf8');
  for (const zeile of hub.split('\n')) {
    const row = zeile.match(/^\| \[[^\]]+\]\(\/biersorten\/([a-z-]+)\/\) \|[^|]*\|([^|]*)\|/);
    if (!row) continue;
    const [, slug, spalte] = row;
    const datei = `content/biersorten/${slug}/index.md`;
    if (!existsSync(datei)) {
      problems.push(`/biersorten/ verlinkt ${slug}, aber die Seite fehlt`);
      continue;
    }
    const zelle = readFileSync(datei, 'utf8').match(/^\| Alkohol \|([^|]*)\|/m);
    if (!zelle) continue;
    hubZeilen += 1;
    const imHub = cellSpan(spalte);
    const aufDerSeite = cellSpan(zelle[1]);
    if (!imHub || !aufDerSeite) continue;
    if (imHub[0] !== aufDerSeite[0] || imHub[1] !== aufDerSeite[1]) {
      problems.push(
        `/biersorten/, Zeile ${slug}: Alkohol — Uebersicht sagt ${fmt(imHub)}, die Sortenseite ${fmt(aufDerSeite)}`
      );
    }
  }
}

// Ein Stil darf nur an einer Sortenseite haengen, sonst gaebe es wieder zwei
// Stellen, die ihn beschreiben.
const claimed = {};
for (const style of styles) {
  if (!style.page) continue;
  if (claimed[style.slug]) problems.push(`${style.slug}: von "${claimed[style.slug]}" und "${style.page}" beansprucht`);
  claimed[style.slug] = style.page;
}

// Dachseiten beschreiben keinen einzelnen Stil, sondern eine Gruppe. Sie sind
// hier aufgezaehlt, damit eine Sortenseite nicht aus Versehen ungeprueft
// bleibt: Jede neue Seite ohne Stil faellt auf.
const DACHSEITEN = new Set(['lagerbier', 'weizenbier', 'radler-biermischgetraenke']);
for (const dir of readdirSync('content/biersorten')) {
  if (!existsSync(`content/biersorten/${dir}/index.md`)) continue;
  if (pages[dir] || DACHSEITEN.has(dir)) continue;
  problems.push(`${dir}: keine Sortenseite eines Stils und nicht als Dachseite eingetragen — die Werte dort pruefst du niemand`);
}

const ohne = styles.filter((s) => !s.page).map((s) => s.slug);
if (problems.length) {
  console.error(`${problems.length} Abweichung(en) zwischen Sortenseite und beer-styles.json:`);
  problems.forEach((row) => console.error(`  ${row}`));
  process.exit(1);
}
console.log(`${Object.keys(pages).length} Sortenseiten und ${Object.keys(SPALTEN).length} Vergleichsseiten gegen beer-styles.json geprueft: Alkohol und Trinktemperatur stimmen ueberein.`);
// Das Bierkompendium ist noindex. Ein Stil, der nur dort steht, existiert fuer
// die Suche nicht -- deshalb wird die Zahl gemeldet, solange sie nicht null ist.
if (ohne.length) {
  console.log(`${ohne.length} Stile ohne eigene Sortenseite (nur im Bierkompendium, das noindex ist): ${ohne.join(', ')}`);
} else {
  console.log('Jeder Stil aus beer-styles.json hat eine eigene Sortenseite.');
}
console.log(`${hubZeilen} Zeilen der Uebersicht auf /biersorten/ gegen die jeweilige Sortenseite geprueft.`);
console.log(`${DACHSEITEN.size} Dachseiten ohne einzelnen Stil: ${[...DACHSEITEN].join(', ')}`);
