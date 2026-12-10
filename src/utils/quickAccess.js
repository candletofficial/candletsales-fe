export const QUICK_ACCESS_EVENT = 'candlet:dashboard-quick-access-change';
export const DEFAULT_QUICK_ACCESS = [
  { key: 'dashboard-top', label: 'Tổng quan', target: 'dashboard-top' },
  { key: 'dashboard-performance', label: 'Hiệu suất', target: 'dashboard-performance' },
  { key: 'dashboard-finance', label: 'Chi phí', target: 'dashboard-finance' },
  { key: 'dashboard-channels', label: 'Kênh bán', target: 'dashboard-channels' },
  { key: 'dashboard-products', label: 'Sản phẩm', target: 'dashboard-products' },
  { key: 'dashboard-report', label: 'Báo cáo' },
  { key: 'dashboard-settings', label: 'Cài đặt', to: '/admin/settings' },
];

export function notifyQuickAccessChanged(items) {
  window.dispatchEvent(new CustomEvent(QUICK_ACCESS_EVENT, { detail: items }));
}
