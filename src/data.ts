export const VISUALS = ['identity', 'poster', 'packaging', 'editorial'] as const;
export type Visual = typeof VISUALS[number];
// Content saved before the graphic design covers used these ids; they map onto the new artwork.
const LEGACY_VISUALS: Record<string, Visual> = { orbit: 'identity', folio: 'editorial', form: 'poster', atlas: 'packaging' };

/** Each passes 4.5:1 under white text (buttons, contact panel) and 3:1 as display type on the dark ground. */
export const ACCENTS = [
  { name: 'Cobalt', value: '#1458dd' },
  { name: 'Vermilion', value: '#c8341a' },
  { name: 'Magenta', value: '#c2185b' },
  { name: 'Violet', value: '#7b3fd6' },
  { name: 'Forest', value: '#0f7a55' },
] as const;

export const LINKS = ['behance', 'dribbble', 'instagram', 'linkedin'] as const;
export type LinkKey = typeof LINKS[number];
export const LINK_LABELS: Record<LinkKey, string> = { behance: 'Behance', dribbble: 'Dribbble', instagram: 'Instagram', linkedin: 'LinkedIn' };

export type Project = { id: string; title: string; category: string; year: string; description: string; url: string; visual: Visual; image: string; imageAlt: string; gallery: GalleryImage[] };
/** alt describes the image for screen readers; empty falls back to "<title>, image n". */
export type GalleryImage = { src: string; alt: string };
export type Service = { title: string; text: string };
export type Content = {
  name: string; role: string; intro: string; about: string; email: string; headline: string;
  availability: string; accent: string; services: Service[]; links: Record<LinkKey, string>; projects: Project[];
};

export const initialContent: Content = {
  name: 'Reham', role: 'Graphic designer', headline: 'Ideas, made visible.',
  intro: 'I design identities, print and packaging that people remember. Bold type, considered colour, and a system behind every mark.',
  about: 'I believe a good brand is felt before it is read. From the first sketch to the final file, I build visual identities, posters and packaging with a clear idea at the centre and craft in every detail.',
  email: 'hello@example.com',
  availability: 'Available for new projects',
  accent: ACCENTS[0].value,
  services: [
    { title: 'Brand identity', text: 'Logos, type and colour systems, and guidelines that keep a brand consistent everywhere it appears.' },
    { title: 'Print & editorial', text: 'Posters, books and magazines built on a precise grid with typography that sets the tone.' },
    { title: 'Packaging & illustration', text: 'Packs that stand out on the shelf and illustrations that give a brand its own voice.' },
  ],
  links: { behance: '', dribbble: '', instagram: '', linkedin: '' },
  projects: [
    { id: 'bloom', title: 'Bloom & Co.', category: 'Branding', year: '2026', description: 'A concept identity for a neighbourhood florist. A hand-drawn monogram, a warm palette and stationery that feels like a bouquet.', url: '', visual: 'identity', image: '', imageAlt: '', gallery: [] },
    { id: 'night', title: 'Night Index', category: 'Print', year: '2026', description: 'A typographic poster series for an imagined late-night film season. Oversized letterforms set against a strict grid.', url: '', visual: 'poster', image: '', imageAlt: '', gallery: [] },
    { id: 'salt', title: 'Saltwater', category: 'Packaging', year: '2025', description: 'Packaging concept for a small-batch sea salt. Tide-line illustrations and a label system that scales across the range.', url: '', visual: 'packaging', image: '', imageAlt: '', gallery: [] },
    { id: 'margins', title: 'Margins', category: 'Editorial', year: '2025', description: 'An editorial concept for an independent arts quarterly. Generous white space and expressive headlines give each story room.', url: '', visual: 'editorial', image: '', imageAlt: '', gallery: [] },
  ],
};
export const STORAGE_KEY = 'reham-portfolio-v1';

const isString = (v: unknown) => typeof v === 'string';
/** Validates content from storage or Supabase. Fields added later are optional here and filled in by withDefaults. */
export function isContent(value: unknown): value is Content {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  const optionalString = (x: unknown) => x === undefined || isString(x);
  return ['name', 'role', 'intro', 'about', 'email', 'headline'].every(k => isString(v[k]))
    && optionalString(v.availability) && optionalString(v.accent)
    && (v.services === undefined || (Array.isArray(v.services) && v.services.every(s => s && isString(s.title) && isString(s.text))))
    && (v.links === undefined || (typeof v.links === 'object' && v.links !== null && Object.values(v.links).every(isString)))
    && Array.isArray(v.projects) && v.projects.every(p => p && ['id', 'title', 'category', 'year', 'description', 'url'].every(k => isString(p[k]))
      && (VISUALS.includes(p.visual) || Object.hasOwn(LEGACY_VISUALS, p.visual)) && optionalString(p.image) && optionalString(p.imageAlt)
      && (p.gallery === undefined || (Array.isArray(p.gallery) && p.gallery.every(isGalleryEntry))));
}
// Plain strings are gallery entries saved before alt text existed.
const isGalleryEntry = (g: unknown) => isString(g) || (!!g && typeof g === 'object' && isString((g as GalleryImage).src) && isString((g as GalleryImage).alt));

/** Fills fields that older saved content doesn't have, maps old cover ids, and drops an accent outside the palette. */
export function withDefaults(c: Content): Content {
  return {
    ...c,
    availability: c.availability ?? initialContent.availability,
    accent: ACCENTS.some(a => a.value === c.accent) ? c.accent : initialContent.accent,
    services: c.services ?? initialContent.services,
    links: { ...initialContent.links, ...c.links },
    projects: c.projects.map(p => ({ ...p, image: p.image ?? '', imageAlt: p.imageAlt ?? '', gallery: (p.gallery ?? []).map(g => typeof g === 'string' ? { src: g, alt: '' } : g), visual: Object.hasOwn(LEGACY_VISUALS, p.visual) ? LEGACY_VISUALS[p.visual] : p.visual })),
  };
}

export function safeUrl(url: string) { try { const u = new URL(url); return ['https:', 'http:'].includes(u.protocol) ? u.href : undefined; } catch { return undefined; } }
/** Image sources: http(s) URLs, or the data URLs the local demo stores for uploaded images. Only for <img src>, never links. */
export function safeImage(src: string) { return /^data:image\/(png|jpeg|webp|gif|avif);base64,/.test(src) ? src : safeUrl(src); }

/** Sets the accent for the whole page. Values come from ACCENTS only, so this never writes arbitrary CSS. */
export function applyAccent(accent: string) {
  document.documentElement.style.setProperty('--blue', ACCENTS.some(a => a.value === accent) ? accent : initialContent.accent);
}
