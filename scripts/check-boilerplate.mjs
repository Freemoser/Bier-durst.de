// Verhindert, dass ein Satz zur Vorlage wird.
//
// Die Sortenseiten entstanden aus einem Muster: 21 der 29 Seiten trugen exakt
// dieselben 209 Woerter, nur der Sortenname war ausgetauscht. Gemessen wurde
// das erst, als die Seiten schon standen. Dieser Pruefer misst es bei jedem
// Build, damit es nicht zurueckkommt -- und damit die Seiten in der
// Warteschlange nicht mit demselben Muster live gehen.
//
// Gezaehlt wird der Fliesstext, nicht das Geruest: Ueberschriften, Tabellen
// und reine Linklisten duerfen sich gleichen, denn sie tragen keine Aussage.
// Verglichen wird normalisiert -- Sortenname und Zahlen raus. Sonst gaelten
// "Pils ist herb" und "Koelsch ist herb" als verschiedene Saetze, obwohl
// genau diese Austauschbarkeit das Problem ist.
//
// Aufruf: node scripts/check-boilerplate.mjs [--report]

import { readdir, readFile } from 'node:fs/promises';

// Geprueft wird jeder Ordner fuer sich. Ein Satz auf allen Sortenseiten ist
// ein Muster, derselbe Satz auf einer Sorten- und einer Vergleichsseite kann
// ein berechtigter Querverweis sein.
//
// Angefangen hat der Pruefer bei den beiden Ordnern, in denen das Problem
// gemessen wurde: Sortenseiten 49 Prozent gleicher Text, Vergleichsseiten
// 45 Prozent. Dass er dort aufhoerte, war eine Luecke. Die Bestenlisten
// trugen dieselbe Vorlage -- 12 Saetze auf je vier Seiten, 16 Prozent des
// Fliesstextes --, nur sah niemand hin, weil der Ordner nicht in der Liste
// stand. Jetzt steht jeder Ordner mit mehr als drei Seiten darin.
const ORDNER = [
  'content/biersorten',
  'content/biervergleich',
  'content/bestenlisten',
  'content/bierregionen',
  'content/bierwissen',
  'content/oktoberfest',
  'content/bier-rechner'
];

// Ab wie vielen Seiten ein Satz als Vorlage gilt. Drei Seiten koennen
// zufaellig denselben kurzen Satz treffen; ab der vierten ist es ein Muster.
const GRENZE = 3;

// Zu kurze Saetze sind Fragmente, keine Aussagen.
const MINDESTLAENGE = 25;

// Woerter, die im Sortennamen stehen koennen, aber nichts kennzeichnen.
const FUELLWORTER = new Set(['und', 'oder', 'bier', 'biere', 'bieres']);

const report = process.argv.includes('--report');

/** Frontmatter weg, Tabellenzeilen weg. */
function koerper(raw) {
  return raw
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split('\n')
    .filter((zeile) => !/^\s*\|/.test(zeile))
    .join('\n');
}

/** Ein Listenpunkt, der nur aus einem Link besteht, traegt keinen Satz. */
const nurLink = (zeile) => /^\s*[-*+]\s*\[[^\]]+\]\([^)]*\)\s*:?\s*$/.test(zeile);

// "- **Pils:** Fisch, Meeresfruechte, Gefluegel" ist eine Tabellenzeile in
// Listenform, kein Satz. Dass dieselbe Speiseliste auf jeder Vergleichsseite
// steht, auf der Pils vorkommt, ist richtig so -- es ist Pils' Liste.
const datenzeile = (zeile) => /^\s*[-*+]\s*\*\*[^*]+:\*\*/.test(zeile);

