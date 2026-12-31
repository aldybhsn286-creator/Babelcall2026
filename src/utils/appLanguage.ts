export interface AppLanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  dir: 'ltr' | 'rtl';
}

export const APP_LANGUAGE_STORAGE_KEY = 'hummi.appUiLanguage.v3';
export const RTL_LANG_CODES = new Set([
  'ar',
  'ur',
  'fa',
  'he',
  'ps',
  'sd',
  'ku',
  'ckb',
  'dv',
  'ug',
  'yi',
  'syr',
]);

export const WORLD_APP_LANGUAGES: AppLanguageOption[] = [
  { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' },
  { code: 'en', label: 'English', nativeLabel: 'English', dir: 'ltr' },
  { code: 'fr', label: 'French', nativeLabel: 'Français', dir: 'ltr' },
  { code: 'es', label: 'Spanish', nativeLabel: 'Español', dir: 'ltr' },
  { code: 'de', label: 'German', nativeLabel: 'Deutsch', dir: 'ltr' },
  { code: 'it', label: 'Italian', nativeLabel: 'Italiano', dir: 'ltr' },
  { code: 'pt', label: 'Portuguese', nativeLabel: 'Português', dir: 'ltr' },
  { code: 'tr', label: 'Turkish', nativeLabel: 'Türkçe', dir: 'ltr' },
  { code: 'ru', label: 'Russian', nativeLabel: 'Русский', dir: 'ltr' },
  { code: 'uk', label: 'Ukrainian', nativeLabel: 'Українська', dir: 'ltr' },
  { code: 'pl', label: 'Polish', nativeLabel: 'Polski', dir: 'ltr' },
  { code: 'nl', label: 'Dutch', nativeLabel: 'Nederlands', dir: 'ltr' },
  { code: 'sv', label: 'Swedish', nativeLabel: 'Svenska', dir: 'ltr' },
  { code: 'no', label: 'Norwegian', nativeLabel: 'Norsk', dir: 'ltr' },
  { code: 'da', label: 'Danish', nativeLabel: 'Dansk', dir: 'ltr' },
  { code: 'fi', label: 'Finnish', nativeLabel: 'Suomi', dir: 'ltr' },
  { code: 'el', label: 'Greek', nativeLabel: 'Ελληνικά', dir: 'ltr' },
  { code: 'cs', label: 'Czech', nativeLabel: 'Čeština', dir: 'ltr' },
  { code: 'ro', label: 'Romanian', nativeLabel: 'Română', dir: 'ltr' },
  { code: 'hu', label: 'Hungarian', nativeLabel: 'Magyar', dir: 'ltr' },
  { code: 'bg', label: 'Bulgarian', nativeLabel: 'Български', dir: 'ltr' },
  { code: 'sr', label: 'Serbian', nativeLabel: 'Српски', dir: 'ltr' },
  { code: 'hr', label: 'Croatian', nativeLabel: 'Hrvatski', dir: 'ltr' },
  { code: 'sk', label: 'Slovak', nativeLabel: 'Slovenčina', dir: 'ltr' },
  { code: 'fa', label: 'Persian', nativeLabel: 'فارسی', dir: 'rtl' },
  { code: 'ur', label: 'Urdu', nativeLabel: 'اردو', dir: 'rtl' },
  { code: 'he', label: 'Hebrew', nativeLabel: 'עברית', dir: 'rtl' },
  { code: 'ku', label: 'Kurdish', nativeLabel: 'کوردی', dir: 'rtl' },
  { code: 'ps', label: 'Pashto', nativeLabel: 'پښتو', dir: 'rtl' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी', dir: 'ltr' },
  { code: 'bn', label: 'Bengali', nativeLabel: 'বাংলা', dir: 'ltr' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்', dir: 'ltr' },
  { code: 'te', label: 'Telugu', nativeLabel: 'తెలుగు', dir: 'ltr' },
  { code: 'ml', label: 'Malayalam', nativeLabel: 'മലയാളം', dir: 'ltr' },
  { code: 'zh', label: 'Chinese (Simplified)', nativeLabel: '中文 (简体)', dir: 'ltr' },
  { code: 'zh-tw', label: 'Chinese (Traditional)', nativeLabel: '中文 (繁體)', dir: 'ltr' },
  { code: 'ja', label: 'Japanese', nativeLabel: '日本語', dir: 'ltr' },
  { code: 'ko', label: 'Korean', nativeLabel: '한국어', dir: 'ltr' },
  { code: 'th', label: 'Thai', nativeLabel: 'ไทย', dir: 'ltr' },
  { code: 'vi', label: 'Vietnamese', nativeLabel: 'Tiếng Việt', dir: 'ltr' },
  { code: 'id', label: 'Indonesian', nativeLabel: 'Bahasa Indonesia', dir: 'ltr' },
  { code: 'ms', label: 'Malay', nativeLabel: 'Bahasa Melayu', dir: 'ltr' },
  { code: 'tl', label: 'Filipino / Tagalog', nativeLabel: 'Filipino', dir: 'ltr' },
  { code: 'sw', label: 'Swahili', nativeLabel: 'Kiswahili', dir: 'ltr' },
  { code: 'am', label: 'Amharic', nativeLabel: 'አማርኛ', dir: 'ltr' },
  { code: 'ha', label: 'Hausa', nativeLabel: 'Hausa', dir: 'ltr' },
  { code: 'yo', label: 'Yoruba', nativeLabel: 'Yorùbá', dir: 'ltr' },
  { code: 'zu', label: 'Zulu', nativeLabel: 'isiZulu', dir: 'ltr' },
  { code: 'az', label: 'Azerbaijani', nativeLabel: 'Azərbaycan', dir: 'ltr' },
  { code: 'ka', label: 'Georgian', nativeLabel: 'ქართული', dir: 'ltr' },
  { code: 'hy', label: 'Armenian', nativeLabel: 'Հայերեն', dir: 'ltr' },
  { code: 'kk', label: 'Kazakh', nativeLabel: 'Қазақشا', dir: 'ltr' },
  { code: 'uz', label: 'Uzbek', nativeLabel: 'Oʻzbekcha', dir: 'ltr' },
  { code: 'sq', label: 'Albanian', nativeLabel: 'Shqip', dir: 'ltr' },
  { code: 'ca', label: 'Catalan', nativeLabel: 'Català', dir: 'ltr' },
];

export const DEFAULT_APP_LANGUAGE: AppLanguageOption = WORLD_APP_LANGUAGES[0]; // Arabic

export function resolveAppLanguage(rawCodeOrName: string): AppLanguageOption {
  const cleaned = (rawCodeOrName || '').trim();
  if (!cleaned) return DEFAULT_APP_LANGUAGE;
  const lower = cleaned.toLowerCase();

  const exact = WORLD_APP_LANGUAGES.find(
    (l) =>
      l.code.toLowerCase() === lower ||
      l.label.toLowerCase() === lower ||
      l.nativeLabel.toLowerCase() === lower
  );
  if (exact) return exact;

  const base = lower.split(/[-_]/)[0];
  const byBase = WORLD_APP_LANGUAGES.find((l) => l.code.toLowerCase() === base);
  if (byBase) return byBase;

  const isRtl =
    RTL_LANG_CODES.has(base) ||
    /arabic|urdu|persian|farsi|hebrew|kurdish|pashto|sindhi|uyghur|yiddish|عرب|فارس|اردو|عبر|كورد/i.test(
      cleaned
    );

  const safeCode = lower
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20) || 'custom';

  return {
    code: safeCode,
    label: cleaned.slice(0, 40),
    nativeLabel: cleaned.slice(0, 40),
    dir: isRtl ? 'rtl' : 'ltr',
  };
}

export function loadSavedAppLanguage(): AppLanguageOption {
  if (typeof window === 'undefined') return DEFAULT_APP_LANGUAGE;
  try {
    const raw = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    if (!raw) return DEFAULT_APP_LANGUAGE;
    const parsed = JSON.parse(raw) as Partial<AppLanguageOption>;
    if (parsed && typeof parsed.code === 'string' && parsed.code.trim()) {
      return {
        code: parsed.code.trim(),
        label: typeof parsed.label === 'string' && parsed.label.trim() ? parsed.label.trim() : parsed.code.trim(),
        nativeLabel:
          typeof parsed.nativeLabel === 'string' && parsed.nativeLabel.trim()
            ? parsed.nativeLabel.trim()
            : parsed.label || parsed.code.trim(),
        dir: parsed.dir === 'ltr' || parsed.dir === 'rtl' ? parsed.dir : resolveAppLanguage(parsed.code).dir,
      };
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_APP_LANGUAGE;
}

export function saveAppLanguage(lang: AppLanguageOption): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, JSON.stringify(lang));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyAppDocumentDirection(lang: AppLanguageOption): void {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang.code || 'ar';
  document.documentElement.dir = lang.dir || 'rtl';
  document.documentElement.setAttribute('translate', 'no');
  document.documentElement.classList.add('notranslate');
}
