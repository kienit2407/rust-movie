import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import de from "./locales/de.json";
import en from "./locales/en.json";
import es from "./locales/es.json";
import fr from "./locales/fr.json";
import hi from "./locales/hi.json";
import id from "./locales/id.json";
import ja from "./locales/ja.json";
import ko from "./locales/ko.json";
import ru from "./locales/ru.json";
import th from "./locales/th.json";
import vi from "./locales/vi.json";
import zh from "./locales/zh.json";

export type LocaleCode =
  | "vi"
  | "en"
  | "zh"
  | "ja"
  | "ko"
  | "th"
  | "id"
  | "fr"
  | "de"
  | "es"
  | "ru"
  | "hi";

export interface LocaleMeta {
  code: LocaleCode;
  label: string;
  nativeLabel: string;
  flag: string;
}

export const SUPPORTED_LOCALES: readonly LocaleMeta[] = [
  { code: "vi", label: "Vietnamese", nativeLabel: "Tiếng Việt", flag: "🇻🇳" },
  { code: "en", label: "English", nativeLabel: "English", flag: "🇬🇧" },
  { code: "zh", label: "Chinese", nativeLabel: "中文", flag: "🇨🇳" },
  { code: "ja", label: "Japanese", nativeLabel: "日本語", flag: "🇯🇵" },
  { code: "ko", label: "Korean", nativeLabel: "한국어", flag: "🇰🇷" },
  { code: "th", label: "Thai", nativeLabel: "ไทย", flag: "🇹🇭" },
  { code: "id", label: "Indonesian", nativeLabel: "Bahasa Indonesia", flag: "🇮🇩" },
  { code: "fr", label: "French", nativeLabel: "Français", flag: "🇫🇷" },
  { code: "de", label: "German", nativeLabel: "Deutsch", flag: "🇩🇪" },
  { code: "es", label: "Spanish", nativeLabel: "Español", flag: "🇪🇸" },
  { code: "ru", label: "Russian", nativeLabel: "Русский", flag: "🇷🇺" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", flag: "🇮🇳" },
] as const;

export const DEFAULT_LOCALE: LocaleCode = "vi";

/** Brand name enforced for the `appTitle` key regardless of locale files. */
const BRAND_NAME = "Rust Phim";

type LocaleDict = Record<string, string>;

const LOCALES: Record<LocaleCode, LocaleDict> = {
  vi: vi as LocaleDict,
  en: en as LocaleDict,
  zh: zh as LocaleDict,
  ja: ja as LocaleDict,
  ko: ko as LocaleDict,
  th: th as LocaleDict,
  id: id as LocaleDict,
  fr: fr as LocaleDict,
  de: de as LocaleDict,
  es: es as LocaleDict,
  ru: ru as LocaleDict,
  hi: hi as LocaleDict,
};

export type TranslationVars = Record<string, string | number>;

function interpolate(template: string, vars?: TranslationVars): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value === undefined ? match : String(value);
  });
}

/**
 * Translate `key` with fallback chain: active locale -> vi -> en -> raw key.
 * The `appTitle` key always resolves to the "Rust Phim" brand name.
 */
export function translate(locale: LocaleCode, key: string, vars?: TranslationVars): string {
  if (key === "appTitle") return BRAND_NAME;
  const raw = LOCALES[locale][key] ?? LOCALES.vi[key] ?? LOCALES.en[key] ?? key;
  return interpolate(raw, vars);
}

export interface I18nContextValue {
  locale: LocaleCode;
  setLocale: (locale: LocaleCode) => void;
  t: (key: string, vars?: TranslationVars) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export interface I18nProviderProps {
  children: ReactNode;
  initialLocale?: LocaleCode;
}

export function I18nProvider({ children, initialLocale = DEFAULT_LOCALE }: I18nProviderProps) {
  const [locale, setLocaleState] = useState<LocaleCode>(initialLocale);

  const setLocale = useCallback((next: LocaleCode) => {
    setLocaleState(next);
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }, []);

  const t = useCallback((key: string, vars?: TranslationVars) => translate(locale, key, vars), [locale]);

  const value = useMemo<I18nContextValue>(() => ({ locale, setLocale, t }), [locale, setLocale, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within an I18nProvider");
  return ctx;
}