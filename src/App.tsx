import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ChevronRight,
  Copy,
  Download,
  Headphones,
  Layers,
  Loader2,
  Phone,
  Search,
  Server,
  Settings,
  Share2,
  Users,
  Video,
} from 'lucide-react';
import {
  CallHistoryRecord,
  CallMode,
  CallSummary,
  getLanguage,
  NetworkSettings,
  SUPPORTED_LANGUAGES,
  UserProfile,
} from './shared/types';
import {
  formatCallDate,
  formatDuration,
  generateRoomCode,
  getInviteUrl,
  loadCallHistory,
  loadProfile,
  saveCallHistory,
  saveProfile,
} from './utils/storage';
import { loadNetworkSettings, saveNetworkSettings } from './utils/networkConfig';
import { CallSessionEndedPayload, useCallSession } from './hooks/useCallSession';
import { ActiveCallView } from './components/ActiveCallView';
import { AppMenuDrawer } from './components/AppMenuDrawer';
import { ArchitectureBlueprint } from './components/ArchitectureBlueprint';
import { ContactsView } from './components/ContactsView';
import { HistoryDetailModal } from './components/HistoryDetailModal';
import { IncomingCallBanner } from './components/IncomingCallBanner';
import { NetworkSettingsDrawer } from './components/NetworkSettingsDrawer';
import { ProfileModal } from './components/ProfileModal';
import { ShareAppModal } from './components/ShareAppModal';
import { useAuth } from './contexts/AuthContext';
import {
  CallInviteRecord,
  derivePairRoomId,
  getProfileShareUrl,
  lookupByUsername,
  normalizeUsername,
  saveCallLogToCloud,
  sendDirectCallInvite,
  UsernameHandleRecord,
} from './lib/userService';

const STUDIO_BACKDROP = '/src/assets/images/call_studio_backdrop_1798462569529.jpg';
const CALLER_AVATAR = '/src/assets/images/avatar_caller_portrait_1798462570092.jpg';

type MainTab = 'calls' | 'people' | 'blueprint';

