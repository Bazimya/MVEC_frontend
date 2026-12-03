import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { avatarFor, clock, dayLabel, nameOf, ROLE_NAME } from './people';
import { resolveImageUrl } from '../../utils/imageUrl';

const attachmentUrl = (a) => (typeof a === 'string' ? a : a?.url || '');

function Bubble({ message, mine, onRetry }) {
  const read = (message.readByIds || []).some((id) => id !== message.senderId);
  return (
    <div className={`msg-bubble ${mine ? 'mine' : 'theirs'}${message.status === 'failed' ? ' failed' : ''}`}>
      <p>{message.content}</p>
      {(message.attachments || []).map(attachmentUrl).filter(Boolean).map((url) => <a key={url} href={resolveImageUrl(url)} target="_blank" rel="noreferrer">Attachment</a>)}
      <small>
        {message.status === 'sending' ? 'Sending…'
          : message.status === 'failed' ? <>Not sent. <button type="button" onClick={() => onRetry(message)}>Try again</button></>
            : <>{clock(message.createdAt)}{mine && <span className={read ? 'read' : ''} title={read ? 'Read' : 'Sent'} aria-label={read ? 'Read' : 'Sent'}>{read ? '✓✓' : '✓'}</span>}</>}
      </small>
    </div>
  );
}

/** The open conversation: who it is with, the messages, and the box to write in. */
export default function ChatThread({ person, myId, viewerRole, messages, loading, hasEarlier, loadingEarlier, onEarlier, onSend, onRetry, onBack, onProfile }) {
  const [text, setText] = useState('');
  const [below, setBelow] = useState(false); // something new arrived while reading older messages
  const scroller = useRef(null);
  const input = useRef(null);
  const stick = useRef(true);
  const anchor = useRef(null); // distance from the bottom, kept while older messages are added above
  const lastId = useRef('');

  const toBottom = () => { const el = scroller.current; if (el) el.scrollTop = el.scrollHeight; stick.current = true; setBelow(false); };

  // Opening another conversation starts at its newest message with an empty box.
  useEffect(() => { stick.current = true; lastId.current = ''; setText(''); setBelow(false); }, [person.id]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const newest = messages[messages.length - 1];
    if (anchor.current !== null && !loadingEarlier) {
      el.scrollTop = el.scrollHeight - anchor.current;
      anchor.current = null;
    } else if (newest && newest.id !== lastId.current) {
      if (stick.current || newest.senderId === myId) toBottom();
      else setBelow(true);
    }
    lastId.current = newest?.id || '';
  }, [messages, loadingEarlier, myId]);

  const onScroll = () => {
    const el = scroller.current;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (stick.current) setBelow(false);
  };

  const submit = (e) => {
    e?.preventDefault();
    const content = text.trim();
    if (!content) return;
    setText('');
    if (input.current) input.current.style.height = '';
    onSend(content);
  };

  const earlier = () => {
    const el = scroller.current;
    anchor.current = el.scrollHeight - el.scrollTop;
    onEarlier();
  };

  const write = (e) => {
    setText(e.target.value);
    e.target.style.height = 'auto';
    e.target.style.height = `${Math.min(e.target.scrollHeight, 132)}px`;
  };

  const name = nameOf(person, viewerRole);
  return (
    <section className="msg-thread" aria-label={`Conversation with ${name}`}>
      <header className="msg-head">
        <button type="button" className="msg-back" onClick={onBack} aria-label="Back to conversations"><Icon name="left" /></button>
        <button type="button" className="msg-who" onClick={onProfile}>
          <UserAvatar user={avatarFor(person, viewerRole)} size={42} />
          <span><b>{name}</b><small>{ROLE_NAME[person.role] || 'Account'}</small></span>
        </button>
        <button type="button" className="outline-btn compact-btn" onClick={onProfile}><Icon name="user" size={15} /> <span>View profile</span></button>
      </header>

      <div className="msg-scroll" ref={scroller} onScroll={onScroll} role="log" aria-live="polite">
        {loading && <div className="msg-center"><i className="dash-spinner" aria-hidden="true" /><span>Loading messages…</span></div>}
        {!loading && hasEarlier && <button type="button" className="msg-earlier" onClick={earlier} disabled={loadingEarlier}>{loadingEarlier ? 'Loading…' : 'Show earlier messages'}</button>}
        {!loading && !messages.length && <div className="msg-center"><b>Say hello to {name}</b><span>Your first message starts the conversation.</span></div>}
        {!loading && messages.map((m, i) => {
          const day = dayLabel(m.createdAt);
          return (
            <Fragment key={m.id}>
              {(i === 0 || dayLabel(messages[i - 1].createdAt) !== day) && <div className="msg-day"><span>{day}</span></div>}
              <Bubble message={m} mine={m.senderId === myId} onRetry={onRetry} />
            </Fragment>
          );
        })}
      </div>
      {below && <button type="button" className="msg-jump" onClick={toBottom}>New message ↓</button>}

      <form className="msg-compose" onSubmit={submit}>
        <textarea
          ref={input}
          rows={1}
          value={text}
          onChange={write}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e); }}
          placeholder="Write a message…"
          aria-label="Message"
          maxLength={4000}
        />
        <button type="submit" className="gradient-btn" disabled={!text.trim()} aria-label="Send message" title="Send (Enter). New line: Shift + Enter"><Icon name="arrow" size={17} /></button>
      </form>
    </section>
  );
}
