export interface FaqItem {
  question: string;
  answer: string;
}

function plainText(markdown: string) {
  return markdown
    // Bilder und Links auf ihren sichtbaren Text reduzieren.
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    // Ein Zeilenumbruch aus HTML trennt Woerter, jedes andere Tag nicht.
    // Vorher wurde jedes Tag durch ein Leerzeichen ersetzt, und aus
    // "<strong>moderat bis deutlich</strong>." wurde "moderat bis deutlich ."
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    // Auszeichnung am Zeilenanfang: Listenpunkt, Zitat, Ueberschrift.
    .replace(/^\s{0,3}(?:[-*+]\s+|>\s?|#{1,6}\s+)/gm, '')
    // Trennzeile einer Tabelle, danach die verbliebenen Zellenstriche.
    .replace(/^\s*\|[\s:|-]+\|\s*$/gm, ' ')
    .replace(/\|/g, ' ')
    // Betonung. Der Bindestrich bleibt stehen: "Nord- und Westdeutschland"
    // traegt einen Ergaenzungsstrich, keinen Listenpunkt. Vorher stand im
    // Schema "Nord und Westdeutschland".
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractFaqItems(body = ''): FaqItem[] {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === '## Häufige Fragen');
  if (start === -1) return [];

  const items: FaqItem[] = [];
  let question = '';
  let answer: string[] = [];

  const flush = () => {
    const cleanQuestion = plainText(question);
    const cleanAnswer = plainText(answer.join('\n'));
    if (cleanQuestion && cleanAnswer) items.push({ question: cleanQuestion, answer: cleanAnswer });
  };

  for (const line of lines.slice(start + 1)) {
    if (/^##\s+/.test(line)) break;
    if (/^###\s+/.test(line)) {
      flush();
      question = line.replace(/^###\s+/, '').trim();
      answer = [];
      continue;
    }
    if (question) answer.push(line);
  }
  flush();
  return items;
}

