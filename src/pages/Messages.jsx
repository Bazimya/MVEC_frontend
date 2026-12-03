import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import Icon from "../components/Icon";
import ConversationList from "../components/messaging/ConversationList";
import ChatThread from "../components/messaging/ChatThread";
import NewMessageDialog from "../components/messaging/NewMessageDialog";
import ProfilePanel from "../components/messaging/ProfilePanel";
import { nameOf, otherIn } from "../components/messaging/people";
import { useAuth } from "../context/AuthContext";
import { conversationsApi, normalizeMessage } from "../API/conversations";
import { extractErrorMessage } from "../API/client";
import { getSocket } from "../services/socket";
import useMediaQuery from "../lib/useMediaQuery";

const newestFirst = (list) => [...list].sort((a, b) => new Date(b.lastMessageAt || b.createdAt) - new Date(a.lastMessageAt || a.createdAt));
const merge = (older, newer) => {
  const seen = new Set(newer.map((m) => m.id));
  return [...older.filter((m) => !seen.has(m.id)), ...newer];
};

export default function Messages() {
  const { user } = useAuth();
  const phone = useMediaQuery("(max-width: 820px)");
  const wanted = useLocation().state?.conversationId;

  const [conversations, setConversations] = useState([]);
  const [viewerId, setViewerId] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [thread, setThread] = useState({ id: null, messages: [], page: 1, pages: 1, loading: false });
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [error, setError] = useState("");
  const [composing, setComposing] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const selectedRef = useRef(null);
  const knownRef = useRef(new Set());

  const myId = viewerId || user?.id;
  const selected = conversations.find((c) => c.id === selectedId) || null;
  const person = selected ? otherIn(selected, myId) : null;

  const loadConversations = useCallback(() => conversationsApi.getAll().then((res) => {
    const list = res.conversations || [];
    setViewerId(res.viewerId || "");
    setConversations(list);
    return list;
  }), []);

  useEffect(() => { selectedRef.current = selectedId; setShowProfile(false); }, [selectedId]);
  useEffect(() => { knownRef.current = new Set(conversations.map((c) => c.id)); }, [conversations]);

  // First load: open the conversation we were sent to, or (on a wide screen) the latest.
  useEffect(() => {
    loadConversations()
      .then((list) => {
        const target = list.find((c) => c.id === wanted) || (window.matchMedia("(max-width: 820px)").matches ? null : list[0]);
        if (target) setSelectedId(target.id);
      })
      .catch((err) => setError(extractErrorMessage(err)))
      .finally(() => setLoadingList(false));
  }, [loadConversations, wanted]);

  const markRead = useCallback((id) => conversationsApi.markRead(id).then(() => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
  }).catch(() => null), []);

  useEffect(() => {
    if (!selectedId) { setThread({ id: null, messages: [], page: 1, pages: 1, loading: false }); return; }
    setThread({ id: selectedId, messages: [], page: 1, pages: 1, loading: true });
    setError("");
    conversationsApi.getMessages(selectedId)
      .then((res) => setThread((t) => (t.id === selectedId ? { ...t, messages: merge(res.messages, t.messages), pages: res.meta?.pages || 1, loading: false } : t)))
      .catch((err) => { setError(extractErrorMessage(err)); setThread((t) => (t.id === selectedId ? { ...t, loading: false } : t)); });
    markRead(selectedId);
  }, [selectedId, markRead]);

  // Live updates over the shared socket.
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;
    const onNewMessage = ({ conversationId, message: raw }) => {
      const message = normalizeMessage(raw);
      if (message.senderId === myId) return; // ours is already on screen
      if (!knownRef.current.has(conversationId)) { loadConversations().catch(() => null); return; }
      const open = conversationId === selectedRef.current;
      setConversations((prev) => newestFirst(prev.map((c) => (c.id === conversationId
        ? { ...c, lastMessage: message.content, lastMessageAt: message.createdAt, unreadCount: open ? 0 : (c.unreadCount || 0) + 1 }
        : c))));
      if (open) {
        setThread((t) => (t.messages.some((m) => m.id === message.id) ? t : { ...t, messages: [...t.messages, message] }));
        markRead(conversationId);
      }
    };
    const onRead = ({ conversationId, readerId }) => {
      if (readerId === myId || conversationId !== selectedRef.current) return;
      setThread((t) => ({ ...t, messages: t.messages.map((m) => ({ ...m, readByIds: [...new Set([...(m.readByIds || []), String(readerId)])] })) }));
    };
    socket.on("new_message", onNewMessage);
    socket.on("messages_read", onRead);
    return () => {
      socket.off("new_message", onNewMessage);
      socket.off("messages_read", onRead);
    };
  }, [myId, loadConversations, markRead]);

  const deliver = async (conversationId, draft) => {
    const patch = (fn) => setThread((t) => (t.id === conversationId ? { ...t, messages: fn(t.messages) } : t));
    try {
      const res = await conversationsApi.sendMessage(conversationId, { content: draft.content });
      patch((list) => list.map((m) => (m.id === draft.id ? res.message : m)));
      setConversations((prev) => newestFirst(prev.map((c) => (c.id === conversationId ? { ...c, lastMessage: draft.content, lastMessageAt: res.message.createdAt } : c))));
    } catch (err) {
      setError(extractErrorMessage(err));
      patch((list) => list.map((m) => (m.id === draft.id ? { ...m, status: "failed" } : m)));
    }
  };

  const send = (content) => {
    const draft = { id: `temp-${Date.now()}`, conversationId: selectedId, senderId: myId, content, createdAt: new Date().toISOString(), readByIds: [myId], status: "sending" };
    setError("");
    setThread((t) => ({ ...t, messages: [...t.messages, draft] }));
    deliver(selectedId, draft);
  };

  const retry = (draft) => {
    setError("");
    setThread((t) => ({ ...t, messages: t.messages.map((m) => (m.id === draft.id ? { ...m, status: "sending" } : m)) }));
    deliver(draft.conversationId, draft);
  };

  const loadEarlier = async () => {
    const id = selectedId;
    setLoadingEarlier(true);
    try {
      const res = await conversationsApi.getMessages(id, thread.page + 1);
      setThread((t) => (t.id === id ? { ...t, messages: merge(res.messages, t.messages), page: t.page + 1, pages: res.meta?.pages || t.pages } : t));
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setLoadingEarlier(false);
    }
  };

  const start = async (contact) => {
    const res = await conversationsApi.create({ recipientId: contact.id });
    setConversations((prev) => (prev.some((c) => c.id === res.conversation.id) ? prev : [{ ...res.conversation, unreadCount: 0 }, ...prev]));
    setSelectedId(res.conversation.id);
    setComposing(false);
  };

  return (
    <div className={`msg-page${selected ? " has-open" : ""}`}>
      <div className="dash-page-head">
        <div>
          <span className="eyebrow">MESSAGES</span>
          <h1>Messages</h1>
          <p>Talk with sellers, suppliers, customers, delivery people and Ikiguzi.</p>
        </div>
        <button type="button" className="gradient-btn" onClick={() => setComposing(true)}><Icon name="edit" size={16} /> New message</button>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}

      <div className="msg">
        {(!phone || !selected) && (
          <ConversationList conversations={conversations} loading={loadingList} selectedId={selectedId} myId={myId} viewerRole={user.role} onSelect={setSelectedId} onNew={() => setComposing(true)} />
        )}
        {selected ? (
          <ChatThread
            person={person} myId={myId} viewerRole={user.role}
            messages={thread.id === selectedId ? thread.messages : []}
            loading={thread.id !== selectedId || thread.loading}
            hasEarlier={thread.page < thread.pages} loadingEarlier={loadingEarlier} onEarlier={loadEarlier}
            onSend={send} onRetry={retry} onBack={() => setSelectedId(null)} onProfile={() => setShowProfile(true)}
          />
        ) : !phone && (
          <section className="msg-thread"><div className="msg-center"><b>Select a conversation</b><span>Choose a chat on the left, or start a new one.</span></div></section>
        )}
        {showProfile && person?.id && <ProfilePanel key={person.id} viewer={user} personId={person.id} fallbackName={nameOf(person, user.role)} onClose={() => setShowProfile(false)} />}
      </div>

      {composing && <NewMessageDialog user={user} onPick={start} onClose={() => setComposing(false)} />}
    </div>
  );
}
