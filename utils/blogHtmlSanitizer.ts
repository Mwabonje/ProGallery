import xss from "xss";
import type * as XssModule from "xss";

const xssApi = xss as unknown as typeof XssModule;
const {
  FilterXSS,
  parseTag,
  parseAttr,
  friendlyAttrValue,
  escapeAttrValue,
  safeAttrValue,
} = xssApi;

const DANGEROUS_BODY_TAGS = new Set([
  "script",
  "style",
  "noscript",
  "iframe",
  "object",
  "embed",
  "svg",
  "math",
  "template",
]);

const ALLOWED_WHITE_LIST: Record<string, string[]> = {
  p: ["class"],
  br: [],
  hr: ["class"],
  h1: ["id", "class"],
  h2: ["id", "class"],
  h3: ["id", "class"],
  h4: ["id", "class"],
  h5: ["id", "class"],
  h6: ["id", "class"],
  strong: ["class"],
  b: ["class"],
  em: ["class"],
  i: ["class"],
  u: ["class"],
  s: ["class"],
  blockquote: ["cite", "class"],
  pre: ["class"],
  code: ["class"],
  ul: ["class"],
  ol: ["class", "start"],
  li: ["class"],
  small: ["class"],
  sub: [],
  sup: [],
  mark: ["class"],
  a: ["href", "target", "rel", "title", "class"],
  img: ["src", "alt", "title", "width", "height", "loading", "decoding", "class"],
  figure: ["class", "data-editorial-grid", "data-layout", "data-images", "data-caption"],
  figcaption: ["class"],
  div: ["class", "data-editorial-grid", "data-layout", "data-images", "data-caption"],
  span: ["class", "style"],
  table: ["class"],
  thead: ["class"],
  tbody: ["class"],
  tfoot: ["class"],
  tr: ["class"],
  th: ["class", "colspan", "rowspan", "colwidth", "scope"],
  td: ["class", "colspan", "rowspan", "colwidth"],
  colgroup: [],
  col: ["span", "width", "colwidth", "style"],
  caption: ["class"],
};

const SAFE_CSS_WHITELIST: Record<string, boolean> = {
  "font-family": true,
  "min-width": true,
  width: true,
  "text-align": true,
};

const isSafeHrefUrl = (rawValue: string): string | null => {
  const clean = friendlyAttrValue(rawValue).trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    lower.startsWith("mailto:") ||
    lower.startsWith("tel:") ||
    clean === "#" ||
    clean.startsWith("#") ||
    clean.startsWith("/") ||
    clean.startsWith("./") ||
    clean.startsWith("../")
  ) {
    // Ensure relative paths do not smuggle a colon scheme before the first slash/query/fragment
    if (clean.startsWith("/") && clean.startsWith("//")) {
      return null;
    }
    return clean;
  }
  return null;
};

const isSafeImgSrcUrl = (rawValue: string): string | null => {
  const clean = friendlyAttrValue(rawValue).trim();
  if (!clean) return null;
  const lower = clean.toLowerCase();
  if (
    lower.startsWith("https://") ||
    lower.startsWith("http://") ||
    (clean.startsWith("/") && !clean.startsWith("//")) ||
    clean.startsWith("./") ||
    clean.startsWith("../")
  ) {
    return clean;
  }
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(clean)) {
    return clean;
  }
  return null;
};

const stripDangerousTagBodies = (rawHtml: string): string => {
  const stack: string[] = [];

  return parseTag(
    rawHtml,
    (_sourcePosition, _position, tag, html, isClosing) => {
      const lowerTag = tag.toLowerCase();
      const isSelfClosing = !isClosing && /\/\s*>$/.test(html);

      if (stack.length > 0) {
        if (isClosing) {
          const idx = stack.lastIndexOf(lowerTag);
          if (idx !== -1) {
            stack.splice(idx);
          }
        } else if (DANGEROUS_BODY_TAGS.has(lowerTag) && !isSelfClosing) {
          stack.push(lowerTag);
        }
        return "";
      }

      if (DANGEROUS_BODY_TAGS.has(lowerTag)) {
        if (!isClosing && !isSelfClosing) {
          stack.push(lowerTag);
        }
        return "";
      }

      return html;
    },
    (text) => (stack.length > 0 ? "" : text)
  );
};

