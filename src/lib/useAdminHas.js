import { useAuth } from '../context/AuthContext';
import { adminHas } from '../data/adminAccess';

/** `has('payouts.approve')`: may this administrator use that action? (The server decides too.) */
export default function useAdminHas() {
  const { user } = useAuth();
  return (key) => adminHas(user, key);
}
