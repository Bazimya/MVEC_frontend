import { startTransition } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

/** Sign out and land on the home page. */
export default function useSignOut() {
  const { logout } = useAuth();
  const navigate = useNavigate();
  return () => {
    navigate('/');
    // The router moves in a transition. Signing out in one too means both apply together;
    // otherwise a sign-in-only page sees "no user" first and sends them to /login.
    startTransition(() => logout());
  };
}
