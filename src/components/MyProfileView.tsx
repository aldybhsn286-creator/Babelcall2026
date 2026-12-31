import { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Check,
  Copy,
  Image as ImageIcon,
  Info,
  Loader2,
  Smile,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { CloudUserProfile } from '../lib/userService';
import { AboutAudience, UserProfile } from '../shared/types';
import {
  BUILTIN_AVATAR_PRESETS,
  fileToDataUrl,
  resolveAvatarUrl,
} from '../utils/avatarPresets';
import { loadLocalProfileExtras, saveLocalProfileExtras } from '../utils/chatStorage';
import { copyTextToClipboard } from '../utils/share';
import { ImageCropModal } from './ImageCropModal';
import { MediaLightboxModal } from './MediaLightboxModal';
import { useScreenGuard } from '../contexts/ScreenGuardContext';

type EditSubView = 'main' | 'name' | 'about';

const QUICK_EMOJIS = ['😊', '🚀', '🎧', '🌍', '✨', '💼', '☕', '🏋️', '✈️', '📚', '💡', '🔥'];
const ABOUT_DURATIONS = ['24 ساعة', 'أسبوع', 'دائماً'];
const ABOUT_PRESETS = [
  'مشغول، اترك رسالة',
  'نائم 🌙',
  'في العمل 💼',
  'في سفر ✈️',
  'في الجيم 🏋️',
  'متاح لمكالمات الترجمة الفورية 🎧',
];

interface MyProfileViewProps {
  profile: UserProfile;
  account: CloudUserProfile | null;
  cloudPhone: string;
  onBack: () => void;
  onUpdateLocalProfile: (next: UserProfile) => void;
  onSaveCloudAccount: (updates: {
    username: string;
    displayName: string;
    bio: string;
    photoURL?: string;
    coverURL?: string;
    aboutDuration?: string;
    aboutAudience?: AboutAudience;
    links?: string;
    phone?: string;
    language: string;
    targetLanguage: string;
    voice: UserProfile['voice'];
    duckMode: UserProfile['duckMode'];
  }) => Promise<CloudUserProfile>;
  onSignInGoogle: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function MyProfileView({
  profile,
  account,
  cloudPhone,
  onBack,
  onUpdateLocalProfile,
  onSaveCloudAccount,
  onSignInGoogle,
  onToast,
}: MyProfileViewProps) {
  const { blockScreenshots } = useScreenGuard();
  const localExtras = loadLocalProfileExtras();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverInputRef = useRef<HTMLInputElement | null>(null);

  const [subView, setSubView] = useState<EditSubView>('main');
  const [avatarSheetOpen, setAvatarSheetOpen] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [cropState, setCropState] = useState<{
    open: boolean;
    src: string;
    mode: 'avatar' | 'cover';
  }>({ open: false, src: '', mode: 'avatar' });

  const currentDisplayName = account?.displayName || profile.name || 'مستخدم HUMMi';
  const currentBio = (account?.bio ?? localExtras.bio) || '';
  const currentDuration = account?.aboutDuration || localExtras.aboutDuration || '24 ساعة';
  const currentAudience: AboutAudience =
    account?.aboutAudience || localExtras.aboutAudience || 'contacts';
  const currentUsername = account?.username || localExtras.username || '';
  const currentPhotoUrl = account?.photoURL || localExtras.photoURL || '';
  const currentCoverUrl = account?.coverURL || localExtras.coverURL || '';
  const currentPhone = cloudPhone || localExtras.phone || '';
  const currentLinks = account?.links ?? localExtras.links ?? '';

  // Sub-editor draft states
  const [nameDraft, setNameDraft] = useState(currentDisplayName);
  const [showNameEmojis, setShowNameEmojis] = useState(false);

  const [bioDraft, setBioDraft] = useState(currentBio);
  const [durationDraft, setDurationDraft] = useState(currentDuration);
  const [audienceDraft, setAudienceDraft] = useState<AboutAudience>(currentAudience);

  const [copiedHandle, setCopiedHandle] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const resolvedAvatar = resolveAvatarUrl(currentPhotoUrl);
  const cartoonPresets = BUILTIN_AVATAR_PRESETS.filter((p) => p.category === 'cartoon');

  const persistUpdate = async (patch: {
    displayName?: string;
    bio?: string;
    photoURL?: string;
    coverURL?: string;
    aboutDuration?: string;
    aboutAudience?: AboutAudience;
  }) => {
    setErrorMsg(null);
    setSaving(true);
    const nextDisplayName = (patch.displayName ?? currentDisplayName).trim().slice(0, 48) || 'متصل';
    const nextBio = (patch.bio ?? currentBio).trim().slice(0, 160);
    const nextPhotoURL = patch.photoURL !== undefined ? patch.photoURL : currentPhotoUrl;
    const nextCoverURL = patch.coverURL !== undefined ? patch.coverURL : currentCoverUrl;
    const nextDuration = patch.aboutDuration ?? currentDuration;
    const nextAudience = patch.aboutAudience ?? currentAudience;

    try {
      saveLocalProfileExtras({
        bio: nextBio,
        aboutDuration: nextDuration,
        aboutAudience: nextAudience,
        photoURL: nextPhotoURL,
        coverURL: nextCoverURL,
        username: currentUsername,
        phone: currentPhone,
        links: currentLinks,
      });
      onUpdateLocalProfile({
        ...profile,
        name: nextDisplayName,
      });

      if (account) {
        await onSaveCloudAccount({
          username: account.username,
          displayName: nextDisplayName,
          bio: nextBio,
          photoURL: nextPhotoURL,
          coverURL: nextCoverURL,
          aboutDuration: nextDuration,
          aboutAudience: nextAudience,
          links: currentLinks,
          phone: currentPhone,
          language: profile.language,
          targetLanguage: profile.targetLanguage,
          voice: profile.voice,
          duckMode: profile.duckMode,
        });
      }

      onToast('تم حفظ التغييرات');
      setSubView('main');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر حفظ التغييرات.');
    } finally {
      setSaving(false);
    }
  };

  const handleGalleryPick = async (
    e: React.ChangeEvent<HTMLInputElement>,
    mode: 'avatar' | 'cover'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const rawUrl = await fileToDataUrl(file);
      setAvatarSheetOpen(false);
      setCropState({ open: true, src: rawUrl, mode });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تحميل الصورة.');
    }
  };

  // Subview: Edit Name
  if (subView === 'name') {
    const remaining = Math.max(0, 48 - nameDraft.length);
    return (
      <div dir="rtl" className="min-h-full bg-canvas text-ink flex flex-col">
        <header className="min-h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center gap-3 border-b border-hairline/70 bg-canvas shrink-0">
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setSubView('main');
            }}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold">الاسم</h1>
        </header>

        <div className="flex-1 max-w-xl w-full mx-auto px-5 py-6 flex flex-col">
          <div className="relative rounded-2xl border-2 border-accent-hover bg-surface px-4 pt-4 pb-3">
            <span className="absolute -top-2.5 right-3 px-1.5 bg-canvas text-[11px] font-semibold text-accent-hover">
              اسمك
            </span>
            <div className="flex items-center gap-2">
              <input
                type="text"
                maxLength={48}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                dir="auto"
                placeholder="أدخل اسمك الظاهر..."
                className="flex-1 bg-transparent text-base text-ink focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={() => setShowNameEmojis((v) => !v)}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-ink-muted hover:text-ink flex items-center justify-center cursor-pointer"
                aria-label="إضافة إيموجي"
              >
                <Smile className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
              <span>الحد الأقصى 48 حرفاً</span>
              <span className="font-mono tabular-nums">{remaining}</span>
            </div>
          </div>

          {showNameEmojis && (
            <div className="mt-3 p-2.5 rounded-2xl bg-surface border border-hairline flex flex-wrap gap-2">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => setNameDraft((prev) => `${prev}${em}`.slice(0, 48))}
                  className="w-9 h-9 rounded-xl bg-surface-subtle hover:bg-hairline text-lg flex items-center justify-center cursor-pointer emoji-3d"
                >
                  {em}
                </button>
              ))}
            </div>
          )}

          <p className="mt-4 text-xs text-ink-muted leading-relaxed">
            سيظهر هذا الاسم لجهات اتصالك في المكالمات المباشرة والمحادثات.
          </p>

          {errorMsg && (
            <p className="mt-3 text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}

          <div className="mt-auto pt-6 pb-[env(safe-area-inset-bottom)]">
            <button
              type="button"
              disabled={saving || !nameDraft.trim()}
              onClick={() => void persistUpdate({ displayName: nameDraft })}
              className="w-full h-12 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-sm font-bold disabled:opacity-45 flex items-center justify-center gap-2 cursor-pointer"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>حفظ</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Subview: Edit About / Bio
  if (subView === 'about') {
    return (
      <div dir="rtl" className="min-h-full bg-canvas text-ink flex flex-col">
        <header className="min-h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between border-b border-hairline/70 bg-canvas shrink-0">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setSubView('main');
              }}
              className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
              aria-label="رجوع"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
            <h1 className="text-lg font-bold">حول</h1>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={() =>
              void persistUpdate({
                bio: bioDraft,
                aboutDuration: durationDraft,
                aboutAudience: audienceDraft,
              })
            }
            className="px-4 h-9 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold cursor-pointer flex items-center gap-1.5"
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
            <span>حفظ</span>
          </button>
        </header>

        <div className="flex-1 max-w-xl w-full mx-auto px-5 py-6 space-y-6 overflow-y-auto pb-[calc(4rem+env(safe-area-inset-bottom))]">
          <div className="p-4 rounded-2xl wa-doodle-bg border border-hairline flex items-center gap-3.5">
            <div className="w-14 h-14 rounded-full overflow-hidden bg-surface-subtle flex items-center justify-center shrink-0">
              {resolvedAvatar ? (
                <img src={resolvedAvatar} alt={currentDisplayName} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-ink-muted" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold truncate">{currentDisplayName}</p>
              <div className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-surface-subtle border border-white/10 text-xs text-ink">
                <span className="truncate max-w-[220px]">{bioDraft.trim() || 'شارك ما تفعله الآن...'}</span>
              </div>
              <p className="mt-1 text-[11px] text-ink-muted">
                المدة: {durationDraft} · يظهر لـ: {audienceDraft === 'contacts' ? 'جهات اتصالي' : 'الجميع'}
              </p>
            </div>
          </div>

          <div>
            <label className="text-xs font-semibold text-ink-muted block mb-2">
              الحالة الحالية
            </label>
            <input
              type="text"
              maxLength={160}
              value={bioDraft}
              onChange={(e) => setBioDraft(e.target.value)}
              dir="auto"
              placeholder="شارك ما تفعله الآن..."
              className="w-full h-12 px-4 rounded-2xl bg-surface border border-hairline text-sm text-ink focus:outline-none focus:ring-2 focus:ring-accent-hover/50"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">المدة</p>
            <div className="flex flex-wrap gap-2">
              {ABOUT_DURATIONS.map((dur) => (
                <button
                  key={dur}
                  type="button"
                  onClick={() => setDurationDraft(dur)}
                  className={`px-4 h-9 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    durationDraft === dur
                      ? 'bg-accent-soft text-accent-hover border-accent-hover/50'
                      : 'bg-surface border-hairline text-ink-muted hover:text-ink'
                  }`}
                >
                  {dur}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">من يمكنه الرؤية</p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAudienceDraft('contacts')}
                className={`h-10 rounded-xl text-xs font-semibold border cursor-pointer ${
                  audienceDraft === 'contacts'
                    ? 'bg-accent-soft text-accent-hover border-accent-hover/50'
                    : 'bg-surface border-hairline text-ink-muted'
                }`}
              >
                جهات اتصالي
              </button>
              <button
                type="button"
                onClick={() => setAudienceDraft('everyone')}
                className={`h-10 rounded-xl text-xs font-semibold border cursor-pointer ${
                  audienceDraft === 'everyone'
                    ? 'bg-accent-soft text-accent-hover border-accent-hover/50'
                    : 'bg-surface border-hairline text-ink-muted'
                }`}
              >
                الجميع
              </button>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold text-ink-muted mb-2">حالات سريعة</p>
            <div className="rounded-2xl bg-surface border border-hairline divide-y divide-hairline/40 overflow-hidden">
              {ABOUT_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setBioDraft(preset)}
                  className="w-full px-4 py-3 text-right text-sm text-ink hover:bg-surface-subtle flex items-center justify-between cursor-pointer"
                >
                  <span>{preset}</span>
                  {bioDraft === preset && <Check className="w-4 h-4 text-accent-hover" />}
                </button>
              ))}
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
              {errorMsg}
            </p>
          )}
        </div>
      </div>
    );
  }

  // Main "Profile" Screen
  return (
    <div dir="rtl" className="min-h-full bg-canvas text-ink pb-[calc(6rem+env(safe-area-inset-bottom))]">
      {/* Hidden Gallery Inputs */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleGalleryPick(e, 'avatar')}
        className="hidden"
      />
      <input
        ref={coverInputRef}
        type="file"
        accept="image/*"
        onChange={(e) => void handleGalleryPick(e, 'cover')}
        className="hidden"
      />

      <header className="min-h-14 px-4 pt-[env(safe-area-inset-top)] flex items-center justify-between border-b border-hairline/70 bg-canvas sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-10 h-10 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold">الملف الشخصي</h1>
        </div>
      </header>

      <div className="max-w-xl mx-auto px-4 sm:px-5 py-4">
        {!account && (
          <div className="mb-4 p-3.5 rounded-2xl bg-surface border border-hairline flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-ink">أنت تستخدم الوضع المحلي</p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                سجّل الدخول بحساب Google لمزامنة ملفك الشخصي ومعرّفك سحابياً.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onSignInGoogle()}
              className="px-3.5 h-9 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold shrink-0 cursor-pointer"
            >
              دخول Google
            </button>
          </div>
        )}

        {/* Cover Photo Banner + Overlapping Circular Profile Photo */}
        <div className="rounded-3xl overflow-hidden bg-surface border border-hairline/70 pb-5 shadow-xl">
          <div className="relative h-36 sm:h-44 w-full bg-gradient-to-br from-[#075E54] via-[#0B3B34] to-[#0B141A] overflow-hidden">
            {currentCoverUrl ? (
              <img
                src={currentCoverUrl}
                alt="صورة الغلاف"
                draggable={!blockScreenshots}
                data-protected-media={blockScreenshots ? 'true' : undefined}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full wa-doodle-bg opacity-65" />
            )}

            <div className="absolute top-3 left-3 flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                className="h-9 px-3 rounded-full bg-black/60 hover:bg-black/80 text-white text-xs font-semibold flex items-center gap-1.5 backdrop-blur-sm border border-white/15 cursor-pointer"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>تغيير الغلاف</span>
              </button>
              {currentCoverUrl && (
                <button
                  type="button"
                  onClick={() => void persistUpdate({ coverURL: '' })}
                  className="w-9 h-9 rounded-full bg-black/60 hover:bg-red-900/70 text-white flex items-center justify-center backdrop-blur-sm border border-white/15 cursor-pointer"
                  aria-label="إزالة الغلاف"
                  title="إزالة الغلاف"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-col items-center text-center -mt-16 px-4 relative z-10">
            <div className="relative">
              <button
                type="button"
                onClick={() => (resolvedAvatar ? setLightboxOpen(true) : setAvatarSheetOpen(true))}
                className="w-32 h-32 rounded-full overflow-hidden bg-surface-subtle border-4 border-surface flex items-center justify-center shadow-2xl cursor-pointer"
                aria-label="عرض أو تعديل صورة الملف الشخصي"
              >
                {resolvedAvatar ? (
                  <img
                    src={resolvedAvatar}
                    alt={currentDisplayName}
                    referrerPolicy="no-referrer"
                    draggable={!blockScreenshots}
                    data-protected-media={blockScreenshots ? 'true' : undefined}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-4xl font-bold text-ink-muted">
                    {currentDisplayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setAvatarSheetOpen(true)}
                className="absolute bottom-1 left-1 w-10 h-10 rounded-full bg-accent-hover hover:bg-accent text-[#0B141A] shadow-lg flex items-center justify-center border-2 border-surface cursor-pointer"
                aria-label="تغيير صورة الملف الشخصي"
                title="تغيير صورة الملف الشخصي"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <h2 className="mt-3 text-xl font-bold text-ink tracking-tight">{currentDisplayName}</h2>

            {currentUsername && (
              <div className="mt-2 inline-flex items-center gap-2">
                <span dir="ltr" className="text-sm font-mono font-semibold text-accent-hover">
                  @{currentUsername}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextToClipboard(currentUsername);
                    if (ok) {
                      setCopiedHandle(true);
                      onToast('تم النسخ');
                      window.setTimeout(() => setCopiedHandle(false), 1800);
                    }
                  }}
                  className="min-h-[34px] px-3 rounded-full bg-surface-subtle hover:bg-hairline border border-hairline text-xs font-semibold text-ink flex items-center gap-1.5 cursor-pointer transition-colors"
                  aria-label="نسخ اسم المستخدم"
                >
                  {copiedHandle ? (
                    <Check className="w-3.5 h-3.5 text-accent-hover" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-accent-hover" />
                  )}
                  <span>{copiedHandle ? 'تم النسخ' : 'نسخ'}</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Clean Edit Controls: Name & About/Bio only (bottom duplicate photo row removed) */}
        <div className="mt-4 divide-y divide-hairline/40 rounded-2xl bg-surface/60 border border-hairline/60 overflow-hidden">
          <button
            type="button"
            onClick={() => {
              setNameDraft(currentDisplayName);
              setErrorMsg(null);
              setSubView('name');
            }}
            className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-surface transition-colors cursor-pointer"
          >
            <User className="w-5 h-5 text-ink-muted shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-muted">الاسم</p>
              <p className="text-[15px] font-semibold text-ink mt-0.5 truncate">{currentDisplayName}</p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setBioDraft(currentBio);
              setDurationDraft(currentDuration);
              setAudienceDraft(currentAudience);
              setErrorMsg(null);
              setSubView('about');
            }}
            className="w-full px-4 py-4 flex items-center gap-4 text-right hover:bg-surface transition-colors cursor-pointer"
          >
            <Info className="w-5 h-5 text-ink-muted shrink-0" />
            <div className="min-w-0 flex-1">
              <p className="text-xs text-ink-muted">حول</p>
              <p className="text-[15px] font-medium text-ink mt-0.5 truncate">
                {currentBio || 'مشغول، اترك رسالة'}
              </p>
            </div>
          </button>
        </div>

        {errorMsg && (
          <p className="mt-3 text-xs text-red-400 bg-red-950/30 border border-red-500/30 rounded-xl px-3 py-2">
            {errorMsg}
          </p>
        )}
      </div>

      {/* Avatar Picker Bottom Sheet with Cute Cartoon Avatars */}
      {avatarSheetOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setAvatarSheetOpen(false)}
        >
          <div
            className="w-full sm:max-w-md max-h-[85vh] overflow-y-auto scrollbar-quiet rounded-t-3xl sm:rounded-3xl bg-surface border border-hairline p-5 space-y-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">صورة الملف الشخصي</h2>
              <button
                type="button"
                onClick={() => setAvatarSheetOpen(false)}
                className="w-8 h-8 rounded-full hover:bg-surface-subtle flex items-center justify-center cursor-pointer"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => fileInputRef.current?.click()}
                className="h-12 rounded-2xl bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>اختيار وقص من المعرض</span>
              </button>

              {currentPhotoUrl && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={async () => {
                    await persistUpdate({ photoURL: '' });
                    setAvatarSheetOpen(false);
                  }}
                  className="h-12 rounded-2xl bg-surface-subtle hover:bg-red-950/30 border border-hairline text-red-400 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>إزالة الصورة</span>
                </button>
              )}
            </div>

            <div>
              <p className="text-xs font-semibold text-accent-hover mb-2.5">صور كرتونية لطيفة</p>
              <div className="grid grid-cols-4 gap-2">
                {cartoonPresets.map((preset) => {
                  const active = currentPhotoUrl === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      disabled={saving}
                      onClick={async () => {
                        await persistUpdate({ photoURL: preset.id });
                        setAvatarSheetOpen(false);
                      }}
                      className={`p-1.5 rounded-2xl border flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                        active
                          ? 'bg-accent-soft border-accent-hover'
                          : 'bg-surface-subtle border-hairline hover:bg-hairline'
                      }`}
                    >
                      <img
                        src={preset.previewSrc}
                        alt={preset.label}
                        className="w-14 h-14 rounded-full object-cover"
                      />
                      <span className="text-[10px] font-medium truncate w-full text-center">
                        {preset.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Interactive Crop / Zoom Modal for Avatar & Cover */}
      <ImageCropModal
        open={cropState.open}
        imageSrc={cropState.src}
        mode={cropState.mode}
        onCancel={() => setCropState((prev) => ({ ...prev, open: false }))}
        onConfirm={async (croppedDataUrl) => {
          setCropState((prev) => ({ ...prev, open: false }));
          if (cropState.mode === 'cover') {
            await persistUpdate({ coverURL: croppedDataUrl });
          } else {
            await persistUpdate({ photoURL: croppedDataUrl });
          }
        }}
      />

      <MediaLightboxModal
        open={lightboxOpen}
        title={currentDisplayName}
        src={resolvedAvatar}
        kind="image"
        allowDownload={!blockScreenshots}
        onClose={() => setLightboxOpen(false)}
      />
    </div>
  );
}
