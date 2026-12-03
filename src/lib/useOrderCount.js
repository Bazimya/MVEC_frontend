import { useCallback, useEffect, useState } from 'react';
import { ordersApi } from '../API/orders';
import { getSocket } from '../services/socket';

// An order is "open" until it has been delivered or closed. (An unpaid order still counts:
// the buyer has something to do with it, and it leaves the count when paid-and-delivered or cancelled.)
const FINISHED = ['DELIVERED', 'COMPLETED', 'CANCELLED', 'REFUNDED', 'RETURNED', 'FAILED'];
export const isOpenOrder = (order) => !FINISHED.includes(order?.orderStatus);

/**
 * How many orders the signed-in buyer has right now: { open, total }. It reloads when the
 * page changes (so it is right after placing or cancelling an order), when a notification
 * arrives (every order step sends one), and every minute.
 */
export default function useOrderCount(enabled, refreshKey = '') {
  const [count, setCount] = useState({ open: 0, total: 0 });
  const load = useCallback(() => ordersApi.getMyOrders()
    .then(({ orders }) => setCount({ open: orders.filter(isOpenOrder).length, total: orders.length }))
    .catch(() => {}), []);

  useEffect(() => {
    if (!enabled) { setCount({ open: 0, total: 0 }); return undefined; }
    load();
    const socket = getSocket();
    socket?.on('notification', load);
    const timer = setInterval(load, 60000);
    return () => { socket?.off('notification', load); clearInterval(timer); };
  }, [enabled, load]);

  // Page changes (checkout, cancel, pay) refresh it without waiting for the minute.
  useEffect(() => { if (enabled && refreshKey) load(); }, [enabled, refreshKey, load]);
  return count;
}
