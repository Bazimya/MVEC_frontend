import { useState } from 'react';
import Icon from './Icon';
import { userInitial } from '../data/accountMenu';
import { resolveImageUrl } from '../utils/imageUrl';

/**
 * The person's own photo if they added one, otherwise the first letter of their
 * name. A photo that fails to load falls back to the letter too.
 */
export default function UserAvatar({ user, size = 40 }) {
  const src = resolveImageUrl(user?.avatarUrl);
  const [failed, setFailed] = useState('');
  const initial = userInitial(user);
  return (
    <span className="user-avatar" style={{ '--avatar': `${size}px` }}>
      {src && failed !== src
        ? <img src={src} alt="" onError={() => setFailed(src)} />
        : initial ? <span aria-hidden="true">{initial}</span> : <Icon name="user" size={Math.round(size / 2)} />}
    </span>
  );
}
