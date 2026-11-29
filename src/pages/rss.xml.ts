import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import manifest from '../../data/url-manifest.json';
import pageDates from '../../data/page-dates.json';

export async function GET(context: { site?: URL }) {
  const launchSlugs = new Set(manifest.filter((page) => page.launch_status === 'publish').map((page) => page.slug));
  const entries = await getCollection('pages', ({ data }) => launchSlugs.has(data.slug) && data.index && data.slug !== '/');

  // Dasselbe Datum wie das sichtbare "Aktualisiert am", dateModified und die
  // Sitemap. Der Feed las vorher nur das Frontmatter und wusste deshalb nichts
  // von Aenderungen, die aus der Git-Historie oder einer neuen Abbildung
  // kommen -- alle 75 Eintraege nannten ein aelteres Datum als die Seite
  // selbst, auf die sie zeigen.
  const stand = (slug: string, fallback: Date) => {
    const modified = (pageDates as Record<string, { modified?: string }>)[slug]?.modified;
    return modified ? new Date(`${modified}T00:00:00Z`) : fallback;
  };

  return rss({
    title: 'BierDurst.org – neue und aktualisierte Inhalte',
    description: 'Aktualisierte Artikel über Biersorten, Bierwissen, Rechner, Bierregionen und das Oktoberfest.',
    site: context.site ?? new URL('https://bierdurst.org'),
    items: entries
      .map(({ data }) => ({
        title: data.title,
        description: data.meta_description,
        link: data.slug,
        pubDate: stand(data.slug, data.last_updated)
      }))
      .sort((a, b) => b.pubDate.valueOf() - a.pubDate.valueOf()),
    customData: '<language>de-DE</language>'
  });
}

