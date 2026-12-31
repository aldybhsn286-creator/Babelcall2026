import { getLanguage } from '../shared/types';

export interface LocaleStrings {
  chats: string;
  updates: string;
  friends: string;
  games: string;
  calls: string;
  searchPlaceholder: string;
  all: string;
  unread: string;
  favorites: string;
  missed: string;
  completed: string;
  video: string;
  audio: string;
  settings: string;
  typing: string;
  online: string;
  callRejected: string;
  deletedForMe: string;
  noStories: string;
}

const AR_STRINGS: LocaleStrings = {
  chats: 'الدردشات',
  updates: 'التحديثات',
  friends: 'الأصدقاء',
  games: 'الألعاب',
  calls: 'المكالمات',
  searchPlaceholder: 'ابحث بالاسم أو الحرف الأول أو @username',
  all: 'الكل',
  unread: 'غير مقروءة',
  favorites: 'المفضلة',
  missed: 'فائتة',
  completed: 'مكتملة',
  video: 'فيديو',
  audio: 'صوت',
  settings: 'الإعدادات',
  typing: 'يكتب الآن...',
  online: 'متصل الآن',
  callRejected: 'تم رفض المكالمة',
  deletedForMe: 'تم حذف الرسالة لديك فقط',
  noStories: 'لا توجد حالات نشطة حالياً — أضف حالتك من الكاميرا',
};

const TR_STRINGS: LocaleStrings = {
  chats: 'Sohbetler',
  updates: 'Durumlar',
  friends: 'Arkadaşlar',
  games: 'Oyunlar',
  calls: 'Aramalar',
  searchPlaceholder: 'İsim, ilk harf veya @username ile ara',
  all: 'Tümü',
  unread: 'Okunmamış',
  favorites: 'Favoriler',
  missed: 'Cevapsız',
  completed: 'Tamamlandı',
  video: 'Video',
  audio: 'Sesli',
  settings: 'Ayarlar',
  typing: 'yazıyor...',
  online: 'çevrimiçi',
  callRejected: 'Arama reddedildi',
  deletedForMe: 'Mesaj yalnızca sizin için silindi',
  noStories: 'Henüz aktif durum yok — kameradan ekleyin',
};

const EN_STRINGS: LocaleStrings = {
  chats: 'Chats',
  updates: 'Updates',
  friends: 'Friends',
  games: 'Games',
  calls: 'Calls',
  searchPlaceholder: 'Search name, letter, or @username',
  all: 'All',
  unread: 'Unread',
  favorites: 'Favorites',
  missed: 'Missed',
  completed: 'Completed',
  video: 'Video',
  audio: 'Audio',
  settings: 'Settings',
  typing: 'typing...',
  online: 'online',
  callRejected: 'Call declined',
  deletedForMe: 'Message deleted for you',
  noStories: 'No active stories yet — add yours from the camera',
};

const LOCALE_MAP: Record<string, LocaleStrings> = {
  ar: AR_STRINGS,
  tr: TR_STRINGS,
  en: EN_STRINGS,
};

export function detectInitialLocale(): string {
  return 'ar';
}

export function getLocaleStrings(langCode: string): LocaleStrings {
  const code = (langCode || 'ar').toLowerCase().split(/[-_]/)[0];
  return LOCALE_MAP[code] || AR_STRINGS;
}

export function applyDocumentLocale(langCode: string): void {
  if (typeof document === 'undefined') return;
  const info = getLanguage(langCode);
  document.documentElement.lang = info.code;
  document.documentElement.dir = info.dir;
}
