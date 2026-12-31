import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Ban,
  Bell,
  Camera,
  Check,
  ChevronDown,
  Copy,
  Download,
  Globe,
  HelpCircle,
  Info,
  Languages,
  Laptop,
  Layers,
  Loader2,
  Lock,
  LogOut,
  MoreVertical,
  Search,
  Send,
  Shield,
  ShieldAlert,
  Share2,
  Smartphone,
} from 'lucide-react';
import {
  BlockedUserRecord,
  CloudUserProfile,
  HUMMI_ADMIN_EMAIL,
  listBlockedUsers,
  submitSupportTicket,
  unblockUserAccount,
} from '../lib/userService';
import {
  DuckMode,
  getLanguage,
  PRESET_VOICES,
  PresetVoice,
  SUPPORTED_LANGUAGES,
  UserProfile,
} from '../shared/types';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { copyTextToClipboard } from '../utils/share';
import { resolveAvatarUrl } from '../utils/avatarPresets';
import { loadLocalProfileExtras, saveLocalProfileExtras } from '../utils/chatStorage';
import {
  getNotificationPermissionState,
  openNativeAppNotificationSettings,
  requestNotificationPermission,
} from '../utils/notifications';
import { useAppLanguage } from '../contexts/AppLanguageContext';
import { useScreenGuard } from '../contexts/ScreenGuardContext';
import { getApkDownloadUrl } from '../config/appConfig';
import {
  AppLanguageOption,
  resolveAppLanguage,
  WORLD_APP_LANGUAGES,
} from '../utils/appLanguage';

type ExpandedSection = 'none' | 'appLanguage' | 'privacy' | 'notifications' | 'language' | 'security' | 'help' | 'about';

interface WhatsAppSettingsViewProps {
  profile: UserProfile;
  account: CloudUserProfile | null;
  accountEmail?: string | null;
  onBack: () => void;
  onOpenProfileModal: () => void;
  onOpenMyProfile?: () => void;
  onOpenNetworkSettings: () => void;
  onOpenAppMenu: () => void;
  onOpenShareModal: () => void;
  onOpenBlueprint: () => void;
  onOpenPeopleSearch: () => void;
  onOpenAdminDashboard?: () => void;
  onUpdateProfile: (next: UserProfile) => void;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onToast: (message: string) => void;
}

