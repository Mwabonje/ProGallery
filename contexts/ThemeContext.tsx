import React, { createContext, useContext, useEffect, useState } from 'react';

type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  isDark: boolean;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

const readPreferredTheme = (): Theme => {
  try {
    const saved = localStorage.getItem('mwabonje_theme');
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }
  } catch {
    // ignore
  }
  if (
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
  ) {
    return 'dark';
  }
  return 'light';
};

const isHydratingSsrBlog = (): boolean => {
  if (typeof document === 'undefined') return false;
  const rootEl = document.getElementById('root');
  return Boolean(
    rootEl?.getAttribute('data-ssr-blog') &&
      rootEl.firstElementChild &&
      document.getElementById('__INITIAL_BLOG_DATA__')
  );
};

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydratedSsr] = useState<boolean>(() => isHydratingSsrBlog());
  const [theme, setThemeState] = useState<Theme>(() =>
    hydratedSsr ? 'light' : readPreferredTheme()
  );
  const [needsHydrationSync, setNeedsHydrationSync] = useState<boolean>(hydratedSsr);

  useEffect(() => {
    if (needsHydrationSync) {
      setNeedsHydrationSync(false);
      setThemeState(readPreferredTheme());
      return;
    }

    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
      root.style.colorScheme = 'dark';
    } else {
      root.classList.remove('dark');
      root.style.colorScheme = 'light';
    }
    try {
      localStorage.setItem('mwabonje_theme', theme);
    } catch {
      // ignore
    }
  }, [theme, needsHydrationSync]);

  const toggleTheme = () => {
    setThemeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
  };

  return (
    <ThemeContext.Provider value={{ theme, isDark: theme === 'dark', toggleTheme, setTheme }}>
      {children}
    </ThemeContext.Provider>
  );
};

export const useTheme = (): ThemeContextType => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
};
