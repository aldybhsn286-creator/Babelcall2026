import { AppLanguageOption } from './appLanguage';

// Built-in instant translations for core UI strings (offline-first, zero latency)
const BUILTIN_UI_DICT: Record<string, Record<string, string>> = {
  en: {
    'الدردشات': 'Chats',
    'التحديثات': 'Updates',
    'الأصدقاء': 'Friends',
    'الألعاب': 'Games',
    'صالة الألعاب': 'Games Arcade',
    'المكالمات': 'Calls',
    'الإعدادات': 'Settings',
    'الملف الشخصي': 'Profile',
    'الكل': 'All',
    'غير مقروءة': 'Unread',
    'المفضلة': 'Favorites',
    'فائتة': 'Missed',
    'مكتملة': 'Completed',
    'فيديو': 'Video',
    'صوت': 'Audio',
    'رجوع': 'Back',
    'دخول': 'Sign in',
    'حفظ': 'Save',
    'إلغاء': 'Cancel',
    'حذف': 'Delete',
    'إغلاق': 'Close',
    'نسخ': 'Copy',
    'ترجمة': 'Translate',
    'تسجيل الخروج': 'Sign out',
    'الخصوصية والأمان': 'Privacy & Security',
    'حظر، قفل التطبيق، إخفاء الظهور': 'Blocking, app lock, hide last seen',
    'إخفاء آخر ظهور ومتصل الآن': 'Hide last seen & online status',
    'عدم إظهار وقت نشاطك للجهات الأخرى': 'Hide when you were last active',
    'مؤشرات قراءة الرسائل (✓✓ حمراء)': 'Read receipts (red ✓✓)',
    'إرسال علامة القراءة الحمراء عند فتح الرسالة': 'Send red read ticks when opening messages',
    'لا توجد حسابات محظورة حالياً.': 'No blocked accounts right now.',
    'فك الحظر': 'Unblock',
    'الإشعارات والأصوات': 'Notifications & Sounds',
    'نغمات الرسائل والمكالمات': 'Message & call tones',
    'مفعّلة': 'Enabled',
    'مرفوضة من المتصفح أو الجهاز': 'Blocked by browser or device',
    'غير مدعومة على هذا المتصفح': 'Unsupported on this browser',
    'بانتظار التفعيل': 'Pending permission',
    'تفعيل إشعارات الرسائل والمكالمات الواردة': 'Enable message & call notifications',
    'لغة التطبيق': 'App Language',
    'تغيير لغة الواجهة بالكامل إلى أي لغة': 'Change the entire app language to any language',
    'لغة الترجمة والذكاء الاصطناعي': 'Translation & AI Language',
    'أتحدث لغة': 'I speak',
    'أترجم إلى': 'Translate to',
    'نبرة صوت المترجم': 'Translator voice',
    'صوت المتصل الأصلي': 'Caller original audio',
    'خفض 14%': 'Duck 14%',
    'كتم': 'Mute',
    'كامل': 'Full',
    'الأمان والتشفير التام': 'Security & Encryption',
    'المساعدة والدعم': 'Help & Support',
    'الأسئلة الشائعة وتواصل معنا': 'FAQ & contact support',
    'تواصل مباشرة مع إدارة HUMMi': 'Contact HUMMi Support',
    'عنوان الرسالة (اختياري)': 'Subject (optional)',
    'اكتب مشكلتك أو اقتراحك وسنرد عليك…': 'Describe your issue or suggestion…',
    'إرسال للإدارة': 'Send to support',
    'مشاركة رابط HUMMi مع الأصدقاء': 'Share HUMMi link with friends',
    'عرض مخطط عمل النظام (WebRTC + AI)': 'View system architecture (WebRTC + AI)',
    'حول HUMMi': 'About HUMMi',
    'تحميل وتثبيت تطبيق الأندرويد APK': 'Download & install Android APK',
    'لوحة تحكم المالك (Admin)': 'Owner Admin Dashboard',
    'اضغط لتعديل ملفك الشخصي': 'Tap to edit your profile',
    'متصل الآن': 'Online',
    'يكتب الآن...': 'typing...',
    'ابحث بالاسم أو الحرف الأول أو @username': 'Search name, letter, or @username',
    'إعدادات الشبكة وخوادم STUN / TURN': 'Network & STUN / TURN settings',
    'حظر': 'Block',
    'حذف الدردشة': 'Delete chat',
    'تغيير الخلفية': 'Change wallpaper',
    'حذف عندي': 'Delete for me',
    'حذف عند الجميع': 'Delete for everyone',
    'تم حذف هذه الرسالة': 'This message was deleted',
    'مراسلة': 'Message',
    'ملف': 'File',
    'صورة': 'Photo',
    'الموقع': 'Location',
    'كاميرا': 'Camera',
    'قبول': 'Accept',
    'رفض': 'Decline',
    'إضافة صديق': 'Add friend',
    'تم الإرسال': 'Sent',
    'جارٍ التحميل…': 'Loading…',
    'جاري التحميل…': 'Loading…',
    'ابحث عن لغة أو اكتب أي لغة…': 'Search or type any language…',
    'تطبيق هذه اللغة': 'Apply this language',
    'جاري ترجمة واجهة التطبيق…': 'Translating app interface…',
    'تم تغيير لغة التطبيق': 'App language updated',
    'الافتراضية': 'Default',
    'مخصصة': 'Custom',
    'مشفر كلياً (End-to-End)': 'End-to-End Encrypted',
    'دعوة صديق إلى التطبيق': 'Invite friend to app',
    'دعوة صديق إلى HUMMi': 'Invite a friend to HUMMi',
    'دعوة صديق عبر البريد الإلكتروني': 'Invite a friend by email',
    'دعوة صديق إلى التطبيق بالبريد الإلكتروني': 'Invite friend to app by email',
    'أرسل دعوة بالبريد الإلكتروني أو رابط مباشر للتطبيق': 'Send an email invite or direct app link',
    'دعوة': 'Invite',
    'إضافة': 'Add',
    'مشاركة': 'Share',
    'مشاركة الدعوة': 'Share invite',
    'نسخ الرابط': 'Copy link',
    'نسخ الدعوة': 'Copy invite',
    'نسخ الكود': 'Copy code',
    'تم النسخ': 'Copied',
    'رابط دعوة التطبيق': 'App invite link',
    'معرّفك الشخصي': 'Your handle',
    'نسخ المعرّف': 'Copy handle',
    'تخصيص دومين الرابط (متقدم)': 'Custom link domain (advanced)',
    'إرسال الدعوة بالإيميل الآن': 'Send email invite now',
    'إرسال دعوة بالبريد': 'Send email invite',
    'إرسال عبر البريد': 'Send via email',
    'غرف الأصدقاء': 'Friend rooms',
    'لودو (Ludo)': 'Ludo',
    'لودو (Ludo Pro)': 'Ludo Pro',
    'العب الآن': 'Play now',
    'استضافة / مع صديق': 'Host / Play with friend',
    'المزيد من الألعاب المسلية': 'More fun games',
    'إكس أو (XO)': 'Tic-Tac-Toe (XO)',
    '4 في صف': 'Connect Four',
    'الثعبان': 'Snake',
    'تحدي الذاكرة': 'Memory Match',
    'اللعب مع الأصدقاء أونلاين': 'Play online with friends',
    'استضف غرفة خاصة أو انضم بكود': 'Host a private room or join by code',
    '1. استضافة غرفة جديدة': '1. Host a new room',
    '2. الانضمام بكود غرفة صديق': '2. Join a friend room code',
    'استضافة / دعوة بالبريد الإلكتروني': 'Host / Invite by email',
    'انضمام': 'Join',
    'ابدأ المباراة': 'Start match',
    'مغادرة': 'Leave',
    'كود الغرفة': 'Room code',
    'مشاركة الرابط': 'Share link',
    'دعوة صديق عبر الدردشة': 'Invite a friend via chat',
    'بدء مكالمة أو غرفة جديدة': 'Start a new call or room',
    'مكالمة فيديو': 'Video call',
    'مكالمة صوتية': 'Audio call',
    'كاميرا + ترجمة فورية': 'Camera + live translation',
    'صوت نقي + خفض تلقائي': 'Clear audio + smart ducking',
    'كابينة المترجم الفوري (فردي)': 'Solo Interpreter Booth',
    'جرّب الترجمة الصوتية الفورية وحدك': 'Test live voice translation solo',
    'استضافة / دعوة عبر البريد الإلكتروني': 'Host / Invite via email',
    'اتصال / دعوة البريد': 'Call / Invite email',
    'انضمام لغرفة بكود الدعوة': 'Join room by invite code',
    'انضمام للمكالمة الآن': 'Join call now',
    'بحث عالمي': 'Global search',
    'الأصدقاء المحفوظون': 'Saved friends',
    'تطبيق الأندرويد APK': 'Android APK',
    'مشاركة HUMMi': 'Share HUMMi',
    'مخطط بنية النظام (Plan)': 'System Architecture (Plan)',
    'تسجيل الدخول بحساب Google': 'Sign in with Google',
    'تسجيل الدخول بجوجل': 'Sign in with Google',
    'سجّل الدخول': 'Sign in',
    'رد': 'Reply',
    'تحويل': 'Forward',
    'أُرسلت': 'Sent',
    'منضم': 'Joined',
  },
  tr: {
    'الدردشات': 'Sohbetler',
    'التحديثات': 'Durumlar',
    'الأصدقاء': 'Arkadaşlar',
    'الألعاب': 'Oyunlar',
    'صالة الألعاب': 'Oyun Salonu',
    'المكالمات': 'Aramalar',
    'الإعدادات': 'Ayarlar',
    'الملف الشخصي': 'Profil',
    'الكل': 'Tümü',
    'غير مقروءة': 'Okunmamış',
    'المفضلة': 'Favoriler',
    'فائتة': 'Cevapsız',
    'مكتملة': 'Tamamlandı',
    'فيديو': 'Video',
    'صوت': 'Sesli',
    'رجوع': 'Geri',
    'دخول': 'Giriş yap',
    'حفظ': 'Kaydet',
    'إلغاء': 'İptal',
    'حذف': 'Sil',
    'إغلاق': 'Kapat',
    'نسخ': 'Kopyala',
    'ترجمة': 'Çevir',
    'تسجيل الخروج': 'Çıkış yap',
    'الخصوصية والأمان': 'Gizlilik ve Güvenlik',
    'الإشعارات والأصوات': 'Bildirimler ve Sesler',
    'لغة التطبيق': 'Uygulama Dili',
    'تغيير لغة الواجهة بالكامل إلى أي لغة': 'Tüm uygulama arayüzünü herhangi bir dile çevir',
    'لغة الترجمة والذكاء الاصطناعي': 'Çeviri ve Yapay Zeka Dili',
    'أتحدث لغة': 'Konuştuğum dil',
    'أترجم إلى': 'Çevrilecek dil',
    'الأمان والتشفير التام': 'Güvenlik ve Şifreleme',
    'المساعدة والدعم': 'Yardım ve Destek',
    'حول HUMMi': 'HUMMi Hakkında',
    'متصل الآن': 'Çevrimiçi',
    'يكتب الآن...': 'yazıyor...',
    'حظر': 'Engelle',
    'فك الحظر': 'Engeli kaldır',
    'حذف الدردشة': 'Sohbeti sil',
    'تغيير الخلفية': 'Duvar kağıdını değiştir',
    'حذف عندي': 'Benden sil',
    'حذف عند الجميع': 'Herkesten sil',
    'قبول': 'Kabul et',
    'رفض': 'Reddet',
    'إضافة صديق': 'Arkadaş ekle',
    'مراسلة': 'Mesaj',
    'ابحث عن لغة أو اكتب أي لغة…': 'Bir dil arayın veya yazın…',
    'تطبيق هذه اللغة': 'Bu dili uygula',
    'جاري ترجمة واجهة التطبيق…': 'Uygulama arayüzü çevriliyor…',
    'تم تغيير لغة التطبيق': 'Uygulama dili güncellendi',
  },
};