export default function App() {
  const {
    account,
    incomingInvite,
    signInWithGoogle,
    signOutUser,
    saveAccountUpdates,
    dismissIncomingInvite,
  } = useAuth();

  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [networkSettings, setNetworkSettings] = useState<NetworkSettings>(() => loadNetworkSettings());
  const [history, setHistory] = useState<CallHistoryRecord[]>(() => loadCallHistory());
  const [activeTab, setActiveTab] = useState<MainTab>('calls');
  const [joinCode, setJoinCode] = useState('');
  const [joinMode, setJoinMode] = useState<CallMode>('video');
  const [selectedRecord, setSelectedRecord] = useState<CallHistoryRecord | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [networkOpen, setNetworkOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [appMenuOpen, setAppMenuOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [invitePrompt, setInvitePrompt] = useState<{ roomId: string; mode: CallMode } | null>(null);
  const [profileLinkUser, setProfileLinkUser] = useState<UsernameHandleRecord | null>(null);
  const [quickHandle, setQuickHandle] = useState('');
  const [quickSearching, setQuickSearching] = useState(false);
  const [quickSearchError, setQuickSearchError] = useState<string | null>(null);

  const navigateToTab = useCallback((tab: MainTab) => {
    setActiveTab(tab);
    const targetPath = tab === 'people' ? '/people' : tab === 'blueprint' ? '/plan' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
  }, []);

  // Sync local defaults from signed-in account profile
  useEffect(() => {
    if (!account) return;
    const synced: UserProfile = {
      name: account.displayName,
      language: account.language,
      targetLanguage: account.targetLanguage,
      voice: account.voice,
      duckMode: account.duckMode,
    };
    setProfile(synced);
    saveProfile(synced);
  }, [account]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((prev) => (prev === message ? null : prev));
    }, 2800);
  }, []);

  const handleCallEnded = useCallback(
    (payload: CallSessionEndedPayload) => {
      if (payload.durationSec < 2 && payload.transcripts.length === 0 && payload.messages.length === 0) {
        return;
      }
      const record: CallHistoryRecord = {
        id: `call_${Date.now().toString(36)}`,
        roomId: payload.roomId,
        mode: payload.mode,
        peerName: payload.peerName,
        sourceLang: payload.sourceLang,
        targetLang: payload.targetLang,
        durationSec: payload.durationSec,
        startedAt: payload.startedAt,
        transcripts: payload.transcripts,
        messages: payload.messages,
      };
      setHistory((prev) => {
        const next = [record, ...prev].slice(0, 40);
        saveCallHistory(next);
        return next;
      });
      if (account) {
        saveCallLogToCloud(account.uid, {
          id: record.id,
          roomId: record.roomId,
          mode: record.mode,
          peerName: record.peerName,
          sourceLang: record.sourceLang,
          targetLang: record.targetLang,
          durationSec: record.durationSec,
          transcriptCount: record.transcripts.length,
          summaryTitle: '',
          startedAt: record.startedAt,
        }).catch(() => {});
      }
    },
    [account]
  );

  const session = useCallSession(handleCallEnded);

  // Client-side SPA routing for deep links (/people, /plan, /u/handle, /room/code, /profile)
  const syncFromLocation = useCallback(() => {
    const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
    const params = new URLSearchParams(window.location.search);
    const modeParam: CallMode = params.get('mode') === 'audio' ? 'audio' : 'video';

    // Handle /u/:handle or ?u=:handle
    const pathUserMatch = pathname.match(/^\/u\/([^/]+)$/i);
    const handleParam = pathUserMatch?.[1] || params.get('u');

    // Handle /room/:code or ?room=:code
    const pathRoomMatch = pathname.match(/^\/room\/([^/]+)$/i);
    const roomParam = pathRoomMatch?.[1] || params.get('room');

    if (pathname === '/people' || pathname === '/friends') {
      setActiveTab('people');
    } else if (pathname === '/plan' || pathname === '/blueprint') {
      setActiveTab('blueprint');
    } else if (pathname === '/profile') {
      setActiveTab('people');
      setProfileOpen(true);
    } else {
      setActiveTab('calls');
    }

    if (roomParam) {
      const clean = decodeURIComponent(roomParam).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
      if (clean) {
        setJoinCode(clean);
        setJoinMode(modeParam);
        setInvitePrompt({ roomId: clean, mode: modeParam });
      }
    }

    if (handleParam) {
      lookupByUsername(decodeURIComponent(handleParam))
        .then((found) => {
          if (found) {
            setProfileLinkUser(found);
          } else {
            setQuickSearchError(`No user found with handle "${normalizeUsername(decodeURIComponent(handleParam))}".`);
          }
        })
        .catch(() => {});
    }
  }, []);

  useEffect(() => {
    syncFromLocation();
    window.addEventListener('popstate', syncFromLocation);
    return () => window.removeEventListener('popstate', syncFromLocation);
  }, [syncFromLocation]);

  const handleQuickHandleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeUsername(quickHandle);
    setQuickSearchError(null);
    if (cleaned.length < 3) {
      setQuickSearchError('Enter at least 3 letters or numbers to search.');
      return;
    }
    setQuickSearching(true);
    try {
      const found = await lookupByUsername(cleaned);
      if (!found) {
        setProfileLinkUser(null);
        setQuickSearchError(`No user found with handle "${cleaned}".`);
      } else {
        setProfileLinkUser(found);
        setQuickHandle('');
      }
    } catch (err) {
      setQuickSearchError(err instanceof Error ? err.message : 'Search failed.');
    } finally {
      setQuickSearching(false);
    }
  };

  const updateProfile = useCallback((next: UserProfile) => {
    setProfile(next);
    saveProfile(next);
  }, []);

  const handleSwapLanguages = () => {
    updateProfile({
      ...profile,
      language: profile.targetLanguage,
      targetLanguage: profile.language,
    });
  };

  const updateNetworkSettings = useCallback((next: NetworkSettings) => {
    setNetworkSettings(next);
    saveNetworkSettings(next);
    showToast('Network & TURN settings saved.');
  }, [showToast]);

  const handleStartNewCall = (mode: CallMode) => {
    const roomId = generateRoomCode();
    setInvitePrompt(null);
    window.history.pushState({}, '', `/room/${encodeURIComponent(roomId)}?mode=${mode}`);
    session.startCall({
      roomId,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleStartSoloBooth = () => {
    setInvitePrompt(null);
    session.startCall({
      roomId: 'BOOTH',
      mode: 'solo',
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleJoinRoom = (e?: React.FormEvent, explicitRoom?: string, explicitMode?: CallMode) => {
    e?.preventDefault();
    const raw = (explicitRoom ?? joinCode).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (!raw) {
      showToast('Enter a room code to join a call.');
      return;
    }
    const mode = explicitMode ?? joinMode;
    setInvitePrompt(null);
    window.history.pushState({}, '', `/room/${encodeURIComponent(raw)}?mode=${mode}`);
    session.startCall({
      roomId: raw,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleCallUser = async (target: UsernameHandleRecord, mode: CallMode) => {
    setProfileLinkUser(null);
    setInvitePrompt(null);
    const roomId =
      account && account.uid !== target.uid
        ? derivePairRoomId(account.uid, target.uid)
        : target.personalRoomId;

    // Ring the recipient directly with the deterministic pair room ID
    if (account && account.uid !== target.uid) {
      try {
        await sendDirectCallInvite(account, target, mode, roomId);
        showToast(`Ringing ${target.username} in ${roomId}…`);
      } catch {
        // Still join the deterministic room so the call proceeds even if invite notification fails
      }
    }
    window.history.pushState({}, '', `/room/${encodeURIComponent(roomId)}?mode=${mode}`);
    session.startCall({
      roomId,
      mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: target.language || profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleAcceptIncomingInvite = async (invite: CallInviteRecord) => {
    await dismissIncomingInvite('accepted');
    window.history.pushState({}, '', `/room/${encodeURIComponent(invite.roomId)}?mode=${invite.mode}`);
    session.startCall({
      roomId: invite.roomId,
      mode: invite.mode,
      name: profile.name,
      uid: account?.uid,
      sourceLang: profile.language,
      targetLang: invite.callerLang || profile.targetLanguage,
      voice: profile.voice,
      duckMode: profile.duckMode,
      networkSettings,
    });
  };

  const handleCopyInvite = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      showToast('Invite link copied to clipboard.');
    } catch {
      showToast('Copy failed — share the room code shown on screen.');
    }
  };

  const handleDeleteHistory = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      saveCallHistory(next);
      return next;
    });
  };

  const handleSummarySaved = (id: string, summary: CallSummary) => {
    setHistory((prev) => {
      const next = prev.map((item) => (item.id === id ? { ...item, summary } : item));
      saveCallHistory(next);
      return next;
    });
    setSelectedRecord((prev) => (prev && prev.id === id ? { ...prev, summary } : prev));
  };

  const sourceInfo = getLanguage(profile.language);
  const targetInfo = getLanguage(profile.targetLanguage);

  // Full-screen call experience when active
  if (session.sessionMode !== 'idle') {
    return (
      <>
        <ActiveCallView
          sessionMode={session.sessionMode}
          callPhase={session.callPhase}
          roomId={session.roomId}
          connectionState={session.connectionState}
          translateState={session.translateState}
          translateStatus={session.translateStatus}
          translateEnabled={session.translateEnabled}
          translateError={session.translateError}
          mediaPermissionState={session.mediaPermissionState}
          mediaError={session.mediaError}
          diagnostics={session.diagnostics}
          muted={session.muted}
          videoEnabled={session.videoEnabled}
          facingMode={session.facingMode}
          beautyFilter={session.beautyFilter}
          applyFilterToOutgoing={session.applyFilterToOutgoing}
          translatorMode={session.translatorMode}
          sourceLang={session.sourceLang}
          targetLang={session.targetLang}
          voice={session.voice}
          duckMode={session.duckMode}
          displayName={session.displayName}
          localStream={session.localStream}
          remoteStream={session.remoteStream}
          remoteVideoVersion={session.remoteVideoVersion}
          remotePeer={session.remotePeer}
          localMicLevel={session.localMicLevel}
          isTranslatorSpeaking={session.isTranslatorSpeaking}
          durationSec={session.durationSec}
          messages={session.messages}
          transcripts={session.transcripts}
          liveCaption={session.liveCaption}
          summary={session.summary}
          summaryLoading={session.summaryLoading}
          callNotice={session.callNotice}
          onDismissNotice={() => session.setCallNotice(null)}
          onEndCall={() => {
            session.endCall();
            if (window.location.pathname.startsWith('/room/')) {
              window.history.pushState({}, '', '/');
            }
          }}
          onRetryIce={() => void session.retryIce()}
          onRetryTranslate={session.retryTranslate}
          onRetryPermissions={() => void session.retryMediaPermissions()}
          onOpenNetworkSettings={() => setNetworkOpen(true)}
          onSetAutoplayBlocked={session.setAutoplayBlocked}
          onUnlockAudio={session.unlockAudio}
          onToggleMute={session.toggleMute}
          onToggleVideo={session.toggleVideo}
          onFlipCamera={() => void session.flipCamera()}
          onSetBeautyFilter={session.setBeautyFilter}
          onSetApplyFilterToOutgoing={session.setApplyFilterToOutgoing}
          onSetTranslatorMode={session.setTranslatorMode}
          onUpdateLanguages={session.updateLanguages}
          onUpdateVoice={session.updateVoice}
          onSetDuckMode={(m) => {
            session.setDuckMode(m);
            updateProfile({ ...profile, duckMode: m });
          }}
          onSendChat={session.sendChatMessage}
          onGenerateSummary={session.generateSummary}
          onCopyInvite={handleCopyInvite}
        />
        {networkOpen && (
          <NetworkSettingsDrawer
            settings={networkSettings}
            isSignedIn={Boolean(account)}
            onSave={updateNetworkSettings}
            onClose={() => setNetworkOpen(false)}
          />
        )}
        {toast && (
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[80] px-4 py-2 rounded-lg bg-surface text-ink text-xs font-medium shadow-xl border border-hairline">
            {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-canvas text-ink">
      {/* Sidebar */}
      <aside className="w-full lg:w-[320px] xl:w-[340px] lg:h-screen lg:sticky lg:top-0 flex flex-col bg-surface border-b lg:border-b-0 lg:border-r border-hairline shrink-0">
        {/* Top brand & view switcher */}
        <div className="flex items-center justify-between gap-4 px-5 h-16 border-b border-hairline shrink-0">
          <button
            onClick={() => navigateToTab('calls')}
            className="text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            BabelCall
          </button>

          <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-surface-subtle shrink-0">
            <button
              onClick={() => navigateToTab('calls')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'calls' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Phone className="w-3.5 h-3.5" />
              <span>Calls</span>
            </button>
            <button
              onClick={() => navigateToTab('people')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'people' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>People</span>
            </button>
            <button
              onClick={() => navigateToTab('blueprint')}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'blueprint' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Plan</span>
            </button>
          </div>
        </div>

        {/* Recent calls list (visible on desktop, compact when on Blueprint tab) */}
        <div className="hidden lg:flex flex-1 flex-col min-h-0">
          <div className="px-5 pt-4 pb-2 flex items-center justify-between">
            <h2 className="text-xs font-semibold text-ink-muted">Recent calls</h2>
            {history.length > 0 && (
              <span className="text-xs font-mono text-ink-muted tabular-nums">{history.length}</span>
            )}
          </div>

          <div className="flex-1 overflow-y-auto scrollbar-quiet px-3 pb-3">
            {history.length === 0 ? (
              <div className="px-2 py-10 text-center">
                <p className="text-xs font-medium text-ink">No calls recorded yet</p>
                <p className="mt-1 text-xs text-ink-muted leading-relaxed">
                  Completed calls save their bilingual transcripts and summaries here.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-hairline/70">
                {history.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setSelectedRecord(item)}
                    className="w-full px-2.5 py-3 flex items-center gap-3 text-left hover:bg-canvas rounded-lg transition-colors cursor-pointer"
                  >
                    <div className="w-9 h-9 rounded-full bg-surface-subtle text-ink flex items-center justify-center shrink-0">
                      {item.mode === 'video' ? (
                        <Video className="w-4 h-4 text-accent" />
                      ) : item.mode === 'solo' ? (
                        <Headphones className="w-4 h-4 text-accent" />
                      ) : (
                        <Phone className="w-4 h-4 text-accent" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-ink truncate">{item.peerName}</p>
                      <p className="text-xs text-ink-muted truncate tabular-nums">
                        <span className="font-mono uppercase">{item.sourceLang} → {item.targetLang}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="font-mono">{formatDuration(item.durationSec)}</span>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>{formatCallDate(item.startedAt)}</span>
                      </p>
                    </div>
                    <ChevronRight className="w-4 h-4 text-ink-muted/60 shrink-0" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Profile footer */}
        <div className="hidden lg:block px-4 py-3 border-t border-hairline shrink-0">
          {account ? (
            <button
              onClick={() => setProfileOpen(true)}
              className="w-full flex items-center gap-3 p-2 rounded-xl hover:bg-canvas transition-colors text-left cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full overflow-hidden bg-surface-subtle shrink-0 flex items-center justify-center">
                {account.photoURL ? (
                  <img
                    src={account.photoURL}
                    alt={account.displayName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : !avatarImgFailed ? (
                  <img
                    src={CALLER_AVATAR}
                    alt={account.displayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <span className="text-xs font-semibold">
                    {account.displayName.slice(0, 1).toUpperCase()}
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink truncate">{account.displayName}</p>
                <p className="text-xs font-mono text-accent truncate">{account.username}</p>
              </div>
              <Settings className="w-4 h-4 text-ink-muted shrink-0" />
            </button>
          ) : (
            <button
              onClick={signInWithGoogle}
              className="w-full h-10 px-3 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <span>Sign in with Google</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        {activeTab === 'blueprint' ? (
          <ArchitectureBlueprint />
        ) : activeTab === 'people' ? (
          <ContactsView
            onOpenProfile={() => setProfileOpen(true)}
            onCallUser={handleCallUser}
            onToast={showToast}
          />
        ) : (
          <div className="max-w-5xl mx-auto px-5 sm:px-8 py-6 sm:py-10 space-y-8">
            {/* Shared @username profile link banner */}
            {profileLinkUser && (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-accent-soft border border-accent/25">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-full overflow-hidden bg-surface flex items-center justify-center shrink-0">
                    {profileLinkUser.photoURL ? (
                      <img
                        src={profileLinkUser.photoURL}
                        alt={profileLinkUser.displayName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-sm font-semibold text-ink">
                        {profileLinkUser.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">
                      Call {profileLinkUser.displayName}{' '}
                      <span className="font-mono text-accent font-medium">{profileLinkUser.username}</span>
                    </p>
                    <p className="text-xs text-ink-muted">
                      Speaks {getLanguage(profileLinkUser.language).label} · Room {profileLinkUser.personalRoomId}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={() => handleCallUser(profileLinkUser, 'audio')}
                    className="px-3.5 py-2 rounded-lg bg-surface border border-hairline text-xs font-medium text-ink hover:bg-surface-subtle cursor-pointer"
                  >
                    Voice
                  </button>
                  <button
                    onClick={() => handleCallUser(profileLinkUser, 'video')}
                    className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Video call
                  </button>
                </div>
              </div>
            )}

            {/* Incoming room invite banner when opened via ?room= link */}
            {invitePrompt && (
              <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-accent-soft border border-accent/25">
                <div>
                  <p className="text-sm font-semibold text-ink">
                    Join room <span className="font-mono">{invitePrompt.roomId}</span>
                  </p>
                  <p className="text-xs text-ink-muted">
                    You were invited to a live translated {invitePrompt.mode} call.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setInvitePrompt(null)}
                    className="px-3 py-2 rounded-lg text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
                  >
                    Dismiss
                  </button>
                  <button
                    onClick={() => handleJoinRoom(undefined, invitePrompt.roomId, invitePrompt.mode)}
                    className="px-4 py-2 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-medium transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Join call now
                  </button>
                </div>
              </div>
            )}

            {/* Hero Stage Card */}
            <section className="relative rounded-2xl overflow-hidden bg-stage min-h-[260px] sm:min-h-[300px] flex items-end border border-hairline">
              {!heroImgFailed && (
                <img
                  src={STUDIO_BACKDROP}
                  alt="Modern sunlit studio room for voice and video calls"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="absolute inset-0 w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/15" />

              <div className="relative z-10 w-full p-6 sm:p-9 flex flex-col md:flex-row md:items-end justify-between gap-6">
                <div className="max-w-xl space-y-2.5 text-white">
                  <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight leading-tight text-balance">
                    Voice and video calls with live simultaneous translation
                  </h1>
                  <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-lg">
                    Speak in your own language. Your caller sees you live over WebRTC and hears your words translated immediately with natural voice mirroring.
                  </p>
                </div>

                <button
                  onClick={() => setProfileOpen(true)}
                  className="lg:hidden self-start inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-medium backdrop-blur-sm transition-colors cursor-pointer"
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>{profile.name}</span>
                </button>
              </div>
            </section>

            {/* Language Pair Selector + Call Actions */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-hairline">
                <div className="flex flex-wrap items-center gap-2.5">
                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <span>I speak</span>
                    <select
                      value={profile.language}
                      onChange={(e) => updateProfile({ ...profile, language: e.target.value })}
                      className="h-10 px-3 rounded-lg bg-surface border border-hairline text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>

                  <button
                    onClick={handleSwapLanguages}
                    className="w-10 h-10 rounded-lg bg-surface border border-hairline flex items-center justify-center text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer"
                    aria-label="Swap languages"
                    title="Swap languages"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>

                  <label className="flex items-center gap-2 text-xs text-ink-muted">
                    <span>Translate to</span>
                    <select
                      value={profile.targetLanguage}
                      onChange={(e) => updateProfile({ ...profile, targetLanguage: e.target.value })}
                      className="h-10 px-3 rounded-lg bg-surface border border-hairline text-sm font-medium text-ink focus:outline-none focus:ring-2 focus:ring-accent/30"
                    >
                      {SUPPORTED_LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.label} ({l.nativeLabel})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setAppMenuOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-300" />
                    <span>App &amp; APK</span>
                  </button>
                  <button
                    onClick={() => setShareOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Share App</span>
                  </button>
                  <button
                    onClick={() => setNetworkOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-hairline text-xs font-medium text-ink-muted hover:text-ink hover:bg-surface-subtle transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Server className="w-3.5 h-3.5 text-accent" />
                    <span>Signaling &amp; TURN</span>
                  </button>
                  {account && (
                    <button
                      onClick={() => {
                        navigator.clipboard
                          .writeText(account.username)
                          .then(() => showToast(`Handle "${account.username}" copied.`))
                          .catch(() => showToast(`Your handle: ${account.username}`));
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent-soft text-accent text-xs font-semibold hover:bg-accent/15 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy handle: <span className="font-mono">{account.username}</span></span>
                    </button>
                  )}
                  <button
                    onClick={() =>
                      handleCopyInvite(
                        account
                          ? getProfileShareUrl(account.username)
                          : getInviteUrl(generateRoomCode(), 'video')
                      )
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:text-accent-hover transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{account ? 'Copy profile link' : 'Copy quick invite link'}</span>
                  </button>
                </div>
              </div>

              {networkSettings.signalingMode === 'local' && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  <span>
                    <strong>Local/Demo backend is selected.</strong> Calls will simulate a remote caller instead of connecting via WebRTC.
                  </span>
                  <button
                    onClick={() => setNetworkOpen(true)}
                    className="font-semibold underline hover:no-underline cursor-pointer whitespace-nowrap"
                  >
                    Switch to Firebase / WebSocket
                  </button>
                </div>
              )}

              {/* Quick Search & Call Friend by Handle */}
              <form
                onSubmit={handleQuickHandleSearch}
                className="p-4 sm:p-5 rounded-xl bg-surface border border-hairline flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="sm:w-44 shrink-0">
                  <p className="text-sm font-semibold text-ink">Call a friend</p>
                  <p className="text-xs text-ink-muted">Paste their handle</p>
                </div>

                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={quickHandle}
                    onChange={(e) => setQuickHandle(e.target.value)}
                    placeholder="e.g. alex4829 or profile link"
                    className="w-full h-11 pl-10 pr-3.5 rounded-lg bg-surface-subtle font-mono text-sm text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                </div>

                <button
                  type="submit"
                  disabled={quickSearching}
                  className="h-11 px-5 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {quickSearching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>Find &amp; call</span>
                </button>
              </form>
              {quickSearchError && (
                <p className="text-xs text-red-600 -mt-3 px-1">{quickSearchError}</p>
              )}

              {/* Three primary action triggers */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <button
                  onClick={() => handleStartNewCall('video')}
                  className="group p-5 rounded-xl bg-accent hover:bg-accent-hover text-white text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[128px]"
                >
                  <Video className="w-5 h-5 text-white/90" />
                  <div className="mt-4">
                    <p className="text-base font-semibold">New video call</p>
                    <p className="text-xs text-white/80 mt-0.5">
                      WebRTC video with live captions and translated voice
                    </p>
                  </div>
                </button>

                <button
                  onClick={() => handleStartNewCall('audio')}
                  className="group p-5 rounded-xl bg-surface hover:bg-surface-subtle border border-hairline text-ink text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[128px]"
                >
                  <Phone className="w-5 h-5 text-accent" />
                  <div className="mt-4">
                    <p className="text-base font-semibold">New voice call</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Audio-only calling with automatic ducking and subtitles
                    </p>
                  </div>
                </button>

                <button
                  onClick={handleStartSoloBooth}
                  className="group p-5 rounded-xl bg-surface hover:bg-surface-subtle border border-hairline text-ink text-left transition-colors cursor-pointer flex flex-col justify-between min-h-[128px]"
                >
                  <Headphones className="w-5 h-5 text-accent" />
                  <div className="mt-4">
                    <p className="text-base font-semibold">Interpreter booth</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Test live {sourceInfo.label} → {targetInfo.label} speech solo
                    </p>
                  </div>
                </button>
              </div>

              {/* Join existing room bar */}
              <form
                onSubmit={(e) => handleJoinRoom(e)}
                className="p-4 sm:p-5 rounded-xl bg-surface border border-hairline flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <div className="sm:w-44 shrink-0">
                  <p className="text-sm font-semibold text-ink">Join with room code</p>
                  <p className="text-xs text-ink-muted">Paste an invite code</p>
                </div>

                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="e.g. K7M-9P2"
                  maxLength={16}
                  className="flex-1 h-11 px-3.5 rounded-lg bg-surface-subtle font-mono text-sm tracking-wider text-ink placeholder:text-ink-muted/70 focus:outline-none focus:ring-2 focus:ring-accent/30"
                />

                <div className="flex items-center gap-1 p-1 rounded-lg bg-surface-subtle shrink-0">
                  <button
                    type="button"
                    onClick={() => setJoinMode('video')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      joinMode === 'video' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Video
                  </button>
                  <button
                    type="button"
                    onClick={() => setJoinMode('audio')}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      joinMode === 'audio' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    Voice
                  </button>
                </div>

                <button
                  type="submit"
                  className="h-11 px-5 rounded-lg bg-ink hover:bg-ink/90 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Join room
                </button>
              </form>
            </section>

            {/* Concise 3-column capability overview */}
            <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4 border-t border-hairline">
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink">Dual-channel media</h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Peer-to-peer WebRTC keeps video sharp and direct while audio streams independently to the live speech translator.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink">Echo-free voice ducking</h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Translated audio routes strictly to the other caller while smoothly lowering the original voice during playback.
                </p>
              </div>
              <div className="space-y-1.5">
                <h3 className="text-sm font-semibold text-ink">16 languages &amp; RTL ready</h3>
                <p className="text-xs text-ink-muted leading-relaxed">
                  Automatic right-to-left rendering for Arabic and Urdu across live captions, transcripts, chat, and call summaries.
                </p>
              </div>
            </section>

            {/* Mobile Recent Calls list */}
            {history.length > 0 && (
              <section className="lg:hidden space-y-3 pt-4 border-t border-hairline">
                <h2 className="text-sm font-semibold text-ink">Recent calls</h2>
                <div className="divide-y divide-hairline rounded-xl bg-surface border border-hairline overflow-hidden">
                  {history.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => setSelectedRecord(item)}
                      className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-canvas transition-colors cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-medium text-ink truncate">{item.peerName}</p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          <span className="font-mono uppercase">{item.sourceLang} → {item.targetLang}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span className="font-mono">{formatDuration(item.durationSec)}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{formatCallDate(item.startedAt)}</span>
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-ink-muted shrink-0" />
                    </button>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      {selectedRecord && (
        <HistoryDetailModal
          record={selectedRecord}
          onClose={() => setSelectedRecord(null)}
          onDelete={handleDeleteHistory}
          onRedial={(room, mode) => {
            if (mode === 'solo') {
              handleStartSoloBooth();
            } else {
              handleJoinRoom(undefined, room, mode);
            }
          }}
          onSummarySaved={handleSummarySaved}
        />
      )}

      {incomingInvite && (
        <IncomingCallBanner
          invite={incomingInvite}
          onAccept={handleAcceptIncomingInvite}
          onDecline={() => dismissIncomingInvite('declined')}
        />
      )}

      {profileOpen && (
        <ProfileModal
          profile={profile}
          account={account}
          onSaveLocal={updateProfile}
          onSaveCloud={saveAccountUpdates}
          onSignInGoogle={signInWithGoogle}
          onSignOut={signOutUser}
          onClose={() => setProfileOpen(false)}
        />
      )}

      {networkOpen && (
        <NetworkSettingsDrawer
          settings={networkSettings}
          isSignedIn={Boolean(account)}
          onSave={updateNetworkSettings}
          onClose={() => setNetworkOpen(false)}
        />
      )}

      {appMenuOpen && (
        <AppMenuDrawer
          account={account}
          onOpenShareModal={() => setShareOpen(true)}
          onClose={() => setAppMenuOpen(false)}
          onToast={showToast}
        />
      )}

      {shareOpen && (
        <ShareAppModal
          account={account}
          onClose={() => setShareOpen(false)}
          onToast={showToast}
        />
      )}

      {toast && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-4 py-2.5 rounded-lg bg-ink text-white text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
