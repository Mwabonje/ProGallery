const PORTFOLIO_SCROLL_KEYS = [
  'portfolio_last_clicked_slug',
  'portfolio_last_clicked_id',
  'portfolio_scroll_y',
] as const;

export function clearPortfolioScrollRestoration(): void {
  try {
    for (const key of PORTFOLIO_SCROLL_KEYS) {
      sessionStorage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors in restricted browsing contexts.
  }
}

export function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function scrollToTopSmooth(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({
    top: 0,
    left: 0,
    behavior: prefersReducedMotion() ? 'instant' : 'smooth',
  });
}

export function scrollToTopInstant(): void {
  if (typeof window === 'undefined') return;
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
}

export function handleFooterHomeClick(isAlreadyOnHome: boolean): void {
  clearPortfolioScrollRestoration();
  if (isAlreadyOnHome) {
    scrollToTopSmooth();
  }
}
