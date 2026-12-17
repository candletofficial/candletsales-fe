import { useNavigate } from 'react-router-dom';
import { useOrderStatusReminders } from '../hooks/useOrderStatusReminders';

const STATUS_META = {
  pending: { label: 'Chờ xác nhận', className: 'bg-amber-100 text-amber-800' },
  confirmed: { label: 'Đã chấp nhận', className: 'bg-blue-100 text-blue-800' },
  shipping: { label: 'Đang giao hàng', className: 'bg-indigo-100 text-indigo-800' },
  returning: { label: 'Đang hoàn', className: 'bg-rose-100 text-rose-800' },
};

const daysSince = (date) => {
  if (!date) return null;
  return Math.floor((Date.now() - new Date(date).getTime()) / 86400000);
};

export default function OrderStatusReminder() {
  const navigate = useNavigate();
  const { orders, open, dismiss } = useOrderStatusReminders();

  if (!open || orders.length === 0) return null;

  const openOrder = (order) => {
    dismiss();
    navigate(`/admin/orders?q=${encodeURIComponent(order.orderId)}`);
  };

  return (
    <aside
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[90] w-[calc(100vw-2rem)] max-w-sm overflow-hidden rounded-2xl border border-amber-200 bg-white shadow-2xl"
    >
      <header className="flex items-start justify-between gap-3 bg-amber-50 px-4 py-3">
        <div className="flex items-start gap-2.5">
          <span className="material-symbols-outlined mt-0.5 text-[20px] text-amber-600">notifications_active</span>
          <div>
            <p className="text-[14px] font-extrabold text-stone-900">Cần cập nhật trạng thái</p>
            <p className="text-[12px] text-stone-600">
              {orders.length} đơn website / có link theo dõi quá 1 ngày chưa đổi trạng thái
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={dismiss}
          className="flex size-7 shrink-0 items-center justify-center rounded-full text-stone-500 hover:bg-amber-100"
          aria-label="Đóng nhắc nhở"
        >
          <span className="material-symbols-outlined text-[18px]">close</span>
        </button>
      </header>

      <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
        {orders.map((order) => {
          const meta = STATUS_META[order.delivery_status] || { label: order.delivery_status, className: 'bg-stone-100 text-stone-700' };
          const days = daysSince(order.delivery_status_updated_at || order.updatedAt);
          return (
            <li key={order._id}>
              <button
                type="button"
                onClick={() => openOrder(order)}
                className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left hover:bg-stone-50"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-[13px] font-bold text-stone-900">
                    {order.orderId}
                    {order.tracking_enabled && (
                      <span className="material-symbols-outlined text-[14px] text-teal-600" title="Có link theo dõi thông minh">link</span>
                    )}
                  </p>
                  <p className="truncate text-[11px] text-stone-500">
                    {order.customer_name || 'Khách lẻ'}
                    {days !== null && ` · đứng yên ${days} ngày`}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${meta.className}`}>{meta.label}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <footer className="flex justify-end gap-2 border-t border-stone-100 px-4 py-2.5">
        <button type="button" onClick={dismiss} className="rounded-lg px-3 py-1.5 text-[12px] font-semibold text-stone-600 hover:bg-stone-100">
          Để sau
        </button>
        <button
          type="button"
          onClick={() => { dismiss(); navigate('/admin/orders'); }}
          className="rounded-lg bg-amber-500 px-3 py-1.5 text-[12px] font-bold text-white hover:bg-amber-600"
        >
          Đến trang đơn hàng
        </button>
      </footer>
    </aside>
  );
}
