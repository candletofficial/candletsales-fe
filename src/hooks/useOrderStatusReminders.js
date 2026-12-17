import { useCallback, useEffect, useState } from 'react';
import { orderService } from '../services/orderService';

// Shown once per app session (closing the tab or reopening the app shows it again).
const SESSION_KEY = 'orderStatusReminderDismissed';

export function useOrderStatusReminders() {
  const [orders, setOrders] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (sessionStorage.getItem(SESSION_KEY) === 'true') return undefined;
    let active = true;
    orderService.getStatusReminders()
      .then((res) => {
        const data = res.data?.data || [];
        if (active && data.length > 0) {
          setOrders(data);
          setOpen(true);
        }
      })
      .catch(() => {
        // A reminder is non-critical; ignore load failures.
      });
    return () => { active = false; };
  }, []);

  const dismiss = useCallback(() => {
    sessionStorage.setItem(SESSION_KEY, 'true');
    setOpen(false);
  }, []);

  return { orders, open, dismiss };
}
