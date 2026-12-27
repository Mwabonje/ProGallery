import React, { useEffect, useMemo, useRef, useState } from 'react';
import DOMPurify from 'dompurify';

interface BlogContentWithPinterestProps {
  content: string;
  postTitle: string;
  pageUrl: string;
}

interface HoveredImageState {
  src: string;
  alt: string;
  top: number;
  left: number;
  width: number;
  visible: boolean;
}

const sanitizeArticleBodyClient = (rawHtml: string): string => {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof window === 'undefined') return rawHtml;

  const usedHeadingIds = new Set<string>();
  let headingIndex = 0;

  const processElement = (node: Element) => {
    if (node.tagName === 'H1' && node.parentNode) {
      const h2 = node.ownerDocument.createElement('h2');
      while (node.firstChild) {
        h2.appendChild(node.firstChild);
      }
      for (const attr of Array.from(node.attributes)) {
        h2.setAttribute(attr.name, attr.value);
      }
      node.parentNode.replaceChild(h2, node);
      node = h2;
    }

    if (node.tagName === 'H2') {
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      if (!text) return;
      headingIndex += 1;
      const baseId =
        text
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || `section-${headingIndex}`;
      let id = node.getAttribute('id') || `article-${baseId}`;
      let suffix = 2;
      while (usedHeadingIds.has(id)) id = `article-${baseId}-${suffix++}`;
      usedHeadingIds.add(id);
      node.setAttribute('id', id);
    }
  };

  DOMPurify.addHook('afterSanitizeElements', processElement);
  try {
    return DOMPurify.sanitize(rawHtml, {
      ADD_TAGS: [
        'figure',
        'figcaption',
        'table',
        'thead',
        'tbody',
        'tfoot',
        'tr',
        'th',
        'td',
        'colgroup',
        'col',
        'caption',
      ],
      ADD_ATTR: [
        'id',
        'loading',
        'data-editorial-grid',
        'data-layout',
        'data-images',
        'data-caption',
        'target',
        'rel',
        'colspan',
        'rowspan',
        'colwidth',
      ],
    });
  } finally {
    DOMPurify.removeHook('afterSanitizeElements', processElement);
  }
};

export const BlogContentWithPinterest: React.FC<BlogContentWithPinterestProps> = ({
  content,
  postTitle,
  pageUrl,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sanitizedContent = useMemo(() => sanitizeArticleBodyClient(content), [content]);
  const [hoveredImage, setHoveredImage] = useState<HoveredImageState>({
    src: '',
    alt: '',
    top: 0,
    left: 0,
    width: 0,
    visible: false,
  });
  const hideTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleMouseEnterImg = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName.toLowerCase() === 'img') {
        const img = target as HTMLImageElement;
        const rect = img.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        if (hideTimeoutRef.current) {
          clearTimeout(hideTimeoutRef.current);
        }

        setHoveredImage({
          src: img.currentSrc || img.src,
          alt: img.alt || postTitle,
          top: rect.top - containerRect.top,
          left: rect.left - containerRect.left,
          width: rect.width,
          visible: true,
        });
      }
    };

    const handleMouseLeaveImg = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName.toLowerCase() === 'img') {
        hideTimeoutRef.current = setTimeout(() => {
          setHoveredImage(prev => ({ ...prev, visible: false }));
        }, 300);
      }
    };

    container.addEventListener('mouseover', handleMouseEnterImg);
    container.addEventListener('mouseout', handleMouseLeaveImg);

    return () => {
      container.removeEventListener('mouseover', handleMouseEnterImg);
      container.removeEventListener('mouseout', handleMouseLeaveImg);
      if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
    };
  }, [content, postTitle]);

  const handleSaveToPinterest = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const pinUrl = `https://www.pinterest.com/pin/create/button/?url=${encodeURIComponent(pageUrl)}&media=${encodeURIComponent(hoveredImage.src)}&description=${encodeURIComponent(hoveredImage.alt || postTitle)}`;
    window.open(pinUrl, '_blank', 'width=650,height=550,noopener,noreferrer');
  };

  return (
    <div ref={containerRef} className="relative w-full">
      {/* Article Content */}
      <div
        suppressHydrationWarning
        className="blog-article-prose prose prose-stone dark:prose-invert prose-lg max-w-none prose-headings:font-serif prose-headings:font-bold prose-headings:text-[#1F1714] dark:prose-headings:text-[#faf8f5] prose-p:text-[#231A16] dark:prose-p:text-[#faf8f5]/85 prose-a:text-[#0f172b] dark:prose-a:text-[#faf8f5] hover:prose-a:text-[#050505] prose-img:rounded-2xl prose-img:w-full prose-img:object-cover prose-hr:border-[#E6DFC6] dark:prose-hr:border-[#faf8f5]/15 prose-li:text-[#231A16] dark:prose-li:text-[#faf8f5]/85 prose-strong:text-[#1F1714] dark:prose-strong:text-[#faf8f5] transition-colors"
        dangerouslySetInnerHTML={{
          __html: sanitizedContent,
        }}
      />

      {/* Floating Interactive Pinterest Button on Hovered Image */}
      {hoveredImage.visible && hoveredImage.src && (
        <div
          style={{
            position: 'absolute',
            top: `${hoveredImage.top + 12}px`,
            left: `${hoveredImage.left + hoveredImage.width - 92}px`,
          }}
          onMouseEnter={() => {
            if (hideTimeoutRef.current) clearTimeout(hideTimeoutRef.current);
            setHoveredImage(prev => ({ ...prev, visible: true }));
          }}
          onMouseLeave={() => {
            setHoveredImage(prev => ({ ...prev, visible: false }));
          }}
          className="z-30 hidden pointer-events-auto animate-in fade-in zoom-in-95 duration-150 sm:block"
        >
          <button
            type="button"
            onClick={handleSaveToPinterest}
            className="px-3 py-1.5 rounded-full bg-[#0f172b] hover:bg-[#050505] text-[#faf8f5] text-[11px] font-bold flex items-center gap-1.5 shadow-lg shadow-black/25 cursor-pointer transform hover:scale-105 active:scale-95 transition-all"
            title="Save this photo to Pinterest"
          >
            <svg className="w-3.5 h-3.5 fill-current" viewBox="0 0 24 24">
              <path d="M12 0C5.373 0 0 5.372 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738.098.119.112.224.083.345-.09.375-.291 1.199-.334 1.357-.057.24-.19.291-.44.175-1.644-.766-2.671-3.169-2.671-5.102 0-4.156 3.019-7.973 8.709-7.973 4.572 0 8.125 3.259 8.125 7.614 0 4.544-2.864 8.2-6.84 8.2-1.336 0-2.591-.695-3.021-1.514l-.823 3.138c-.298 1.146-1.104 2.583-1.644 3.456C9.882 23.834 10.926 24 12 24c6.627 0 12-5.373 12-12 0-6.628-5.373-12-12-12z"/>
            </svg>
            <span>Save</span>
          </button>
        </div>
      )}
    </div>
  );
};
