import DOMPurify from 'dompurify';

const ALLOWED_TAGS = [
  'p',
  'h2',
  'h3',
  'h4',
  'strong',
  'b',
  'em',
  'i',
  'u',
  'a',
  'ul',
  'ol',
  'li',
  'blockquote',
  'br',
  'hr',
  'span',
];

const SAFE_ALIGNMENTS = new Set(['left', 'center', 'right', 'justify']);

const isSafeHref = (href: string): boolean => {
  const trimmed = (href || '').trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/') || trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed, 'https://mwabonje.co.ke');
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
};

export const escapeHtmlText = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Converts legacy plain-text descriptions into clean `<p>` paragraphs while
 * leaving existing HTML untouched.
 */
export const normalizeEditorialHtml = (raw?: string | null): string => {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  // Already contains block/inline HTML tags
  if (/<(p|h[1-6]|div|ul|ol|li|blockquote|br|strong|em|a|hr)\b/i.test(trimmed)) {
    return trimmed;
  }

  return trimmed
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtmlText(para).replace(/\n/g, '<br>')}</p>`)
    .join('');
};

/**
 * Returns true only if the editorial HTML/text contains real visible characters
 * (prevents empty `<p></p>` or `<p><br></p>` from showing empty sections).
 */
export const hasEditorialContent = (raw?: string | null): boolean => {
  if (!raw || typeof raw !== 'string') return false;
  const stripped = raw
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u200B/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return stripped.length > 0;
};

/**
 * Strictly sanitizes rich-text HTML authored in the admin dashboard before
 * rendering on public project pages. Blocks scripts, handlers, unsafe URLs,
 * and arbitrary inline styles (allowing only safe text-align values).
 */
export const sanitizeEditorialHtml = (raw?: string | null): string => {
  const normalized = normalizeEditorialHtml(raw);
  if (!normalized) return '';
  if (typeof window === 'undefined') {
    return escapeHtmlText(normalized.replace(/<[^>]*>/g, ' '));
  }

  const hook = (node: Node) => {
    if (!node || node.nodeType !== 1) return;
    const el = node as Element;

    if (el.tagName === 'H1' && el.parentNode) {
      const h2 = el.ownerDocument.createElement('h2');
      while (el.firstChild) h2.appendChild(el.firstChild);
      const align = (el as HTMLElement).style?.textAlign;
      if (align && SAFE_ALIGNMENTS.has(align)) {
        h2.setAttribute('style', `text-align: ${align}`);
      }
      el.parentNode.replaceChild(h2, el);
      return;
    }

    if (el.tagName === 'A') {
      const href = el.getAttribute('href') || '';
      if (!isSafeHref(href)) {
        el.removeAttribute('href');
        el.removeAttribute('target');
        el.removeAttribute('rel');
      } else if (/^https?:\/\//i.test(href)) {
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      } else {
        el.removeAttribute('target');
        el.removeAttribute('rel');
      }
    }

    if (typeof el.hasAttribute === 'function' && el.hasAttribute('style')) {
      const rawStyle = el.getAttribute('style') || '';
      const match = rawStyle.match(/text-align\s*:\s*(left|center|right|justify)/i);
      if (match && SAFE_ALIGNMENTS.has(match[1].toLowerCase())) {
        el.setAttribute('style', `text-align: ${match[1].toLowerCase()}`);
      } else {
        el.removeAttribute('style');
      }
    }
  };

  DOMPurify.addHook('afterSanitizeElements', hook);
  try {
    return DOMPurify.sanitize(normalized, {
      ALLOWED_TAGS,
      ALLOWED_ATTR: ['href', 'target', 'rel', 'style'],
      ALLOW_DATA_ATTR: false,
      ALLOW_UNKNOWN_PROTOCOLS: false,
    });
  } finally {
    DOMPurify.removeHook('afterSanitizeElements', hook);
  }
};

export const sanitizeSafeUrl = (url?: string | null): string => {
  if (!url) return '';
  const trimmed = url.trim();
  return isSafeHref(trimmed) ? trimmed : '';
};

export const stripHtmlToPlainText = (raw?: string | null): string => {
  if (!raw) return '';
  return raw
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/(p|h[1-6]|li|blockquote)>/gi, ' ')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim();
};