export function WhatsAppSettingsView({
  profile,
  account,
  accountEmail,
  onBack,
  onOpenProfileModal,
  onOpenMyProfile,
  onOpenNetworkSettings,
  onOpenAppMenu,
  onOpenShareModal,
  onOpenBlueprint,
  onOpenAdminDashboard,
  onUpdateProfile,
  onSignInGoogle,
  onSignOut,
  onToast,
}: WhatsAppSettingsViewProps) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [expanded, setExpanded] = useState<ExpandedSection>('none');
  const [copiedHandle, setCopiedHandle] = useState(false);
  const [hideLastSeen, setHideLastSeen] = useState<boolean>(() => loadLocalProfileExtras().hideLastSeen);
  const [readReceipts, setReadReceipts] = useState<boolean>(() => loadLocalProfileExtras().readReceipts);
  const [notifPermission, setNotifPermission] = useState(() => getNotificationPermissionState());
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [blockedLoading, setBlockedLoading] = useState(false);
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [langQuery, setLangQuery] = useState('');
  const { appLanguage, isTranslatingUi, setAppLanguage } = useAppLanguage();
  const {
    blockScreenshots,
    watermarkEnabled,
    setBlockScreenshots,
    setWatermarkEnabled,
  } = useScreenGuard();

  const normalizedLangQuery = langQuery.trim().toLowerCase();
  const filteredAppLanguages = normalizedLangQuery
    ? WORLD_APP_LANGUAGES.filter(
        (l) =>
          l.label.toLowerCase().includes(normalizedLangQuery) ||
          l.nativeLabel.toLowerCase().includes(normalizedLangQuery) ||
          l.code.toLowerCase().includes(normalizedLangQuery)
      )
    : WORLD_APP_LANGUAGES;

  const hasExactLangMatch =
    !normalizedLangQuery ||
    WORLD_APP_LANGUAGES.some(
      (l) =>
        l.label.toLowerCase() === normalizedLangQuery ||
        l.nativeLabel.toLowerCase() === normalizedLangQuery ||
        l.code.toLowerCase() === normalizedLangQuery
    );

  const handleSelectAppLanguage = (lang: AppLanguageOption | string) => {
    const resolved = typeof lang === 'string' ? resolveAppLanguage(lang) : lang;
    setAppLanguage(resolved);
    setLangQuery('');
    onToast(
      resolved.code === 'ar'
        ? 'تم تغيير لغة التطبيق إلى العربية'
        : `تم تغيير لغة التطبيق إلى ${resolved.nativeLabel}`
    );
  };

  const isOwnerAdmin =
    Boolean(onOpenAdminDashboard) &&
    (accountEmail || '').toLowerCase() === HUMMI_ADMIN_EMAIL.toLowerCase();

  const srcInfo = getLanguage(profile.language);
  const tgtInfo = getLanguage(profile.targetLanguage);
  const displayName = account?.displayName || profile.name || 'مستخدم HUMMi';
  const resolvedPhoto = resolveAvatarUrl(account?.photoURL);

  useEffect(() => {
    setAvatarFailed(false);
  }, [resolvedPhoto]);

  useEffect(() => {
    if (expanded === 'privacy' && account) {
      setBlockedLoading(true);
      void listBlockedUsers(account.uid)
        .then((list) => setBlockedUsers(list))
        .catch(() => {})
        .finally(() => setBlockedLoading(false));
    }
    if (expanded === 'notifications') {
      setNotifPermission(getNotificationPermissionState());
    }
  }, [expanded, account]);

  const handleUnblock = async (blockedUid: string, name: string) => {
    if (!account) return;
    try {
      await unblockUserAccount(account.uid, blockedUid);
      setBlockedUsers((prev) => prev.filter((u) => u.blockedUid !== blockedUid));
      onToast(`تم إلغاء حظر ${name}`);
    } catch {
      onToast('تعذر إلغاء الحظر حالياً.');
    }
  };

  const handleSendSupport = async () => {
    if (!account) {
      onToast('سجّل الدخول أولاً للتواصل مع الدعم الفني.');
      return;
    }
    const msg = supportMessage.trim();
    if (!msg) {
      onToast('اكتب رسالتك أولاً.');
      return;
    }
    setSupportSending(true);
    try {
      await submitSupportTicket({
        senderUid: account.uid,
        senderName: account.displayName,
        senderUsername: account.username,
        subject: supportSubject.trim() || 'طلب دعم فني HUMMi',
        message: msg,
      });
      setSupportSubject('');
      setSupportMessage('');
      onToast('تم إرسال رسالتك إلى فريق الدعم ✓');
    } catch {
      onToast('تعذر إرسال الرسالة حالياً. حاول مرة أخرى لاحقاً.');
    } finally {
      setSupportSending(false);
    }
  };

  const toggleSection = (section: ExpandedSection) => {
    setExpanded((prev) => (prev === section ? 'none' : section));
  };

  const handleCopyHandle = async () => {
    if (!account) return;
    const ok = await copyTextToClipboard(account.username);
    if (ok) {
      setCopiedHandle(true);
      onToast(`تم نسخ المعرّف: @${account.username}`);
      window.setTimeout(() => setCopiedHandle(false), 1800);
    }
  };

  return (
    <div dir={appLanguage.dir} className="min-h-full bg-[#0B141A] text-ink pb-24 lg:pb-10">
      {/* Matching Top App Header */}
      <header className="sticky top-0 z-20 flex items-center justify-between px-4 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0F1C24] border-b border-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full hover:bg-white/10 text-ink flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <span className="text-[21px] font-bold tracking-tight text-[#25D366] whitespace-nowrap">
            HUMMi
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={onOpenMyProfile ?? onOpenProfileModal}
            className="w-9 h-9 rounded-full overflow-hidden bg-surface-subtle ring-1 ring-[#00A884]/50 flex items-center justify-center shrink-0 cursor-pointer"
            aria-label="الملف الشخصي"
          >
            {resolvedPhoto && !avatarFailed ? (
              <img
                src={resolvedPhoto}
                alt={displayName}
                referrerPolicy="no-referrer"
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className="text-xs font-bold text-[#25D366]">
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => onBack()}
            className="w-9 h-9 rounded-full hover:bg-white/10 text-ink-muted flex items-center justify-center cursor-pointer"
            aria-label="الكاميرا"
            tabIndex={-1}
          >
            <Camera className="w-4 h-4 opacity-0 pointer-events-none" />
          </button>
          <button
            type="button"
            onClick={() => toggleSection('about')}
            className="w-9 h-9 rounded-full hover:bg-white/10 text-ink-muted flex items-center justify-center cursor-pointer"
            aria-label="خيارات"
          >
            <MoreVertical className="w-5 h-5" />
          </button>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 pt-5 space-y-4">
        {/* Top Profile Summary Card (Exact reference style) */}
        <div className="w-full rounded-2xl bg-[#182329] border border-white/5 px-5 py-4 flex items-center gap-4 shadow-lg">
          <button
            type="button"
            onClick={onOpenMyProfile ?? onOpenProfileModal}
            className="w-16 h-16 rounded-full overflow-hidden bg-[#223039] ring-2 ring-[#00A884]/70 flex items-center justify-center shrink-0 cursor-pointer active:scale-95 transition-transform"
              aria-label="فتح الملف الشخصي"
            >
              {resolvedPhoto && !avatarFailed ? (
                <img
                  src={resolvedPhoto}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xl font-bold text-[#25D366]">
                  {displayName.slice(0, 1).toUpperCase()}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenMyProfile ?? onOpenProfileModal}
              className="min-w-0 flex-1 text-right cursor-pointer"
            >
              <p dir="auto" data-no-translate="true" className="text-xl font-bold text-ink truncate">
                {displayName}
              </p>
              {account ? (
                <p dir="ltr" data-no-translate="true" className="text-sm font-medium text-[#25D366] text-right truncate mt-0.5">
                  @{account.username}
                </p>
              ) : (
                <p className="text-xs text-[#25D366] mt-0.5">اضغط لتعديل ملفك الشخصي</p>
              )}
            </button>

            {account ? (
              <button
                type="button"
                onClick={() => void handleCopyHandle()}
                className="w-9 h-9 rounded-full bg-white/5 hover:bg-white/10 text-ink-muted hover:text-[#25D366] flex items-center justify-center shrink-0 cursor-pointer"
                title="نسخ المعرّف"
                aria-label="نسخ المعرّف"
              >
                {copiedHandle ? <Check className="w-4 h-4 text-[#25D366]" /> : <Copy className="w-4 h-4" />}
              </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="px-3 h-8 rounded-full bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-xs font-bold shrink-0 cursor-pointer"
            >
              دخول
            </button>
          )}
        </div>

        {/* Grouped Dark Vertical Card List (Exact 6 rows from reference screenshot) */}
        <div className="rounded-2xl bg-[#182329] border border-white/5 divide-y divide-white/5 overflow-hidden shadow-lg">
          {/* 1. Privacy & Security */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('privacy')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Lock className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">الخصوصية والأمان</p>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  منع لقطات الشاشة، قائمة الحظر، آخر ظهور
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'privacy' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'privacy' && (
              <div className="px-5 pb-4 pt-2 bg-[#121B21]/70 space-y-3 border-t border-white/5">
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">إخفاء آخر ظهور وحالة الاتصال</p>
                    <p className="text-[11px] text-ink-muted">عدم إظهار وقت نشاطك للآخرين</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={hideLastSeen}
                    onChange={async (e) => {
                      const nextVal = e.target.checked;
                      setHideLastSeen(nextVal);
                      saveLocalProfileExtras({ hideLastSeen: nextVal });
                      if (account) {
                        try {
                          await updateDoc(doc(db, 'users', account.uid), {
                            lastSeen: Date.now(),
                            hideLastSeen: nextVal,
                            updatedAt: serverTimestamp(),
                          });
                        } catch {
                          // Non-critical cloud sync error
                        }
                      }
                      onToast(nextVal ? 'تم إخفاء آخر ظهور وحالة الاتصال' : 'حالة الاتصال ظاهرة للآخرين');
                    }}
                    className="w-5 h-5 accent-[#00A884] rounded cursor-pointer shrink-0"
                  />
                </label>

                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink">مؤشرات قراءة الرسائل (✓✓ حمراء)</p>
                    <p className="text-[11px] text-ink-muted">إرسال علامة القراءة الحمراء عند فتح الرسائل</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={readReceipts}
                    onChange={(e) => {
                      const nextVal = e.target.checked;
                      setReadReceipts(nextVal);
                      saveLocalProfileExtras({ readReceipts: nextVal });
                      onToast(nextVal ? 'تم تفعيل مؤشرات القراءة' : 'تم إيقاف مؤشرات القراءة');
                    }}
                    className="w-5 h-5 accent-[#00A884] rounded cursor-pointer shrink-0"
                  />
                </label>

                <div className="pt-3 border-t border-white/5 space-y-3">
                  <label className="flex items-center justify-between gap-3 cursor-pointer">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-ink flex items-center gap-1.5">
                        <Shield className="w-3.5 h-3.5 text-[#25D366] shrink-0" />
                        <span>منع لقطات الشاشة وحماية الصور</span>
                      </p>
                      <p className="text-[11px] text-ink-muted leading-relaxed mt-0.5">
                        يمنع التصوير والتسجيل نهائياً داخل تطبيق أندرويد (FLAG_SECURE)، ويخفي الشات والصور الشخصية تلقائياً عند محاولة التصوير أو مغادرة الشاشة.
                      </p>
                    </div>
                    <input
                      type="checkbox"
                      checked={blockScreenshots}
                      onChange={(e) => {
                        const nextVal = e.target.checked;
                        setBlockScreenshots(nextVal);
                        onToast(
                          nextVal
                            ? 'تم تفعيل حماية الشاشة ومنع التصوير'
                            : 'تم إيقاف منع لقطات الشاشة'
                        );
                      }}
                      className="w-5 h-5 accent-[#00A884] rounded cursor-pointer shrink-0"
                    />
                  </label>

                  {blockScreenshots && (
                    <label className="flex items-center justify-between gap-3 cursor-pointer pr-2 border-r-2 border-[#00A884]/40">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-ink">علامة مائية شفافة على الصور والحالات</p>
                        <p className="text-[11px] text-ink-muted">
                          تُظهر معرّفك والتاريخ بشكل خفيف لمنع التصوير بكاميرا أخرى.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={watermarkEnabled}
                        onChange={(e) => {
                          const nextVal = e.target.checked;
                          setWatermarkEnabled(nextVal);
                          onToast(nextVal ? 'تم تفعيل العلامة المائية' : 'تم إيقاف العلامة المائية');
                        }}
                        className="w-4 h-4 accent-[#00A884] rounded cursor-pointer shrink-0"
                      />
                    </label>
                  )}

                  <p className="text-[10.5px] text-ink-muted/90 bg-[#182329] border border-white/5 rounded-xl px-3 py-2 leading-relaxed">
                    ملاحظة: في تطبيق أندرويد (APK) يتم منع لقطات الشاشة وتسجيل الفيديو بالكامل على مستوى النظام، أما في المتصفحات فيتم استخدام التعتيم التلقائي وحجب الاختصارات والعلامة المائية لأن المتصفح لا يملك قفل نظام للقطات الشاشة.
                  </p>
                </div>

                {/* Blocked Accounts Sub-Section */}
                <div className="pt-3 border-t border-white/5 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-ink">
                    <Ban className="w-3.5 h-3.5 text-red-400" />
                    <span>الحسابات المحظورة ({blockedUsers.length})</span>
                  </div>
                  {!account ? (
                    <p className="text-[11px] text-ink-muted">سجّل الدخول لعرض الحسابات المحظورة.</p>
                  ) : blockedLoading ? (
                    <p className="text-[11px] text-ink-muted">جاري التحميل…</p>
                  ) : blockedUsers.length === 0 ? (
                    <p className="text-[11px] text-ink-muted">لا توجد حسابات محظورة حالياً.</p>
                  ) : (
                    <div className="space-y-1.5">
                      {blockedUsers.map((b) => (
                        <div
                          key={b.blockedUid}
                          className="px-3 py-2 rounded-xl bg-[#182329] border border-white/5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p dir="auto" className="font-semibold text-ink truncate">
                              {b.displayName}
                            </p>
                            {b.username && (
                              <p dir="ltr" className="text-[10px] text-ink-muted font-mono text-right truncate">
                                @{b.username}
                              </p>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleUnblock(b.blockedUid, b.displayName)}
                            className="px-2.5 py-1 rounded-lg bg-[#00A884]/15 text-[#25D366] text-[11px] font-semibold cursor-pointer shrink-0 hover:bg-[#00A884]/25"
                          >
                            إلغاء الحظر
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 2. Notifications & Sounds */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('notifications')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Bell className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">الإشعارات والأصوات</p>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  نغمات الرسائل والمكالمات
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'notifications' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'notifications' && (
              <div className="px-5 pb-4 pt-2 bg-[#121B21]/70 space-y-3 border-t border-white/5 text-xs">
                <p className="text-ink-muted">
                  إذن الإشعارات:{' '}
                  <span
                    className={`font-semibold ${
                      notifPermission === 'granted'
                        ? 'text-[#25D366]'
                        : notifPermission === 'denied'
                        ? 'text-red-400'
                        : 'text-amber-300'
                    }`}
                  >
                    {notifPermission === 'granted'
                      ? 'مفعّل'
                      : notifPermission === 'denied'
                      ? 'محظور من المتصفح أو الجهاز'
                      : notifPermission === 'unsupported'
                      ? 'غير مدعوم في هذا المتصفح'
                      : 'غير مفعّل بعد'}
                  </span>
                </p>
                {notifPermission === 'default' && (
                  <button
                    type="button"
                    onClick={async () => {
                      const ok = await requestNotificationPermission();
                      setNotifPermission(getNotificationPermissionState());
                      onToast(ok ? 'تم تفعيل إشعارات الرسائل والمكالمات' : 'يرجى السماح بالإشعارات عند الطلب');
                    }}
                    className="w-full py-2.5 px-3.5 rounded-xl bg-[#00A884]/15 text-[#25D366] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-[#00A884]/25"
                  >
                    <Bell className="w-4 h-4" />
                    <span>تفعيل إشعارات الرسائل والمكالمات الواردة</span>
                  </button>
                )}
                {notifPermission === 'denied' && (
                  <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/25 space-y-2 text-[11px] text-red-200 leading-relaxed">
                    <p>
                      تم حظر الإشعارات مسبقاً ولا يمكن طلبها تلقائياً. لإعادة التفعيل:
                    </p>
                    <p className="text-ink-muted">
                      • في المتصفح: اضغط أيقونة القفل/الإعدادات بجانب العنوان ← الإشعارات ← سماح، ثم أعد التحميل.
                      <br />
                      • في أندرويد: إعدادات الهاتف ← التطبيقات ← HUMMi ← الإشعارات ← تفعيل.
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        const opened = await openNativeAppNotificationSettings();
                        if (!opened) {
                          setNotifPermission(getNotificationPermissionState());
                          onToast('افتح إعدادات الموقع أو التطبيق لتفعيل الإشعارات، ثم حدّث الحالة');
                        }
                      }}
                      className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-ink font-semibold cursor-pointer"
                    >
                      فتح إعدادات الإشعارات / تحديث الحالة
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2.5. App UI Language — ANY language */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('appLanguage')}
              className="w-full px-4 py-4 flex items-center gap-4 text-start hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Languages className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">لغة التطبيق</p>
                <p className="text-xs text-ink-muted truncate mt-0.5 flex items-center gap-1.5">
                  <span data-no-translate="true" className="text-[#25D366] font-semibold">
                    {appLanguage.nativeLabel}
                  </span>
                  {isTranslatingUi && (
                    <Loader2 className="w-3 h-3 animate-spin text-[#25D366] shrink-0" />
                  )}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'appLanguage' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'appLanguage' && (
              <div className="px-4 pb-4 pt-3 bg-[#121B21]/70 space-y-3 border-t border-white/5 text-xs">
                <p className="text-[11px] text-ink-muted leading-relaxed">
                  غيّر لغة واجهة التطبيق بالكامل — اختر من القائمة أو اكتب اسم أي لغة.
                </p>

                {/* Search or type ANY language */}
                <div className="relative">
                  <Search className="w-4 h-4 text-ink-muted absolute top-1/2 -translate-y-1/2 start-3 pointer-events-none" />
                  <input
                    type="text"
                    value={langQuery}
                    onChange={(e) => setLangQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && langQuery.trim()) {
                        e.preventDefault();
                        const target = filteredAppLanguages[0] ?? langQuery.trim();
                        handleSelectAppLanguage(target);
                      }
                    }}
                    placeholder="ابحث أو اكتب أي لغة…"
                    className="w-full h-10 ps-9 pe-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                  />
                </div>

                {/* Custom language apply button for ANY unlisted language */}
                {langQuery.trim() && !hasExactLangMatch && (
                  <button
                    type="button"
                    onClick={() => handleSelectAppLanguage(langQuery.trim())}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#00A884]/20 hover:bg-[#00A884]/30 border border-[#00A884]/40 text-[#25D366] font-bold flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Languages className="w-4 h-4" />
                    <span>تطبيق هذه اللغة</span>
                    <span data-no-translate="true" className="font-mono text-ink">
                      ({langQuery.trim()})
                    </span>
                  </button>
                )}

                {isTranslatingUi && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#0A332C]/60 border border-[#25D366]/25 text-[#25D366] text-[11px]">
                    <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>جاري ترجمة الواجهة…</span>
                  </div>
                )}

                {/* Preset world languages list (native labels kept untranslated so users never get stuck) */}
                <div
                  data-no-translate="true"
                  className="max-h-64 overflow-y-auto scrollbar-quiet rounded-xl bg-[#182329] border border-white/5 divide-y divide-white/5"
                >
                  {filteredAppLanguages.map((lang) => {
                    const selected = appLanguage.code === lang.code;
                    return (
                      <button
                        key={lang.code}
                        type="button"
                        onClick={() => handleSelectAppLanguage(lang)}
                        className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                          selected
                            ? 'bg-[#00A884]/15 text-[#25D366]'
                            : 'hover:bg-white/[0.04] text-ink'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-[13px] font-bold truncate">{lang.nativeLabel}</p>
                          <p className="text-[10px] text-ink-muted truncate">
                            {lang.label} · {lang.code.toUpperCase()} · {lang.dir.toUpperCase()}
                          </p>
                        </div>
                        {selected && <Check className="w-4 h-4 text-[#25D366] shrink-0" />}
                      </button>
                    );
                  })}
                  {filteredAppLanguages.length === 0 && (
                    <p className="px-3 py-4 text-center text-[11px] text-ink-muted" dir="auto">
                      {langQuery.trim()} — اضغط بالأعلى للتطبيق
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 3. Translation & AI Language */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('language')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Globe className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">الترجمة ولغة الذكاء الاصطناعي</p>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  تلقائي {srcInfo.nativeLabel} / {tgtInfo.nativeLabel}
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'language' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'language' && (
              <div className="px-5 pb-4 pt-3 bg-[#121B21]/70 space-y-3 border-t border-white/5 text-xs">
                <div className="flex items-end gap-2">
                  <label className="flex-1 block">
                    <span className="text-[11px] text-ink-muted block mb-1">أتحدث</span>
                    <select
                      value={profile.language}
                      onChange={(e) =>
                        onUpdateProfile({ ...profile, language: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      onUpdateProfile({
                        ...profile,
                        language: profile.targetLanguage,
                        targetLanguage: profile.language,
                      })
                    }
                    className="w-10 h-10 rounded-xl bg-[#1F2C34] border border-white/10 flex items-center justify-center text-[#25D366] hover:bg-white/10 cursor-pointer shrink-0"
                    aria-label="تبديل اللغات"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>

                  <label className="flex-1 block">
                    <span className="text-[11px] text-ink-muted block mb-1">الترجمة إلى</span>
                    <select
                      value={profile.targetLanguage}
                      onChange={(e) =>
                        onUpdateProfile({ ...profile, targetLanguage: e.target.value })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.nativeLabel} ({l.label})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-[11px] text-ink-muted block mb-1">صوت المترجم</span>
                    <select
                      value={profile.voice}
                      onChange={(e) =>
                        onUpdateProfile({ ...profile, voice: e.target.value as PresetVoice })
                      }
                      className="w-full h-10 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-2 focus:ring-[#00A884]/40"
                    >
                      {PRESET_VOICES.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} — {v.detail}
                        </option>
                      ))}
                    </select>
                  </label>

                  <div>
                    <span className="text-[11px] text-ink-muted block mb-1">
                      الصوت الأصلي للمتصل
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#1F2C34] border border-white/10 h-10">
                      {(
                        [
                          { id: 'duck', label: 'خفض 14%' },
                          { id: 'mute_original', label: 'كتم' },
                          { id: 'mix', label: 'كامل' },
                        ] as { id: DuckMode; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onUpdateProfile({ ...profile, duckMode: opt.id })}
                          className={`rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                            profile.duckMode === opt.id
                              ? 'bg-[#00A884]/20 text-[#25D366]'
                              : 'text-ink-muted hover:text-ink'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Security & Encryption */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('security')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Shield className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">الأمان والتشفير</p>
                <p className="text-xs text-ink-muted text-right truncate mt-0.5">
                  تشفير تام من طرف إلى طرف
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'security' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'security' && (
              <div className="px-5 pb-4 pt-3 bg-[#121B21]/70 space-y-2.5 border-t border-white/5 text-xs">
                <p className="text-ink-muted leading-relaxed">
                  المكالمات الصوتية والمرئية محمية عبر اتصال WebRTC مشفّر، مع قواعد وصول صارمة لحماية محادثاتك وملفك الشخصي.
                </p>
                {account && (
                  <p className="text-ink-muted">
                    كود الغرفة الشخصية:{' '}
                    <span dir="ltr" className="font-mono text-[#25D366] font-semibold">
                      {account.personalRoomId}
                    </span>
                  </p>
                )}
                <button
                  type="button"
                  onClick={onOpenNetworkSettings}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[#1F2C34] hover:bg-white/10 border border-white/10 text-ink text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Laptop className="w-4 h-4 text-[#25D366]" />
                  <span>إعدادات الشبكة و STUN / TURN</span>
                </button>
              </div>
            )}
          </div>

          {/* 5. Help & Support */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('help')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <HelpCircle className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">المساعدة والدعم</p>
                <p className="text-xs text-ink-muted truncate mt-0.5">
                  الأسئلة الشائعة والتواصل معنا
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'help' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'help' && (
              <div className="px-5 pb-4 pt-3 bg-[#121B21]/70 space-y-3 border-t border-white/5 text-xs">
                {/* In-App Support Message Form */}
                <div className="p-3 rounded-xl bg-[#182329] border border-white/5 space-y-2">
                  <p className="font-bold text-ink">تواصل مباشرة مع فريق HUMMi</p>
                  <input
                    type="text"
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="الموضوع (اختياري)"
                    className="w-full h-9 px-3 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-[#25D366]"
                  />
                  <textarea
                    rows={3}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="اشرح مشكلتك أو اقتراحك وسنرد عليك…"
                    className="w-full p-2.5 rounded-lg bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none focus:ring-1 focus:ring-[#25D366] resize-none"
                  />
                  <button
                    type="button"
                    disabled={supportSending}
                    onClick={() => void handleSendSupport()}
                    className="w-full py-2 rounded-lg bg-[#25D366] hover:bg-[#00A884] disabled:opacity-60 text-[#0B141A] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {supportSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>إرسال للدعم</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onOpenShareModal}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[#1F2C34] hover:bg-white/10 border border-white/10 text-ink font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Share2 className="w-4 h-4 text-[#25D366]" />
                  <span>دعوة صديق إلى HUMMi عبر البريد</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenBlueprint}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[#1F2C34] hover:bg-white/10 border border-white/10 text-ink font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Layers className="w-4 h-4 text-[#25D366]" />
                  <span>عرض بنية النظام (WebRTC + AI)</span>
                </button>
              </div>
            )}
          </div>

          {/* 6. About HUMMi */}
          <div>
            <button
              type="button"
              onClick={() => toggleSection('about')}
              className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-white/[0.03] transition-colors cursor-pointer"
            >
              <div className="w-11 h-11 rounded-full bg-[#22323A] text-[#00A884] flex items-center justify-center shrink-0">
                <Info className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[16px] font-bold text-ink">عن HUMMi</p>
                <p dir="ltr" className="text-xs text-ink-muted text-right truncate mt-0.5">
                  Version 9.3.0 (Capacitor Android)
                </p>
              </div>
              <ChevronDown
                className={`w-4 h-4 text-ink-muted/70 transition-transform shrink-0 ${
                  expanded === 'about' ? 'rotate-180' : ''
                }`}
              />
            </button>

            {expanded === 'about' && (
              <div className="px-5 pb-4 pt-3 bg-[#121B21]/70 space-y-2 border-t border-white/5 text-xs">
                <button
                  type="button"
                  onClick={onOpenAppMenu}
                  className="w-full py-2.5 px-3.5 rounded-xl bg-[#1F2C34] hover:bg-white/10 border border-white/10 text-ink font-semibold flex items-center gap-2.5 cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-[#25D366]" />
                  <span>تحميل وتثبيت تطبيق أندرويد (APK)</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Direct Android APK Download Card */}
        <div className="rounded-2xl bg-[#182329] border border-[#00A884]/35 p-4 flex items-center justify-between gap-3 shadow-lg">
          <button
            type="button"
            onClick={onOpenAppMenu}
            className="flex items-center gap-3 min-w-0 flex-1 text-right cursor-pointer"
          >
            <div className="w-11 h-11 rounded-full bg-[#0A332C] text-[#25D366] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-bold text-ink truncate">تحميل تطبيق أندرويد (APK)</p>
              <p className="text-[11px] text-ink-muted truncate mt-0.5">
                يدعم منع لقطات الشاشة والمكالمات المباشرة
              </p>
            </div>
          </button>
          <a
            href={getApkDownloadUrl()}
            download="HUMMi-app-debug.apk"
            rel="noopener noreferrer"
            onClick={() => onToast('جارٍ بدء تحميل تطبيق HUMMi (APK)…')}
            className="h-10 px-4 rounded-xl bg-[#25D366] hover:bg-[#00A884] text-[#0B141A] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <Download className="w-4 h-4" />
            <span>تحميل</span>
          </a>
        </div>

        {/* Owner-Only Admin Dashboard Entry (strictly restricted to owner email) */}
        {isOwnerAdmin && (
          <button
            type="button"
            onClick={onOpenAdminDashboard}
            className="w-full px-5 py-3.5 rounded-2xl bg-[#0A332C] border border-[#25D366]/45 flex items-center justify-center gap-2.5 text-[#25D366] hover:bg-[#0E433A] transition-colors cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            <span className="text-sm font-bold">لوحة تحكم المالك (إدارة)</span>
          </button>
        )}

        {/* Sign Out button kept subtly underneath card when signed in */}
        {account && (
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full px-5 py-3.5 rounded-2xl bg-[#182329] border border-white/5 flex items-center justify-center gap-2.5 text-red-400 hover:bg-red-950/30 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span className="text-sm font-semibold">تسجيل الخروج</span>
          </button>
        )}
      </div>
    </div>
  );
}