const CACHE_KEY_PREFIX = 'hummi.uiCache.v1.';
const MAX_CACHE_ENTRIES_PER_LANG = 1800;
const BATCH_SIZE = 48;
const ARABIC_RE = /[\u0600-\u06FF]/;
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'NOSCRIPT', 'CODE', 'PRE', 'SVG', 'PATH']);
const ATTRS_TO_TRANSLATE = ['placeholder', 'title', 'aria-label'] as const;

type StatusListener = (translating: boolean) => void;

const originalTextMap = new WeakMap<Text, string>();
const originalAttrMap = new WeakMap<Element, Partial<Record<(typeof ATTRS_TO_TRANSLATE)[number], string>>>();
const originalDirMap = new WeakMap<Element, string>();
const translatedNodeValues = new WeakMap<Text, string>();
const memoryCaches = new Map<string, Map<string, string>>();
const pendingByLang = new Map<string, Set<string>>();
const inFlightByLang = new Map<string, Set<string>>();
const failedByLang = new Map<string, Set<string>>();

let activeLang: AppLanguageOption = { code: 'ar', label: 'Arabic', nativeLabel: 'العربية', dir: 'rtl' };
let observer: MutationObserver | null = null;
let flushTimer: number | null = null;
let rescanTimer: number | null = null;
let activeFetchCount = 0;
let applyingMutations = false;
const statusListeners = new Set<StatusListener>();

