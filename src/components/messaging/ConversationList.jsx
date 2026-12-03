import { useState } from 'react';
import Icon from '../Icon';
import UserAvatar from '../UserAvatar';
import { avatarFor, filterConversations, filtersFor, listTime, nameOf, otherIn, ROLE_NAME } from './people';

/** The left column: search, filters by kind of account, and the conversations. */
export default function ConversationList({ conversations, loading, selectedId, myId, viewerRole, onSelect, onNew }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const shown = filterConversations(conversations, { filter, query, myId, viewerRole });
  const unread = conversations.filter((c) => c.unreadCount > 0).length;

  return (
    <aside className="msg-side" aria-label="Conversations">
      <label className="msg-search">
        <Icon name="search" size={16} />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search conversations" aria-label="Search conversations" />
      </label>
      <div className="msg-filters" role="group" aria-label="Filter conversations">
        {filtersFor(conversations, myId).map(([key, label]) => (
          <button type="button" key={key} className={filter === key ? 'on' : ''} aria-pressed={filter === key} onClick={() => setFilter(key)}>
            {label}{key === 'unread' && unread > 0 ? ` (${unread})` : ''}
          </button>
        ))}
      </div>
      <div className="msg-list">
        {loading && [0, 1, 2, 3].map((n) => <div className="msg-item" key={n} aria-hidden="true"><span className="dash-skel msg-skel-dot" /><div><span className="dash-skel" /><span className="dash-skel" /></div></div>)}
        {!loading && !conversations.length && (
          <div className="msg-none"><b>No conversations yet</b><p>Start one with a seller, supplier or Ikiguzi support.</p><button type="button" className="gradient-btn compact-btn" onClick={onNew}>New message</button></div>
        )}
        {!loading && conversations.length > 0 && !shown.length && <div className="msg-none"><b>Nothing matches</b><p>Try another name or filter.</p></div>}
        {shown.map((c) => {
          const person = otherIn(c, myId);
          return (
            <button type="button" key={c.id} className={`msg-item${selectedId === c.id ? ' selected' : ''}${c.unreadCount > 0 ? ' unread' : ''}`} aria-current={selectedId === c.id ? 'true' : undefined} onClick={() => onSelect(c.id)}>
              <UserAvatar user={avatarFor(person, viewerRole)} size={44} />
              <div>
                <span className="msg-line"><b>{nameOf(person, viewerRole)}</b><time>{listTime(c.lastMessageAt)}</time></span>
                <small>{ROLE_NAME[person.role] || 'Account'}{['vendor', 'supplier'].includes(person.role) && person.fullName && person.fullName !== person.companyName ? ` · ${person.fullName}` : ''}</small>
                <span className="msg-line"><p>{c.lastMessage || 'No messages yet'}</p>{c.unreadCount > 0 && <em aria-label={`${c.unreadCount} unread`}>{c.unreadCount > 99 ? '99+' : c.unreadCount}</em>}</span>
              </div>
            </button>
          );
        })}
      </div>
    </aside>
  );
}
