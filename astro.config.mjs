import { defineConfig } from 'astro/config';
import { readFileSync } from 'node:fs';
import { unified } from '@astrojs/markdown-remark';

const manifest = JSON.parse(readFileSync(new URL('./data/url-manifest.json', import.meta.url), 'utf8'));
const published = new Set(manifest.filter((page) => page.launch_status === 'publish').map((page) => page.slug));

// Links auf noch nicht freigeschaltete Seiten.
//
// Vorher zeigten sie auf den Bereichs-Hub. Das las sich wie ein Ziel, war
// aber keins: Auf /biersorten/weizenbier/ trugen vier Eintraege der Liste
// "Passende Artikel" vier verschiedene Namen und fuehrten alle auf
// /biersorten/. Ueber die ganze Seite waren es 55 solcher Links auf 24
// Seiten. Jetzt verschwindet der Link: Steht er allein in einem
// Listenpunkt, faellt der Punkt weg, und mit der leeren Liste auch ihre
// Ueberschrift. Steht er im Fliesstext, bleibt der Text ohne Verweis.
function launchLinksOnly() {
  const istTot = (href) => {
    if (typeof href !== 'string' || !href.startsWith('/') || href.startsWith('//')) return false;
    const path = href.split('#')[0].split('?')[0];
    return Boolean(path) && !published.has(path) && !path.includes('.');
  };
  const textOf = (node) => node.type === 'text' ? node.value : (node.children ?? []).map(textOf).join('');
  const inhalt = (node) => (node.children ?? []).filter((k) => k.type === 'element' || (k.type === 'text' && k.value.trim()));
  const jeder = (tree, fn) => {
    const walk = (node) => {
      if (!Array.isArray(node?.children)) return;
      fn(node);
      node.children.forEach(walk);
    };
    walk(tree);
  };

  return (tree) => {
    // Erstens: Listenpunkte, die nur aus einem toten Link bestehen, fallen
    // ganz weg. Das muss vor dem Entlinken geschehen -- sonst steht dort kein
    // Link mehr, an dem man es erkennen koennte.
    jeder(tree, (node) => {
      if (node.type !== 'element' || !['ul', 'ol'].includes(node.tagName)) return;
      node.children = node.children.filter((kind) => {
        if (kind.type !== 'element' || kind.tagName !== 'li') return true;
        const k = inhalt(kind);
        return !(k.length === 1 && k[0].tagName === 'a' && istTot(k[0].properties?.href));
      });
    });

    // Zweitens: Was im Fliesstext uebrig bleibt, verliert den Verweis und
    // behaelt den Text.
    jeder(tree, (node) => {
      node.children = node.children.map((kind) =>
        kind.type === 'element' && kind.tagName === 'a' && istTot(kind.properties?.href)
          ? { type: 'text', value: textOf(kind) }
          : kind);
    });

    // Drittens: Eine dabei leer gewordene Liste und die Ueberschrift
    // unmittelbar davor verschwinden mit.
    jeder(tree, (node) => {
      const raus = new Set();
      node.children.forEach((kind, index) => {
        if (kind.type !== 'element' || !['ul', 'ol'].includes(kind.tagName) || inhalt(kind).length) return;
        raus.add(index);
        for (let davor = index - 1; davor >= 0; davor -= 1) {
          const vorher = node.children[davor];
          if (vorher.type === 'text' && !vorher.value.trim()) { raus.add(davor); continue; }
          if (vorher.type === 'element' && /^h[1-6]$/.test(vorher.tagName)) raus.add(davor);
          break;
        }
      });
      if (raus.size) node.children = node.children.filter((_, index) => !raus.has(index));
    });
  };
}

const figures = JSON.parse(readFileSync(new URL('./data/page-figures.json', import.meta.url), 'utf8'));

// Setzt die Uebersichtsgrafik der Seite hinter den ersten Absatz, also hinter
// das "Kurz gesagt". Davor waere sie das LCP-Element und wuerde den Text
// nach unten druecken; dahinter steht sie an der Stelle, an der die Seite
// ihre Zusammenfassung ohnehin bebildert.
// Die Zuordnung kommt aus data/page-figures.json, das scripts/generate-figures.mjs
// schreibt. Steht dort nichts, bleibt die Seite unveraendert.
function articleFigure() {
  return (tree, file) => {
    const path = file?.history?.[0] ?? file?.path ?? '';
    const match = path.replace(/\\/g, '/').match(/\/content\/(.+)\/index\.md$/);
    const slug = match ? `/${match[1]}/` : (path.endsWith('/content/index.md') ? '/' : null);
    const figure = slug ? figures[slug] : null;
    if (!figure || !Array.isArray(tree.children)) return;

    const index = tree.children.findIndex((node) => node.type === 'element' && node.tagName === 'p');
    if (index === -1) return;

    tree.children.splice(index + 1, 0, {
      type: 'element',
      tagName: 'figure',
      properties: { className: ['article-figure'] },
      children: [
        {
          type: 'element',
          tagName: 'img',
          properties: {
            src: figure.src,
            alt: figure.alt,
            width: figure.width,
            height: figure.height,
            loading: 'lazy',
            decoding: 'async'
          },
          children: []
        },
        {
          type: 'element',
          tagName: 'figcaption',
          properties: {},
          children: [{ type: 'text', value: figure.caption }]
        }
      ]
    });
  };
}

function removeMarkdownH1() {
  return (tree) => {
    const walk = (node) => {
      if (Array.isArray(node?.children)) {
        node.children = node.children.filter((child) => !(child.type === 'element' && child.tagName === 'h1'));
        node.children.forEach(walk);
      }
    };
    walk(tree);
  };
}

export default defineConfig({
  site: 'https://bierdurst.org',
  output: 'static',
  trailingSlash: 'always',
  markdown: {
    processor: unified({
      syntaxHighlight: false,
      rehypePlugins: [launchLinksOnly, removeMarkdownH1, articleFigure]
    })
  },
  build: {
    format: 'directory'
  }
});