function notifyStatus() {
  const isBusy = activeFetchCount > 0;
  statusListeners.forEach((cb) => {
    try {
      cb(isBusy);
    } catch {
      // ignore listener errors
    }
  });
}

export function subscribeUiTranslationStatus(listener: StatusListener): () => void {
  statusListeners.add(listener);
  listener(activeFetchCount > 0);
  return () => {
    statusListeners.delete(listener);
  };
}

function getLangCache(code: string): Map<string, string> {
  let cache = memoryCaches.get(code);
  if (cache) return cache;

  cache = new Map<string, string>();
  const builtin = BUILTIN_UI_DICT[code];
  if (builtin) {
    Object.entries(builtin).forEach(([k, v]) => cache!.set(k, v));
  }

  if (typeof window !== 'undefined') {
    try {
      const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${code}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Record<string, string>;
        if (parsed && typeof parsed === 'object') {
          Object.entries(parsed).forEach(([k, v]) => {
            if (typeof v === 'string' && v.trim()) {
              cache!.set(k, v);
            }
          });
        }
      }
    } catch {
      // ignore corrupted cache
    }
  }
  memoryCaches.set(code, cache);
  return cache;
}

const persistTimers = new Map<string, number>();

function schedulePersistCache(code: string) {
  if (typeof window === 'undefined') return;
  const existing = persistTimers.get(code);
  if (existing) window.clearTimeout(existing);
  const timer = window.setTimeout(() => {
    persistTimers.delete(code);
    const cache = memoryCaches.get(code);
    if (!cache) return;
    try {
      const entries = Array.from(cache.entries());
      const trimmed =
        entries.length > MAX_CACHE_ENTRIES_PER_LANG
          ? entries.slice(entries.length - MAX_CACHE_ENTRIES_PER_LANG)
          : entries;
      const obj: Record<string, string> = {};
      trimmed.forEach(([k, v]) => {
        obj[k] = v;
      });
      window.localStorage.setItem(`${CACHE_KEY_PREFIX}${code}`, JSON.stringify(obj));
    } catch {
      // Ignore quota exceeded silently
    }
  }, 600);
  persistTimers.set(code, timer);
}

