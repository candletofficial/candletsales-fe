export const SITE_ORIGIN = 'https://candlet.shop';
export const SITE_NAME = 'Candlet Shop';
export const DEFAULT_SOCIAL_IMAGE = `${SITE_ORIGIN}/og-brand-v1.png`;

const upsertMeta = (attribute, key, content) => {
  let element = document.head.querySelector(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement('meta');
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute('content', content);
};

const absoluteUrl = (value, fallback = DEFAULT_SOCIAL_IMAGE) => {
  if (!value) return fallback;
  try {
    return new URL(value, SITE_ORIGIN).toString();
  } catch {
    return fallback;
  }
};

export const seoText = (value, maximumLength = 160) => {
  const text = String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= maximumLength) return text;
  return `${text.slice(0, maximumLength - 1).trimEnd()}…`;
};

export const applySeo = ({
  title,
  description,
  path = window.location.pathname,
  canonicalPath = path,
  image = DEFAULT_SOCIAL_IMAGE,
  type = 'website',
  robots = 'index, follow, max-image-preview:large',
  structuredData = [],
}) => {
  const canonicalUrl = absoluteUrl(canonicalPath, SITE_ORIGIN);
  const socialImage = absoluteUrl(image);
  const cleanDescription = seoText(description);

  document.title = title;
  upsertMeta('name', 'description', cleanDescription);
  upsertMeta('name', 'robots', robots);
  upsertMeta('name', 'googlebot', robots);

  let canonical = document.head.querySelector('link[rel="canonical"]');
  if (!canonical) {
    canonical = document.createElement('link');
    canonical.setAttribute('rel', 'canonical');
    document.head.appendChild(canonical);
  }
  canonical.setAttribute('href', canonicalUrl);

  upsertMeta('property', 'og:locale', 'vi_VN');
  upsertMeta('property', 'og:type', type);
  upsertMeta('property', 'og:site_name', SITE_NAME);
  upsertMeta('property', 'og:title', title);
  upsertMeta('property', 'og:description', cleanDescription);
  upsertMeta('property', 'og:url', canonicalUrl);
  upsertMeta('property', 'og:image', socialImage);
  upsertMeta('property', 'og:image:alt', title);

  upsertMeta('name', 'twitter:card', 'summary_large_image');
  upsertMeta('name', 'twitter:title', title);
  upsertMeta('name', 'twitter:description', cleanDescription);
  upsertMeta('name', 'twitter:image', socialImage);

  document.querySelectorAll('script[data-candlet-seo="true"]').forEach((element) => element.remove());
  const entries = Array.isArray(structuredData) ? structuredData : [structuredData];
  entries.filter(Boolean).forEach((entry) => {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.dataset.candletSeo = 'true';
    script.textContent = JSON.stringify(entry).replace(/</g, '\\u003c');
    document.head.appendChild(script);
  });
};
