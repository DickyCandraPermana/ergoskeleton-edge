import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

export type SiluetTheme = "light" | "dark";

interface ThemeContextValue {
  theme: SiluetTheme;
  setTheme: (next: SiluetTheme) => void;
  toggleTheme: () => void;
}

const STORAGE_KEY = "siluet_theme";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readStoredTheme(): SiluetTheme {
  if (typeof window === "undefined") return "light";
  try {
    const val = window.localStorage.getItem(STORAGE_KEY);
    if (val === "dark" || val === "light") return val;
  } catch {
    // Ignore storage access errors
  }
  return "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<SiluetTheme>(readStoredTheme);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute("content", theme === "dark" ? "#0C100F" : "#F6F4EF");
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const setTheme = useCallback((next: SiluetTheme) => {
    setThemeState(next);
  }, []);

  const toggleTheme = useCallback(() => {
    setThemeState((prev) => (prev === "light" ? "dark" : "light"));
  }, []);

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error("useTheme must be used inside ThemeProvider");
  }
  return ctx;
}