function shouldSkipElement(el: Element | null): boolean {
  if (!el) return true;
  let cur: Element | null = el;
  while (cur) {
    if (SKIP_TAGS.has(cur.tagName)) return true;
    if (cur.tagName === 'TEXTAREA') return true;
    if (cur.getAttribute('data-no-translate') === 'true') return true;
    if (cur.getAttribute('contenteditable') === 'true') return true;
    if (
      cur !== document.documentElement &&
      cur !== document.body &&
      (cur.getAttribute('translate') === 'no' || cur.classList?.contains('notranslate'))
    ) {
      return true;
    }
    cur = cur.parentElement;
  }
  return false;
}

function isTranslatableUiString(raw: string): boolean {
  const s = raw.trim();
  if (!s) return false;
  if (s.length > 260) return false;
  if (!ARABIC_RE.test(s)) return false;
  // Skip bare handles/URLs/emails
  if (s.startsWith('@') && !s.includes(' ')) return false;
  if (/^https?:\/\//i.test(s)) return false;
  return true;
}

function applyTranslationWithWhitespace(original: string, translated: string): string {
  const leading = original.match(/^\s*/)?.[0] ?? '';
  const trailing = original.match(/\s*$/)?.[0] ?? '';
  return `${leading}${translated}${trailing}`;
}

function translateTextNode(node: Text, lang: AppLanguageOption, cache: Map<string, string>, queue: Set<string>) {
  const parent = node.parentElement;
  if (shouldSkipElement(parent)) return;

  const currentVal = node.nodeValue ?? '';
  const prevApplied = translatedNodeValues.get(node);

  // If we haven't modified this node, or React updated it to a new value, refresh stored original
  let original = originalTextMap.get(node);
  if (original === undefined || prevApplied === undefined || currentVal !== prevApplied) {
    original = currentVal;
    originalTextMap.set(node, original);
    translatedNodeValues.delete(node);
  }

  if (lang.code === 'ar') {
    if (prevApplied !== undefined) {
      if (currentVal === prevApplied && currentVal !== original) {
        node.nodeValue = original;
      } else {
        originalTextMap.set(node, currentVal);
      }
      translatedNodeValues.delete(node);
    } else {
      originalTextMap.set(node, currentVal);
    }
    return;
  }

  if (!isTranslatableUiString(original)) return;

  const key = original.trim();
  const cached = cache.get(key);
  if (cached) {
    const nextVal = applyTranslationWithWhitespace(original, cached);
    if (node.nodeValue !== nextVal) {
      node.nodeValue = nextVal;
    }
    translatedNodeValues.set(node, nextVal);
  } else {
    const failed = failedByLang.get(lang.code);
    if (!failed?.has(key)) {
      queue.add(key);
    }
  }
}

function translateElementAttrs(el: Element, lang: AppLanguageOption, cache: Map<string, string>, queue: Set<string>) {
  // Mirror hardcoded dir="rtl" containers cleanly when user picks an LTR language (keep dir="ltr" intact for handles/codes)
  const currentDir = el.getAttribute('dir');
  if (currentDir && el.getAttribute('data-no-translate') !== 'true') {
    let origDir = originalDirMap.get(el);
    if (origDir === undefined) {
      origDir = currentDir;
      originalDirMap.set(el, origDir);
    }
    if (origDir === 'rtl' && currentDir !== lang.dir) {
      el.setAttribute('dir', lang.dir);
    }
  }

  if (shouldSkipElement(el)) return;
  if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'hidden') return;

  let stored = originalAttrMap.get(el);
  for (const attr of ATTRS_TO_TRANSLATE) {
    const current = el.getAttribute(attr);
    if (current === null) continue;

    if (!stored) {
      stored = {};
      originalAttrMap.set(el, stored);
    }
    if (stored[attr] === undefined) {
      stored[attr] = current;
    }
    const original = stored[attr]!;

    if (lang.code === 'ar') {
      if (current !== original) el.setAttribute(attr, original);
      continue;
    }

    if (!isTranslatableUiString(original)) continue;
    const key = original.trim();
    const cached = cache.get(key);
    if (cached) {
      if (current !== cached) el.setAttribute(attr, cached);
    } else {
      const failed = failedByLang.get(lang.code);
      if (!failed?.has(key)) {
        queue.add(key);
      }
    }
  }
}

