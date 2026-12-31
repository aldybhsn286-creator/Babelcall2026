import { useState } from 'react';
import { Loader2, LogOut, X } from 'lucide-react';
import {
  DuckMode,
  PRESET_VOICES,
  PresetVoice,
  SUPPORTED_LANGUAGES,
  UserProfile,
} from '../shared/types';
import { CloudUserProfile } from '../lib/userService';

interface ProfileModalProps {
  profile: UserProfile;
  account: CloudUserProfile | null;
  onSaveLocal: (next: UserProfile) => void;
  onSaveCloud: (updates: {
    username: string;
    displayName: string;
    bio: string;
    language: string;
    targetLanguage: string;
    voice: PresetVoice;
    duckMode: DuckMode;
  }) => Promise<CloudUserProfile>;
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onClose: () => void;
}

export function ProfileModal({
  profile,
  account,
  onSaveLocal,
  onSaveCloud,
  onSignInGoogle,
  onSignOut,
  onClose,
}: ProfileModalProps) {
  const [name, setName] = useState(account?.displayName ?? profile.name);
  const [bio, setBio] = useState(account?.bio ?? '');
  const [language, setLanguage] = useState(account?.language ?? profile.language);
  const [targetLanguage, setTargetLanguage] = useState(account?.targetLanguage ?? profile.targetLanguage);
  const [voice, setVoice] = useState<PresetVoice>(account?.voice ?? profile.voice);
  const [duckMode, setDuckMode] = useState<DuckMode>(account?.duckMode ?? profile.duckMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (account) {
      setSaving(true);
      try {
        const updated = await onSaveCloud({
          username: account.username,
          displayName: name.trim() || 'مستخدم HUMMi',
          bio: bio.trim(),
          language,
          targetLanguage,
          voice,
          duckMode,
        });
        onSaveLocal({
          name: updated.displayName,
          language: updated.language,
          targetLanguage: updated.targetLanguage,
          voice: updated.voice,
          duckMode: updated.duckMode,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'تعذر حفظ التغييرات.');
      } finally {
        setSaving(false);
      }
    } else {
      onSaveLocal({
        name: name.trim() || 'مستخدم HUMMi',
        language,
        targetLanguage,
        voice,
        duckMode,
      });
      onClose();
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md max-h-[90vh] flex flex-col rounded-2xl bg-surface text-ink border border-hairline shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-hairline shrink-0">
          <h2 className="text-base font-bold">تعديل الملف الشخصي وتفضيلات المكالمات</h2>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 flex items-center justify-center rounded-full text-ink-muted hover:text-ink hover:bg-surface-subtle cursor-pointer"
            aria-label="إغلاق"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto scrollbar-quiet p-5 space-y-4 text-sm">
          {!account && (
            <div className="p-3.5 rounded-xl bg-surface-subtle flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink">تسجيل الدخول بحساب جوجل</p>
                <p className="text-[11px] text-ink-muted">لحفظ ملفك الشخصي ومعرّفك على السحابة</p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await onSignInGoogle();
                  onClose();
                }}
                className="px-3.5 py-2 rounded-lg bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
              >
                دخول
              </button>
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-ink-muted block mb-1.5">الاسم</span>
            <input
              type="text"
              dir="auto"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={48}
              className="w-full h-11 px-3.5 rounded-xl bg-surface-subtle text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
            />
          </label>

          {account && (
            <label className="block">
              <span className="text-xs font-medium text-ink-muted block mb-1.5">نبذة عنك</span>
              <input
                type="text"
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={160}
                dir="auto"
                placeholder="مثال: متاح لمكالمات العربي والإنجليزي"
                className="w-full h-11 px-3.5 rounded-xl bg-surface-subtle text-ink text-sm focus:outline-none focus:ring-2 focus:ring-accent/40"
              />
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-ink-muted block mb-1.5">لغتي الأساسية</span>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-ink-muted block mb-1.5">أترجم إلى</span>
              <select
                value={targetLanguage}
                onChange={(e) => setTargetLanguage(e.target.value)}
                className="w-full h-10 px-2.5 rounded-xl bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/40"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeLabel}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-ink-muted block mb-1.5">نبرة صوت المترجم</span>
            <select
              value={voice}
              onChange={(e) => setVoice(e.target.value as PresetVoice)}
              className="w-full h-10 px-2.5 rounded-xl bg-surface-subtle text-ink text-xs focus:outline-none focus:ring-2 focus:ring-accent/40"
            >
              {PRESET_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.detail}
                </option>
              ))}
            </select>
          </label>

          <div>
            <span className="text-xs font-medium text-ink-muted block mb-1.5">صوت المتصل الأصلي</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-surface-subtle">
              {(
                [
                  { id: 'duck', label: 'خفض 14%' },
                  { id: 'mute_original', label: 'كتم الأصلي' },
                  { id: 'mix', label: 'صوت كامل' },
                ] as { id: DuckMode; label: string }[]
              ).map((opt) => (
                <button
                  type="button"
                  key={opt.id}
                  onClick={() => setDuckMode(opt.id)}
                  className={`py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    duckMode === opt.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {error && <p className="text-xs text-red-400">{error}</p>}
        </div>

        <div className="flex items-center justify-between gap-2 px-5 py-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-hairline bg-canvas/70 shrink-0">
          {account ? (
            <button
              type="button"
              onClick={async () => {
                await onSignOut();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:bg-red-950/50 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>تسجيل الخروج</span>
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-accent-hover hover:bg-accent text-[#0B141A] text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>حفظ</span>
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
