import { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';

const ThemeContext = createContext();

const getSystemTheme = () => {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
};

const normalizeThemePref = (val) => {
  if (val === 'dark' || val === 'light' || val === 'system') return val;
  return 'light';
};

const applyConcreteThemeToDom = (concrete) => {
  document.documentElement.setAttribute('data-theme', concrete);
  document.documentElement.style.colorScheme = concrete;
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', concrete === 'dark' ? '#0B1220' : '#F1F5F9');
  }
};

export const ThemeProvider = ({ children }) => {
  // themePreference: 'light' | 'dark' | 'system'
  const [themePreference, setThemePreferenceState] = useState(() =>
    normalizeThemePref(localStorage.getItem('erp_theme'))
  );
  const [systemTheme, setSystemTheme] = useState(getSystemTheme);

  const resolvedTheme = useMemo(
    () => (themePreference === 'system' ? systemTheme : themePreference),
    [themePreference, systemTheme]
  );

  // Sync DOM attributes, colorScheme, and localStorage
  useEffect(() => {
    localStorage.setItem('erp_theme', themePreference);
    applyConcreteThemeToDom(resolvedTheme);
  }, [themePreference, resolvedTheme]);

  // Listen to OS color-scheme changes while in System Default mode
  useEffect(() => {
    if (themePreference !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e) => setSystemTheme(e.matches ? 'dark' : 'light');
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener('change', onChange);
      else mq.removeListener(onChange);
    };
  }, [themePreference]);

  const setTheme = useCallback((nextPref) => {
    setThemePreferenceState(normalizeThemePref(nextPref));
  }, []);

  const toggleTheme = useCallback(() => {
    setThemePreferenceState((prev) => {
      const current = prev === 'system' ? getSystemTheme() : prev;
      return current === 'dark' ? 'light' : 'dark';
    });
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: resolvedTheme,
        themePreference,
        setTheme,
        toggleTheme
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useTheme = () => useContext(ThemeContext);
