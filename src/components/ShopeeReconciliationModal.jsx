import { useEffect, useState } from 'react';
import { fundService } from '../services/fundService';
import { formatPrice } from '../utils/formatPrice';

const stateLabels = {
  pending: 'Chờ thanh toán',
  settled: 'Shopee đã thanh toán',
  closed: 'Đã đóng / hoàn / huỷ',
  unknown: 'Chưa xác định',
};

export default function ShopeeReconciliationModal({ onClose, onSuccess }) {
  const [status, setStatus] = useState(null);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fundService.getShopeeReconciliation()
      .then(response => setStatus(response.data.data))
      .catch(err => setError(err.response?.data?.message || 'Không tải được trạng thái đối soát'))
      .finally(() => setLoading(false));
  }, []);

  const run = async () => {
    setRunning(true);
    setError('');
    try {
      const response = await fundService.reconcileShopee({ full: true, lookbackDays: 400 });
      setReport(response.data.data);
      const refreshed = await fundService.getShopeeReconciliation();
      setStatus(refreshed.data.data);
      onSuccess?.();
    } catch (err) {
      setError(err.response?.data?.message || 'Không thể kiểm tra dữ liệu Pancake');
    } finally {
      setRunning(false);
    }
  };

  const rawStates = report
    ? Object.fromEntries(Object.keys(stateLabels).map(key => [key, {
        count: report.counts?.[key] || 0,
        amount: report.totals?.[key] || 0,
      }]))
    : status?.states || {};
  const states = {
    ...rawStates,
    pending: {
      count: Number(rawStates.pending?.count || 0)
        + Number((report ? report.counts?.expected : status?.states?.expected?.count) || 0),
      amount: Number(rawStates.pending?.amount || 0)
        + Number((report ? report.totals?.expected : status?.states?.expected?.amount) || 0),
    },
  };

  return (
    <div className="fixed inset-0 z-[110] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <section className="w-full max-w-2xl rounded-t-3xl bg-white shadow-2xl sm:rounded-3xl" role="dialog" aria-modal="true" aria-labelledby="shopee-reconciliation-title">
        <header className="flex items-center justify-between border-b border-slate-100 px-5 py-4 sm:px-6">
          <div>
            <h2 id="shopee-reconciliation-title" className="text-lg font-extrabold text-slate-900">Đối soát Shopee qua Pancake</h2>
            <p className="mt-0.5 text-xs text-slate-500">Tự ghi nhận khi Pancake chuyển đơn sang Đã đối soát</p>
          </div>
          <button type="button" onClick={onClose} className="flex size-9 items-center justify-center rounded-full text-slate-500 hover:bg-slate-100" aria-label="Đóng">
            <span className="material-symbols-outlined">close</span>
          </button>
        </header>

        <div className="max-h-[70dvh] overflow-y-auto p-5 sm:p-6">
          {loading ? <p className="py-8 text-center text-sm text-slate-500">Đang tải...</p> : (
            <>
              {!status?.configured && (
                <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
                  Chưa cấu hình kết nối Pancake. Hãy nhập API key và Shop ID trong phần Cài đặt.
                </div>
              )}
              {error && <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</div>}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {Object.entries(stateLabels).map(([key, label]) => (
                  <div key={key} className="rounded-2xl border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">{label}</p>
                    <p className="mt-1 text-base font-black text-slate-900">{formatPrice(states[key]?.amount || 0)}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{states[key]?.count || 0} đơn</p>
                  </div>
                ))}
              </div>
              {report && (
                <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  Đã kiểm tra {report.fetched} đơn, khớp {report.matched} đơn và cập nhật {report.changed || 0} khoản thanh toán. {report.missingLocal} đơn chưa có trong hệ thống.
                </div>
              )}
              <p className="mt-4 text-xs text-slate-500">
                Lần kiểm tra gần nhất: {status?.lastSync?.synced_at ? new Date(status.lastSync.synced_at).toLocaleString('vi-VN') : 'Chưa chạy'}
              </p>
            </>
          )}
        </div>

        <footer className="flex gap-3 border-t border-slate-100 px-5 py-4 sm:px-6">
          <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50">Đóng</button>
          <button type="button" onClick={run} disabled={running || loading || !status?.configured} className="flex-1 rounded-xl bg-[#ee4d2d] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#d84324] disabled:cursor-not-allowed disabled:opacity-50">
            {running ? 'Đang đối soát...' : 'Đối soát ngay'}
          </button>
        </footer>
      </section>
    </div>
  );
}