function saetze(text) {
  const out = [];
  for (const block of text.split(/\n{2,}/)) {
    const b = block.trim();
    if (!b || /^#{1,6}\s/.test(b)) continue;
    for (const zeile of b.split('\n')) {
      if (nurLink(zeile) || datenzeile(zeile)) continue;
      const sauber = zeile
        .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
        .replace(/<[^>]+>/g, ' ')
        .replace(/[*_`]/g, '')
        .replace(/^\s*(?:[-*+]|\d+\.)\s+/, '')
        .trim();
      if (!sauber) continue;
      for (const satz of sauber.split(/(?<=[.!?:])\s+/)) {
        const t = satz.trim();
        if (t.length >= MINDESTLAENGE) out.push(t);
      }
    }
  }
  return out;
}

/** Sortenname und Zahlen heraus -- uebrig bleibt das Satzgeruest. */
function normalisieren(satz, kennungen) {
  let t = satz.toLowerCase();
  for (const k of kennungen) t = t.replaceAll(k, '#');
  return t
    .replace(/[0-9]+([.,][0-9]+)?/g, '#')
    .replace(/[^a-zäöüß#? ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

let stile = [];
try {
  const daten = JSON.parse(await readFile('data/beer-styles.json', 'utf8'));
  stile = Array.isArray(daten) ? daten : daten.styles ?? Object.values(daten);
} catch {
  /* Der Pruefer laeuft auch ohne die Datei, dann nur mit den Slug-Teilen. */
}

const dateien = [];
for (const dir of ORDNER) {
  for (const eintrag of await readdir(dir, { withFileTypes: true })) {
    if (eintrag.isDirectory()) dateien.push({ dir, slug: eintrag.name });
  }
}

const seiten = [];
for (const { dir, slug } of dateien) {
  let raw;
  try {
    raw = await readFile(`${dir}/${slug}/index.md`, 'utf8');
  } catch {
    continue;
  }
  // Alles, was diesen Stil benennt: Slug-Teile und die Namen aus den Daten.
  // Bei einer Vergleichsseite sind das die Namen beider verglichener Stile.
  const kennungen = [
    ...slug.split('-'),
    ...stile
      .filter((s) => s.page === slug || slug.includes(s.page ?? '\u0000'))
      .flatMap((s) => [s.name, s.slug].filter(Boolean))
  ]
    .map((k) => String(k).toLowerCase())
    .filter((k) => k.length >= 4 && !FUELLWORTER.has(k))
    .sort((a, b) => b.length - a.length);

  const liste = saetze(koerper(raw));
  // Die vier Fragen unter "Haeufige Fragen". Sie sind Ueberschriften und
  // damit von der Satzpruefung ausgenommen -- aber anders als eine
  // Abschnittsueberschrift wandern sie ins FAQPage-Schema und erscheinen in
  // der Suche. 116 gleich gebaute Fragen waeren dort dasselbe Problem wie
  // 209 gleiche Woerter im Text.
  const faqTeil = raw.split('## Häufige Fragen')[1]?.split('\n## ')[0] ?? '';
  const fragen = [...faqTeil.matchAll(/^### (.+)$/gm)].map((m) => m[1].trim());

  seiten.push({
    dir,
    slug,
    saetze: liste,
    norm: liste.map((s) => normalisieren(s, kennungen)),
    fragen,
    fragenNorm: fragen.map((f) => normalisieren(f, kennungen))
  });
}

// Je Satzgeruest: auf welchen Seiten desselben Ordners steht es?
const vorkommen = new Map();
for (const seite of seiten) {
  for (const n of new Set(seite.norm)) {
    const schluessel = `${seite.dir}\u0000${n}`;
    if (!vorkommen.has(schluessel)) vorkommen.set(schluessel, []);
    vorkommen.get(schluessel).push(seite.slug);
  }
}

const vorlagen = [...vorkommen.entries()]
  .filter(([, s]) => s.length > GRENZE)
  .sort((a, b) => b[1].length - a[1].length);

const beispiel = (schluessel) => {
  const [dir, norm] = schluessel.split('\u0000');
  const s = seiten.find((p) => p.dir === dir && p.norm.includes(norm));
  return s.saetze[s.norm.indexOf(norm)];
};

// Dieselbe Rechnung fuer die FAQ-Fragen. Die Grenze liegt hoeher als beim
// Fliesstext: "Ist X bitter?" ist die Frage, die zu mehreren Stilen wirklich
// gestellt wird, und eine erzwungene Umformulierung waere schlechter als die
// Wiederholung. Ab der fuenften gleichen Frage ist es wieder eine Vorlage.
const FRAGEN_GRENZE = 4;
const fragenVorkommen = new Map();
for (const seite of seiten) {
  for (const n of new Set(seite.fragenNorm)) {
    const schluessel = `${seite.dir}\u0000${n}`;
    if (!fragenVorkommen.has(schluessel)) fragenVorkommen.set(schluessel, []);
    fragenVorkommen.get(schluessel).push(seite.slug);
  }
}
const fragenVorlagen = [...fragenVorkommen.entries()]
  .filter(([, s]) => s.length > FRAGEN_GRENZE)
  .sort((a, b) => b[1].length - a[1].length);

const frageBeispiel = (schluessel) => {
  const [dir, norm] = schluessel.split('\u0000');
  const s = seiten.find((p) => p.dir === dir && p.fragenNorm.includes(norm));
  return s.fragen[s.fragenNorm.indexOf(norm)];
};

if (report) {
  const woerter = (s) => s.split(/\s+/).filter(Boolean).length;
  const betroffen = new Set(vorlagen.map(([n]) => n));
  console.log(`Seite                          Saetze  davon Vorlage   Woerter in Vorlagen`);
  const zeilen = seiten
    .map((p) => {
      const treffer = p.norm.filter((n) => betroffen.has(n));
      const w = p.saetze.filter((_, i) => betroffen.has(p.norm[i])).reduce((a, s) => a + woerter(s), 0);
      const gesamt = p.saetze.reduce((a, s) => a + woerter(s), 0);
      return { slug: p.slug, n: p.saetze.length, t: treffer.length, w, gesamt };
    })
    .sort((a, b) => b.w - a.w);
  for (const z of zeilen) {
    console.log(
      `${z.slug.padEnd(30)} ${String(z.n).padStart(5)}  ${String(z.t).padStart(12)}   ${String(z.w).padStart(5)} von ${z.gesamt}`
    );
  }
  console.log();
}

const fragenGesamt = seiten.reduce((n, s) => n + s.fragen.length, 0);
const fragenGerueste = new Set(seiten.flatMap((s) => s.fragenNorm)).size;

if (!vorlagen.length && !fragenVorlagen.length) {
  console.log(
    `Textbausteine: keine. Kein Satz steht auf mehr als ${GRENZE} der ${seiten.length} geprueften Seiten.`
  );
  console.log(
    `FAQ-Fragen: ${fragenGesamt} auf ${seiten.length} Seiten, ${fragenGerueste} verschieden formuliert.`
  );
  process.exit(0);
}

if (vorlagen.length) {
  console.error(
    `\nTextbausteine: ${vorlagen.length} Satz/Saetze stehen auf mehr als ${GRENZE} Seiten desselben Ordners.\n`
  );
  for (const [norm, slugs] of vorlagen) {
    console.error(`  ${String(slugs.length).padStart(2)} Seiten: "${beispiel(norm).slice(0, 120)}"`);
    console.error(`            ${slugs.join(', ')}\n`);
  }
}

if (fragenVorlagen.length) {
  console.error(
    `\nGleich gebaute FAQ-Fragen: ${fragenVorlagen.length} stehen auf mehr als ${FRAGEN_GRENZE} von ${seiten.length} Seiten.\n`
  );
  for (const [norm, slugs] of fragenVorlagen) {
    console.error(`  ${String(slugs.length).padStart(2)} Seiten: "${frageBeispiel(norm)}"`);
    console.error(`            ${slugs.join(', ')}\n`);
  }
  console.error(
    'Diese Fragen landen im FAQPage-Schema und erscheinen in der Suche.\n' +
      'Eine Frage, die fuer jeden Stil dieselbe ist, sagt ueber den Stil nichts.\n'
  );
}

console.error(
  'Ein Satz, der auf vielen gleichartigen Seiten steht, gehoert auf eine eigene Seite,\n' +
    'die von ihnen verlinkt wird -- nicht als Kopie auf jede davon.\n'
);
process.exit(1);