const normalizeBodyHeadingsAndLinks = (sanitizedHtml: string): string => {
  return parseTag(
    sanitizedHtml,
    (_sourcePosition, _position, tag, html, isClosing) => {
      const lowerTag = tag.toLowerCase();

      if (lowerTag === "h1") {
        if (isClosing) return "</h2>";
        return "<h2" + html.slice(3);
      }

      if (lowerTag === "a" && !isClosing) {
        let hasBlankTarget = false;
        let hasRel = false;
        const attrsOutput: string[] = [];
        parseAttr(html.slice(2, -1).trim(), (name, value) => {
          const lowerName = name.toLowerCase();
          if (lowerName === "target" && value.toLowerCase() === "_blank") {
            hasBlankTarget = true;
          }
          if (lowerName === "rel") {
            hasRel = true;
          }
          attrsOutput.push(`${name}="${value}"`);
          return "";
        });
        if (hasBlankTarget && !hasRel) {
          attrsOutput.push(`rel="noopener noreferrer"`);
        }
        return attrsOutput.length > 0 ? `<a ${attrsOutput.join(" ")}>` : "<a>";
      }

      return html;
    },
    (text) => text
  );
};

let blogCssFilterRef: any = null;

const blogXssFilter = new FilterXSS({
  stripIgnoreTag: true,
  allowCommentTag: false,
  whiteList: ALLOWED_WHITE_LIST,
  css: {
    whiteList: SAFE_CSS_WHITELIST,
  },
  onTagAttr: (tag, name, value, isWhiteAttr) => {
    if (!isWhiteAttr) {
      return "";
    }

    const lowerTag = tag.toLowerCase();
    const lowerName = name.toLowerCase();

    if (lowerName === "href") {
      const safeHref = isSafeHrefUrl(value);
      if (!safeHref) return "";
      return `href="${escapeAttrValue(safeHref)}"`;
    }

    if (lowerName === "src" || lowerName === "cite") {
      const safeSrc = lowerTag === "img" ? isSafeImgSrcUrl(value) : isSafeHrefUrl(value);
      if (!safeSrc) return "";
      return `${lowerName}="${escapeAttrValue(safeSrc)}"`;
    }

    if (lowerName === "target") {
      const cleanTarget = friendlyAttrValue(value).trim().toLowerCase();
      if (["_blank", "_self", "_parent", "_top"].includes(cleanTarget)) {
        return `target="${cleanTarget}"`;
      }
      return "";
    }

    if (lowerName === "rel") {
      const safeTokens = friendlyAttrValue(value)
        .split(/\s+/)
        .map((t) => t.trim().toLowerCase())
        .filter((t) => ["noopener", "noreferrer", "nofollow", "ugc", "sponsored"].includes(t));
      if (safeTokens.length === 0) return "";
      return `rel="${Array.from(new Set(safeTokens)).join(" ")}"`;
    }

    if (lowerName === "style") {
      const cleanStyle = safeAttrValue(tag, name, value, blogCssFilterRef);
      if (!cleanStyle || !cleanStyle.trim()) return "";
      return `style="${cleanStyle}"`;
    }

    if (lowerName === "alt" && value === "") {
      return `alt=""`;
    }

    const safeVal = safeAttrValue(tag, name, value, blogCssFilterRef);
    if (!safeVal) {
      return "";
    }
    return `${lowerName}="${safeVal}"`;
  },
});

blogCssFilterRef = (blogXssFilter as any).cssFilter;

/**
 * Sanitizes rich blog HTML in Edge / Node runtimes using a tokenizer-based
 * allowlist HTML & CSS sanitizer (never regex-only sanitization).
 */
export const sanitizeBlogHtmlForEdge = (rawHtml?: string | null): string => {
  if (!rawHtml || typeof rawHtml !== "string") return "";
  const withoutDangerousBodies = stripDangerousTagBodies(rawHtml);
  const sanitized = blogXssFilter.process(withoutDangerousBodies);
  return normalizeBodyHeadingsAndLinks(sanitized);
};