function scanSubtree(root: Node, lang: AppLanguageOption) {
  if (typeof document === 'undefined') return;
  const cache = getLangCache(lang.code);
  let queue = pendingByLang.get(lang.code);
  if (!queue) {
    queue = new Set<string>();
    pendingByLang.set(lang.code, queue);
  }

  applyingMutations = true;
  try {
    if (root.nodeType === Node.TEXT_NODE) {
      translateTextNode(root as Text, lang, cache, queue);
    } else if (root.nodeType === Node.ELEMENT_NODE) {
      const el = root as Element;
      translateElementAttrs(el, lang, cache, queue);

      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
      let current: Node | null = walker.nextNode();
      while (current) {
        if (current.nodeType === Node.TEXT_NODE) {
          translateTextNode(current as Text, lang, cache, queue);
        } else if (current.nodeType === Node.ELEMENT_NODE) {
          translateElementAttrs(current as Element, lang, cache, queue);
        }
        current = walker.nextNode();
      }
    }
  } finally {
    applyingMutations = false;
  }

  if (lang.code !== 'ar' && queue.size > 0) {
    scheduleBatchFlush(lang);
  }
}

function scheduleBatchFlush(lang: AppLanguageOption) {
  if (flushTimer !== null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushPendingTranslations(lang);
  }, 80);
}

