import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Flag,
  Loader2,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  Users,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  CloudUserProfile,
  HUMMI_ADMIN_EMAIL,
  ReportRecord,
  SupportTicketRecord,
} from '../lib/userService';
import { DirectChatSummary, DirectMessageRecord } from '../shared/types';
import { resolveAvatarUrl } from '../utils/avatarPresets';
import { formatLastSeen, isUserOnline } from '../utils/presence';
import { formatClockTime } from '../utils/storage';

/**
 * SECURITY & PRIVACY NOTICE:
 * - Access to this dashboard is strictly restricted to the verified app owner
 *   account (`aldybhsn286@gmail.com`) BOTH in the UI and server-side in `firestore.rules`
 *   via `isAdmin() == (request.auth.token.email_verified == true && request.auth.token.email == 'aldybhsn286@gmail.com')`.
 * - Inspecting direct user messages is intended SOLELY for abuse moderation and
 *   resolving reported safety violations. Never disclose private user conversations
 *   or store unencrypted copies outside HUMMi.
 */

type AdminTab = 'users' | 'messages' | 'reports' | 'support';

interface AdminDashboardViewProps {
  currentEmail?: string | null;
  onBack: () => void;
  onToast: (msg: string) => void;
}

export function AdminDashboardView({
  currentEmail,
  onBack,
  onToast,
}: AdminDashboardViewProps) {
  const isOwner = (currentEmail || '').toLowerCase() === HUMMI_ADMIN_EMAIL.toLowerCase();
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [loading, setLoading] = useState(false);

  const [users, setUsers] = useState<CloudUserProfile[]>([]);
  const [chats, setChats] = useState<DirectChatSummary[]>([]);
  const [selectedChatId, setSelectedChatId] = useState<string>('');
  const [chatMessages, setChatMessages] = useState<DirectMessageRecord[]>([]);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  const loadTabData = async (tab: AdminTab) => {
    if (!isOwner) return;
    setLoading(true);
    try {
      if (tab === 'users') {
        const snap = await getDocs(query(collection(db, 'users'), limit(100)));
        const list = snap.docs.map((d) => d.data() as CloudUserProfile);
        list.sort((a, b) => (b.lastSeen || 0) - (a.lastSeen || 0));
        setUsers(list);
      } else if (tab === 'messages') {
        const snap = await getDocs(query(collection(db, 'directChats'), limit(50)));
        const list = snap.docs.map((d) => {
          const data = d.data() as {
            chatId: string;
            participantA: string;
            participantB: string;
            participantUids: string[];
            lastMessageText: string;
            lastMessageKind: DirectChatSummary['lastMessageKind'];
            lastMessageAt: number;
            lastSenderUid: string;
          };
          return {
            chatId: data.chatId || d.id,
            participantA: data.participantA,
            participantB: data.participantB,
            participantUids: data.participantUids,
            peerUid: data.participantB,
            peerUsername: '',
            peerDisplayName: `${data.participantA.slice(0, 6)} ↔ ${data.participantB.slice(0, 6)}`,
            peerPhotoURL: '',
            lastMessageText: data.lastMessageText || '',
            lastMessageKind: data.lastMessageKind || 'text',
            lastMessageAt: data.lastMessageAt || 0,
            lastSenderUid: data.lastSenderUid || '',
          } satisfies DirectChatSummary;
        });
        list.sort((a, b) => b.lastMessageAt - a.lastMessageAt);
        setChats(list);
      } else if (tab === 'reports') {
        const snap = await getDocs(query(collection(db, 'reports'), limit(60)));
        setReports(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReportRecord, 'id'>) })));
      } else if (tab === 'support') {
        const snap = await getDocs(query(collection(db, 'supportTickets'), limit(60)));
        setTickets(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<SupportTicketRecord, 'id'>) }))
        );
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'تعذر تحميل بيانات لوحة التحكم.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadTabData(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, isOwner]);

  const handleInspectChat = async (chatId: string) => {
    setSelectedChatId(chatId);
    setMessagesLoading(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'directChats', chatId, 'messages'), orderBy('timestamp', 'desc'), limit(50))
      );
      const msgs = snap.docs.map((d) => d.data() as DirectMessageRecord).reverse();
      setChatMessages(msgs);
    } catch {
      onToast('تعذر تحميل رسائل هذه المحادثة.');
    } finally {
      setMessagesLoading(false);
    }
  };

  const handleAdminDeleteMessage = async (chatId: string, messageId: string) => {
    try {
      await deleteDoc(doc(db, 'directChats', chatId, 'messages', messageId));
      setChatMessages((prev) => prev.filter((m) => m.id !== messageId));
      onToast('تم حذف الرسالة المخالفة');
    } catch {
      onToast('تعذر حذف الرسالة.');
    }
  };

  const handleUpdateReportStatus = async (reportId: string, status: 'reviewed' | 'dismissed') => {
    try {
      await updateDoc(doc(db, 'reports', reportId), { status });
      setReports((prev) => prev.map((r) => (r.id === reportId ? { ...r, status } : r)));
      onToast(status === 'reviewed' ? 'تم تحديد البلاغ كمُراجع' : 'تم تجاهل البلاغ');
    } catch {
      onToast('تعذر تحديث حالة البلاغ.');
    }
  };

  const handleReplyTicket = async (ticketId: string) => {
    const reply = (replyDrafts[ticketId] || '').trim();
    if (!reply) return;
    try {
      await updateDoc(doc(db, 'supportTickets', ticketId), {
        adminReply: reply.slice(0, 2000),
        status: 'replied',
        updatedAt: serverTimestamp(),
      });
      setTickets((prev) =>
        prev.map((t) => (t.id === ticketId ? { ...t, adminReply: reply, status: 'replied' } : t))
      );
      setReplyDrafts((prev) => ({ ...prev, [ticketId]: '' }));
      onToast('تم حفظ الرد على تذكرة الدعم');
    } catch {
      onToast('تعذر حفظ الرد.');
    }
  };

  if (!isOwner) {
    return (
      <div dir="rtl" className="min-h-full bg-[#0B141A] text-ink flex flex-col items-center justify-center p-6 text-center">
        <ShieldAlert className="w-12 h-12 text-red-400 mb-3" />
        <h2 className="text-lg font-bold">الدخول مرفوض</h2>
        <p className="text-xs text-ink-muted mt-1 max-w-xs">
          هذه اللوحة مخصصة لمالك التطبيق فقط.
        </p>
        <button
          type="button"
          onClick={onBack}
          className="mt-5 px-5 py-2.5 rounded-full bg-[#25D366] text-[#0B141A] text-xs font-bold cursor-pointer"
        >
          رجوع
        </button>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-full bg-[#0B141A] text-ink pb-24">
      <header className="sticky top-0 z-20 flex items-center justify-between px-4 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0F1C24] border-b border-white/5">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center cursor-pointer"
            aria-label="رجوع"
          >
            <ArrowRight className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-base font-bold text-[#25D366]">لوحة تحكم المالك — HUMMi</h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadTabData(activeTab)}
          className="w-9 h-9 rounded-full hover:bg-white/10 text-ink-muted hover:text-[#25D366] flex items-center justify-center cursor-pointer"
          title="تحديث البيانات"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </header>

      {/* Privacy & Security Notice */}
      <div className="max-w-3xl mx-auto px-4 pt-4">
        <div className="rounded-2xl bg-amber-950/35 border border-amber-500/35 px-4 py-3 flex items-start gap-2.5 text-[11.5px] text-amber-200 leading-relaxed">
          <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p>
            <strong>تنبيه الخصوصية والأمان:</strong> هذه اللوحة محصورة بقواعد Firestore لحساب المالك ({HUMMI_ADMIN_EMAIL}). استخدم مراجعة الرسائل فقط لمعالجة البلاغات وحذف المحتوى المخالف.
          </p>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-4 gap-2 mt-4">
          {(
            [
              { id: 'users', label: 'المستخدمون', icon: Users },
              { id: 'messages', label: 'الرسائل', icon: MessageSquare },
              { id: 'reports', label: 'البلاغات', icon: Flag },
              { id: 'support', label: 'الدعم', icon: Send },
            ] as { id: AdminTab; label: string; icon: typeof Users }[]
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`py-2.5 px-2 rounded-xl text-xs font-bold flex flex-col sm:flex-row items-center justify-center gap-1.5 cursor-pointer border transition-colors ${
                  active
                    ? 'bg-[#0A332C] border-[#25D366]/60 text-[#25D366]'
                    : 'bg-[#182329] border-white/5 text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="mt-4 space-y-3">
          {loading ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs text-ink-muted">
              <Loader2 className="w-4 h-4 animate-spin text-[#25D366]" />
              <span>جاري التحميل…</span>
            </div>
          ) : activeTab === 'users' ? (
            users.length === 0 ? (
              <p className="text-center text-xs text-ink-muted py-10">لا يوجد مستخدمون مسجلون بعد.</p>
            ) : (
              <div className="rounded-2xl bg-[#182329] border border-white/5 divide-y divide-white/5 overflow-hidden">
                {users.map((u) => {
                  const online = isUserOnline(u.lastSeen);
                  const avatar = resolveAvatarUrl(u.photoURL);
                  return (
                    <div key={u.uid} className="px-4 py-3 flex items-center gap-3">
                      <div className="relative w-11 h-11 rounded-full overflow-hidden bg-[#22323A] shrink-0 flex items-center justify-center">
                        {avatar ? (
                          <img src={avatar} alt={u.displayName} className="w-full h-full object-cover" />
                        ) : (
                          <span className="text-sm font-bold text-[#25D366]">
                            {(u.displayName || 'U').slice(0, 1).toUpperCase()}
                          </span>
                        )}
                        {online && (
                          <span className="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-[#25D366] ring-2 ring-[#182329]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p dir="auto" data-no-translate="true" className="text-sm font-bold text-ink truncate">
                          {u.displayName}
                        </p>
                        <p dir="ltr" className="text-xs text-[#25D366] text-right font-mono truncate">
                          @{u.username}
                        </p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className={`text-[11px] font-semibold ${online ? 'text-[#25D366]' : 'text-ink-muted'}`}>
                          {online ? 'متصل الآن' : formatLastSeen(u.lastSeen, false) || 'غير معروف'}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : activeTab === 'messages' ? (
            <div className="space-y-3">
              <div className="rounded-2xl bg-[#182329] border border-white/5 divide-y divide-white/5 overflow-hidden">
                {chats.length === 0 ? (
                  <p className="text-center text-xs text-ink-muted py-10">لا توجد محادثات مسجلة بعد.</p>
                ) : (
                  chats.map((c) => (
                    <button
                      key={c.chatId}
                      type="button"
                      onClick={() => void handleInspectChat(c.chatId)}
                      className={`w-full px-4 py-3 text-right flex items-center justify-between gap-3 cursor-pointer hover:bg-white/5 ${
                        selectedChatId === c.chatId ? 'bg-[#0A332C]/60' : ''
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-mono text-[#25D366] truncate" dir="ltr">
                          {c.chatId}
                        </p>
                        <p data-no-translate="true" className="text-xs text-ink-muted truncate mt-0.5">
                          {c.lastMessageText || '—'}
                        </p>
                      </div>
                      <span className="text-[10px] text-ink-muted font-mono shrink-0">
                        {c.lastMessageAt ? formatClockTime(c.lastMessageAt) : ''}
                      </span>
                    </button>
                  ))
                )}
              </div>

              {selectedChatId && (
                <div className="rounded-2xl bg-[#121B21] border border-white/10 p-4 space-y-2.5">
                  <div className="flex items-center justify-between border-b border-white/5 pb-2">
                    <p className="text-xs font-bold text-ink">سلسلة المحادثة: {selectedChatId}</p>
                    <button
                      type="button"
                      onClick={() => setSelectedChatId('')}
                      className="text-[11px] text-ink-muted hover:text-ink cursor-pointer"
                    >
                      إغلاق
                    </button>
                  </div>
                  {messagesLoading ? (
                    <p className="text-xs text-ink-muted py-4 text-center">جاري تحميل الرسائل…</p>
                  ) : chatMessages.length === 0 ? (
                    <p className="text-xs text-ink-muted py-4 text-center">لا توجد رسائل في هذه المحادثة.</p>
                  ) : (
                    <div className="space-y-2 max-h-96 overflow-y-auto scrollbar-quiet">
                      {chatMessages.map((m) => (
                        <div
                          key={m.id}
                          className="p-2.5 rounded-xl bg-[#182329] border border-white/5 flex items-start justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="font-semibold text-[#25D366]">
                              {m.senderName}{' '}
                              <span className="text-[10px] text-ink-muted font-mono">
                                ({formatClockTime(m.timestamp)})
                              </span>
                            </p>
                            <p className="text-ink mt-0.5 break-words">
                              {m.deletedForAll ? '🚫 رسالة محذوفة' : m.text || m.mediaName || `[${m.kind}]`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleAdminDeleteMessage(selectedChatId, m.id)}
                            className="p-1.5 rounded-lg bg-red-950/40 text-red-400 hover:bg-red-900/50 cursor-pointer shrink-0"
                            title="حذف الرسالة"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : activeTab === 'reports' ? (
            reports.length === 0 ? (
              <p className="text-center text-xs text-ink-muted py-10">لا توجد بلاغات حالياً.</p>
            ) : (
              <div className="space-y-3">
                {reports.map((r) => (
                  <div key={r.id} className="rounded-2xl bg-[#182329] border border-white/5 p-4 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-ink">
                        بلاغ ضد: {r.reportedDisplayName}{' '}
                        <span dir="ltr" className="font-mono text-[#25D366]">
                          @{r.reportedUsername}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.status === 'open'
                            ? 'bg-red-950/60 text-red-300'
                            : r.status === 'reviewed'
                            ? 'bg-emerald-950/60 text-emerald-300'
                            : 'bg-white/10 text-ink-muted'
                        }`}
                      >
                        {r.status === 'open' ? 'مفتوح' : r.status === 'reviewed' ? 'تمت المراجعة' : 'مُتجاهل'}
                      </span>
                    </div>
                    <p className="text-ink-muted">{r.reason}</p>
                    {r.status === 'open' && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => void handleUpdateReportStatus(r.id, 'reviewed')}
                          className="px-3 py-1.5 rounded-lg bg-[#00A884]/20 text-[#25D366] font-semibold cursor-pointer"
                        >
                          تحديد كمُراجع
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdateReportStatus(r.id, 'dismissed')}
                          className="px-3 py-1.5 rounded-lg bg-white/5 text-ink-muted font-semibold cursor-pointer"
                        >
                          تجاهل
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )
          ) : tickets.length === 0 ? (
            <p className="text-center text-xs text-ink-muted py-10">لا توجد تذاكر دعم حالياً.</p>
          ) : (
            <div className="space-y-3">
              {tickets.map((t) => (
                <div key={t.id} className="rounded-2xl bg-[#182329] border border-white/5 p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-bold text-ink truncate">{t.subject}</p>
                      <p className="text-[11px] text-[#25D366]">
                        {t.senderName} (@{t.senderUsername})
                      </p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                        t.status === 'replied'
                          ? 'bg-emerald-950/60 text-emerald-300'
                          : 'bg-amber-950/60 text-amber-300'
                      }`}
                    >
                      {t.status === 'replied' ? 'تم الرد' : 'جديد'}
                    </span>
                  </div>
                  <p className="text-ink-muted leading-relaxed">{t.message}</p>
                  {t.adminReply && (
                    <div className="p-2.5 rounded-xl bg-[#0A332C]/60 border border-[#25D366]/25 text-emerald-200">
                      <strong>رد الإدارة:</strong> {t.adminReply}
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={replyDrafts[t.id] || ''}
                      onChange={(e) =>
                        setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                      }
                      placeholder="اكتب رد الإدارة…"
                      className="flex-1 h-9 px-3 rounded-xl bg-[#1F2C34] border border-white/10 text-xs text-ink focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleReplyTicket(t.id)}
                      className="px-3.5 h-9 rounded-xl bg-[#25D366] text-[#0B141A] text-xs font-bold cursor-pointer"
                    >
                      إرسال
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
