import React from 'react';

const currency = value => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')} ₫`;
const percent = value => `${(Number(value) || 0).toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
const count = value => (Number(value) || 0).toLocaleString('vi-VN');

export default function DetailedAnalysisModal({ isOpen, onClose, data, periodLabel }) {
  const orders = Array.isArray(data?.allOrders) ? data.allOrders : [];
  const hasOrderDetails = Array.isArray(data?.allOrders);
  const isCancelled = order => order.status === 'cancelled' || order.delivery_status === 'cancelled';
  const isReturned = order => order.status === 'returned' || ['returning', 'returned', 'failed'].includes(order.delivery_status);

  const totalRevenue = Number(data?.totalRevenue || 0);
  const realProfit = Number(data?.realProfit || 0);
  const totalOrders = hasOrderDetails ? orders.length : Number(data?.newOrders || 0) + Number(data?.returnedOrders || 0);
  const cancelledOrders = hasOrderDetails ? orders.filter(isCancelled).length : Number(data?.cancelledOrders || 0);
  const returnedOrders = hasOrderDetails ? orders.filter(order => !isCancelled(order) && isReturned(order)).length : Number(data?.returnedOrders || 0);
  const replacementOrders = hasOrderDetails ? orders.filter(order => order.is_replacement).length : Number(data?.replacementOrders || 0);
  const seedingOrders = hasOrderDetails ? orders.filter(order => order.is_seeding).length : 0;
  const completedOrders = hasOrderDetails
    ? orders.filter(order => !isCancelled(order) && !isReturned(order) && !order.is_replacement && !order.is_seeding).length
    : Number(data?.newOrders || 0);
  const averageOrderValue = completedOrders > 0 ? totalRevenue / completedOrders : 0;
  const profitMargin = totalRevenue > 0 ? (realProfit / totalRevenue) * 100 : 0;

  const costs = [
    { label: 'Giá vốn', amount: data?.cogs, color: '#169B62' },
    { label: 'Quảng cáo', amount: data?.adCost, color: 'var(--admin-theme-primary, #4A2C2A)' },
    { label: 'Vận chuyển', amount: data?.logisticsCost, color: '#E5A900' },
    { label: 'Hoàn hàng', amount: data?.returnCost, color: '#DB4D4D' },
    { label: 'Giao bù', amount: data?.replacementCost, color: '#7648D8' },
    { label: 'Affiliate', amount: data?.affiliateFee, color: '#64748B' },
  ].map(item => ({ ...item, amount: Number(item.amount) || 0 }));
  const totalCosts = costs.reduce((sum, item) => sum + item.amount, 0);

  if (!isOpen || !data) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm sm:p-5 animate-[fadeIn_0.2s_ease]">
      <section role="dialog" aria-modal="true" aria-labelledby="business-performance-title" className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-[20px] border border-outline-variant/70 bg-surface-container-lowest shadow-[0_24px_70px_rgba(28,20,16,.22)]">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-outline-variant/60 bg-white px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-container text-primary"><span className="material-symbols-outlined text-[21px]">query_stats</span></span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Báo cáo kinh doanh</p>
              <h2 id="business-performance-title" className="mt-1 text-[18px] font-bold tracking-[-.025em] text-on-surface sm:text-[20px]">Hiệu quả kinh doanh</h2>
              <p className="mt-1 truncate text-xs text-on-surface-variant">Kỳ báo cáo: <strong className="font-semibold text-primary">{periodLabel}</strong></p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng báo cáo hiệu quả kinh doanh" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-outline-variant/70 bg-white text-on-surface-variant transition hover:bg-surface-container-low hover:text-on-surface"><span className="material-symbols-outlined text-[19px]">close</span></button>
        </header>

        <main className="flex-1 space-y-5 overflow-y-auto bg-surface-container-low/60 p-4 sm:p-6">
          <section aria-label="Chỉ số kinh doanh" className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard label="Doanh thu" value={currency(totalRevenue)} icon="payments" tone="primary" />
            <MetricCard label="Lợi nhuận thực" value={currency(realProfit)} icon="account_balance_wallet" tone={realProfit < 0 ? 'negative' : 'success'} />
            <MetricCard label="Biên lợi nhuận" value={percent(profitMargin)} icon="monitoring" tone={profitMargin < 0 ? 'negative' : 'success'} />
            <MetricCard label="Giá trị TB / đơn" value={currency(averageOrderValue)} icon="receipt_long" tone="neutral" />
          </section>

          <section className="rounded-2xl border border-outline-variant/70 bg-white p-4 shadow-[0_2px_10px_rgba(44,24,16,.035)] sm:p-5">
            <header className="mb-4 flex items-end justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Đơn hàng</p><h3 className="mt-1 text-[17px] font-bold tracking-[-.025em] text-on-surface">Tình hình xử lý</h3></div>
              <span className="text-xs font-medium text-on-surface-variant">{count(totalOrders)} đơn trong kỳ</span>
            </header>
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">
              <OrderMetric label="Hoàn tất" value={completedOrders} tone="success" />
              <OrderMetric label="Đã huỷ" value={cancelledOrders} tone="neutral" />
              <OrderMetric label="Hoàn hàng" value={returnedOrders} tone="warning" />
              <OrderMetric label="Giao bù" value={replacementOrders} tone="primary" />
              <OrderMetric label="Seeding" value={seedingOrders} tone="neutral" />
            </dl>
          </section>

          <section className="rounded-2xl border border-outline-variant/70 bg-white p-4 shadow-[0_2px_10px_rgba(44,24,16,.035)] sm:p-5">
            <header className="mb-4 flex items-end justify-between gap-3">
              <div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Chi phí</p><h3 className="mt-1 text-[17px] font-bold tracking-[-.025em] text-on-surface">Cơ cấu chi phí chính</h3></div>
              <strong className="text-[14px] font-extrabold tabular-nums text-on-surface">{currency(totalCosts)}</strong>
            </header>
            <div className="grid gap-x-6 sm:grid-cols-2">
              {costs.map(item => <div key={item.label} className="flex items-center justify-between gap-3 border-b border-outline-variant/40 py-3 last:border-0 sm:nth-last-2:border-0">
                <span className="flex min-w-0 items-center gap-2 text-[12px] font-medium text-on-surface-variant"><span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: item.color }} />{item.label}</span>
                <strong className="shrink-0 text-[12px] font-bold tabular-nums text-on-surface">{currency(item.amount)}</strong>
              </div>)}
            </div>
            <p className="mt-3 border-t border-outline-variant/50 pt-3 text-[10px] leading-relaxed text-on-surface-variant">Lợi nhuận thực được tính từ doanh thu sau khi trừ giá vốn, quảng cáo, vận chuyển, hoàn hàng, giao bù và Affiliate.</p>
          </section>
        </main>
      </section>
    </div>
  );
}

function MetricCard({ label, value, icon, tone }) {
  const tones = {
    primary: 'bg-primary-container text-primary',
    success: 'bg-emerald-50 text-emerald-700',
    negative: 'bg-rose-50 text-rose-700',
    neutral: 'bg-surface-container-low text-on-surface-variant',
  };
  return (
    <article className="rounded-2xl border border-outline-variant/70 bg-white p-3.5 shadow-[0_2px_10px_rgba(44,24,16,.035)] sm:p-4">
      <header className="flex items-center gap-2"><span className={'grid h-8 w-8 shrink-0 place-items-center rounded-lg ' + tones[tone]}><span className="material-symbols-outlined text-[17px]">{icon}</span></span><h3 className="text-[11px] font-semibold text-on-surface-variant">{label}</h3></header>
      <strong className="mt-3 block truncate text-[16px] font-extrabold tracking-[-.02em] text-on-surface sm:text-[18px]">{value}</strong>
    </article>
  );
}

function OrderMetric({ label, value, tone }) {
  const colors = {
    success: 'text-emerald-700 bg-emerald-50',
    warning: 'text-amber-700 bg-amber-50',
    primary: 'text-primary bg-primary-container',
    neutral: 'text-on-surface-variant bg-surface-container-low',
  };
  return <div className="rounded-xl border border-outline-variant/40 p-3"><dt className="text-[10px] font-semibold text-on-surface-variant">{label}</dt><dd className={'mt-1 inline-flex rounded-lg px-2 py-1 text-[15px] font-extrabold tabular-nums ' + colors[tone]}>{count(value)}</dd></div>;
}