async function flushPendingTranslations(lang: AppLanguageOption) {
  if (lang.code === 'ar') return;
  const queue = pendingByLang.get(lang.code);
  if (!queue || queue.size === 0) return;

  let inFlight = inFlightByLang.get(lang.code);
  if (!inFlight) {
    inFlight = new Set<string>();
    inFlightByLang.set(lang.code, inFlight);
  }

  const batch: string[] = [];
  for (const item of Array.from(queue)) {
    queue.delete(item);
    if (inFlight.has(item)) continue;
    inFlight.add(item);
    batch.push(item);
    if (batch.length >= BATCH_SIZE) break;
  }

  if (batch.length === 0) return;

  // If more strings remain queued, schedule next chunk right away
  if (queue.size > 0) {
    scheduleBatchFlush(lang);
  }

  activeFetchCount += 1;
  notifyStatus();
  try {
    const res = await fetch('/api/translate/ui', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetLang: lang.code,
        targetName: lang.label,
        strings: batch,
      }),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }

    const data = (await res.json()) as { translations?: string[] };
    const results = Array.isArray(data?.translations) ? data.translations : [];
    const cache = getLangCache(lang.code);

    batch.forEach((src, idx) => {
      const translated = typeof results[idx] === 'string' ? results[idx].trim() : '';
      if (translated) {
        cache.set(src, translated);
      } else {
        let failed = failedByLang.get(lang.code);
        if (!failed) {
          failed = new Set<string>();
          failedByLang.set(lang.code, failed);
        }
        failed.add(src);
      }
    });

    schedulePersistCache(lang.code);

    if (activeLang.code === lang.code && typeof document !== 'undefined') {
      scanSubtree(document.body, activeLang);
    }
  } catch {
    let failed = failedByLang.get(lang.code);
    if (!failed) {
      failed = new Set<string>();
      failedByLang.set(lang.code, failed);
    }
    batch.forEach((s) => failed!.add(s));
  } finally {
    batch.forEach((s) => inFlight!.delete(s));
    activeFetchCount = Math.max(0, activeFetchCount - 1);
    notifyStatus();
  }
}

export function clearUiTranslationFailures(langCode?: string) {
  if (langCode) {
    failedByLang.delete(langCode);
  } else {
    failedByLang.clear();
  }
}

function ensureObserver() {
  if (observer || typeof document === 'undefined' || !document.body) return;

  observer = new MutationObserver((mutations) => {
    if (applyingMutations || activeLang.code === 'ar') return;
    let shouldRescan = false;
    for (const m of mutations) {
      if (m.type === 'childList' && m.addedNodes.length > 0) {
        m.addedNodes.forEach((n) => {
          scanSubtree(n, activeLang);
        });
      } else if (m.type === 'characterData' && m.target.nodeType === Node.TEXT_NODE) {
        scanSubtree(m.target, activeLang);
      } else if (m.type === 'attributes' && m.target.nodeType === Node.ELEMENT_NODE) {
        shouldRescan = true;
      }
    }
    if (shouldRescan && rescanTimer === null) {
      rescanTimer = window.setTimeout(() => {
        rescanTimer = null;
        if (activeLang.code !== 'ar' && document.body) {
          scanSubtree(document.body, activeLang);
        }
      }, 150);
    }
  });

  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['placeholder', 'title', 'aria-label'],
  });
}

export function applyUiLanguage(lang: AppLanguageOption): void {
  activeLang = lang;
  if (typeof document === 'undefined' || !document.body) return;

  document.documentElement.lang = lang.code;
  document.documentElement.dir = lang.dir;
  document.documentElement.setAttribute('translate', 'no');
  document.documentElement.classList.add('notranslate');

  if (lang.code === 'ar') {
    stopUiTranslator();
  } else {
    clearUiTranslationFailures(lang.code);
    ensureObserver();
  }

  scanSubtree(document.body, lang);
}

export function stopUiTranslator(): void {
  if (observer) {
    observer.disconnect();
    observer = null;
  }
  if (flushTimer !== null) {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (rescanTimer !== null) {
    window.clearTimeout(rescanTimer);
    rescanTimer = null;
  }
}

export function translateImmediate(arabicText: string, langCode: string): string {
  if (!langCode || langCode === 'ar') return arabicText;
  const cache = getLangCache(langCode);
  return cache.get(arabicText.trim()) || arabicText;
}
