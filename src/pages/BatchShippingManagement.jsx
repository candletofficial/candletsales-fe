import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { orderService } from '../services/orderService';
import { SHIPPING_CARRIERS, getShippingCarrier, getTrackingNumber, inferLegacyCarrier } from '../utils/shippingCarriers';
import { printInvoicesBatch, printPickingList } from '../utils/batchPrintInvoices';

const ITEMS_PER_PAGE = 25;

const getMarketplaceSettlement = (order) => {
  const rec = order?.marketplace_reconciliation;
  const amount = Number(rec?.amount);
  if (order?.source !== 'shopee' || !rec || !Number.isFinite(amount)) return null;
  const state = rec.settlement_state === 'expected' ? 'pending' : rec.settlement_state;
  return { state, amount };
};

// Đồng bộ hiển thị trạng thái giống trang Đơn hàng (OrderManagement).
const getOrderStatusMeta = (order) => {
  const s = order?.status || 'completed';
  const ds = order?.delivery_status || 'pending';
  const settlement = getMarketplaceSettlement(order);
  const isCancelled = s === 'cancelled' || ds === 'cancelled';
  const isReturning = ds === 'returning';
  const isReturned = s === 'returned' || ds === 'returned';
  const isFailed = ds === 'failed';

  if (isCancelled) return { key: 'cancelled', label: 'Đã huỷ', cls: 'bg-stone-100 text-stone-600 border-stone-200' };
  if (settlement?.state === 'settled') {
    return {
      key: 'completed',
      label: settlement.amount < 0 ? 'Đã đối soát · Trừ số dư' : 'Shopee đã thanh toán',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    };
  }
  if (isReturning) return { key: 'returned', label: 'Đang hoàn về', cls: 'bg-orange-50 text-orange-800 border-orange-300' };
  if (isReturned) return { key: 'returned', label: 'Hoàn hàng', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  if (isFailed) return { key: 'returned', label: 'Giao thất bại', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
  if (settlement?.state === 'pending') {
    return {
      key: 'pending',
      label: settlement.amount < 0 ? 'Chờ đối soát' : 'Chờ thanh toán',
      cls: 'bg-amber-50 text-amber-800 border-amber-300',
    };
  }

  if (order?.source === 'website' || order?.tracking_enabled) {
    if (ds === 'confirmed') return { key: 'confirmed', label: 'Đã chấp nhận', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
    if (ds === 'shipping') return { key: 'shipping', label: 'Đang giao hàng', cls: 'bg-violet-50 text-violet-800 border-violet-300' };
    if (ds === 'delivered') return { key: 'delivered', label: 'Giao thành công', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
    return { key: 'pending', label: 'Chờ xác nhận', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  }

  if (s === 'pending') return { key: 'pending', label: 'Chờ thanh toán', cls: 'bg-amber-50 text-amber-800 border-amber-300' };
  return { key: 'completed', label: 'Hoàn thành', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
};

// Đơn giao thành công / đã hoàn thành / Shopee đã thanh toán luôn được xem là đã in đơn.
const isOrderPrinted = (order) => {
  const statusKey = getOrderStatusMeta(order).key;
  return (
    statusKey === 'delivered'
    || statusKey === 'completed'
    || Boolean(order?.printed_at)
    || Number(order?.print_count || 0) > 0
  );
};

const SOURCE_OPTIONS = [
  { val: 'all', label: 'Tất cả kênh' },
  { val: 'website', label: 'Website' },
  { val: 'shopee', label: 'Shopee' },
  { val: 'tiktok', label: 'TikTok' },
  { val: 'facebook', label: 'Facebook' },
  { val: 'instagram', label: 'Instagram' },
  { val: 'pos', label: 'POS Quầy' },
  { val: 'khác', label: 'Khác' },
];

const SOURCE_BADGES = {
  shopee: { label: 'Shopee', cls: 'bg-[#ee4d2d]/10 text-[#ee4d2d] border-[#ee4d2d]/20' },
  tiktok: { label: 'TikTok', cls: 'bg-black text-white border-black/20' },
  facebook: { label: 'Facebook', cls: 'bg-[#1877f2]/10 text-[#1877f2] border-[#1877f2]/20' },
  instagram: { label: 'Instagram', cls: 'bg-[#e1306c]/10 text-[#e1306c] border-[#e1306c]/20' },
  website: { label: 'Website', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  pos: { label: 'POS', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  'khác': { label: 'Khác', cls: 'bg-stone-100 text-stone-600 border-stone-200' },
};

const DATE_PRESETS = [
  { val: 'today', label: 'Hôm nay' },
  { val: 'thisWeek', label: 'Tuần này' },
  { val: 'thisMonth', label: 'Tháng này' },
  { val: 'lastMonth', label: 'Tháng trước' },
  { val: 'all', label: 'Tất cả' },
  { val: 'custom', label: 'Tùy chọn' },
];

const DELIVERY_STATUS_OPTIONS = [
  { val: 'all', label: 'Tất cả trạng thái' },
  { val: 'to_pack', label: 'Cần in & đóng gói (Chờ XN / Chờ TT / Đã duyệt)' },
  { val: 'pending', label: 'Chờ xác nhận / Chờ thanh toán' },
  { val: 'confirmed', label: 'Đã chấp nhận' },
  { val: 'shipping', label: 'Đang giao hàng' },
  { val: 'delivered', label: 'Giao thành công' },
  { val: 'completed', label: 'Hoàn thành / Đã thanh toán' },
];

const TEMPLATE_OPTIONS = [
  { val: 'waybill_a6', label: 'Vận đơn Candlet (Cá nhân hóa)' },
  { val: 'auto', label: 'Tự động theo đơn' },
  { val: 'receipt', label: 'Hóa đơn bán hàng' },
];

const PAPER_SIZE_OPTIONS = [
  { val: 'A6', label: 'A6 (105×148mm)' },
  { val: '100x150', label: 'Nhiệt 100×150mm' },
  { val: 'A7', label: 'A7 (74×105mm)' },
  { val: 'auto', label: 'Theo khổ máy in' },
];

const DELIVERY_INSTRUCTION_OPTIONS = [
  'Cho xem hàng, không thử',
  'Được đồng kiểm',
  'Không đồng kiểm',
];

const formatPrice = (n) => `${Math.round(Number(n) || 0).toLocaleString('vi-VN')} đ`;

const formatDateTime = (d) => {
  if (!d) return '—';
  return new Date(d).toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function BatchShippingManagement() {
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [datePreset, setDatePreset] = useState('thisMonth');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [carrierFilter, setCarrierFilter] = useState('all');
  const [shippingMethodFilter, setShippingMethodFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [printStatusFilter, setPrintStatusFilter] = useState('unprinted'); // 'all' | 'unprinted' | 'printed'

  // Selection & print settings
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [templateMode, setTemplateMode] = useState('waybill_a6');
  const [paperSize, setPaperSize] = useState('A6');
  const [deliveryInstruction, setDeliveryInstruction] = useState('Cho xem hàng, không thử');
  const [savingPrint, setSavingPrint] = useState(false);
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  }, []);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const res = await orderService.getOrders();
      setOrders(res.data?.data || []);
    } catch {
      showToast('Không thể tải danh sách đơn hàng', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, datePreset, customFrom, customTo, sourceFilter, statusFilter, carrierFilter, shippingMethodFilter, paymentFilter, printStatusFilter]);

  const syncPrintStatus = useCallback(async (orderIds, { printed = true, increment = false } = {}) => {
    if (!orderIds.length) return;
    setSavingPrint(true);
    try {
      const res = await orderService.updatePrintStatus({ orderIds, printed, increment });
      const updatedMap = new Map((res.data?.data || []).map((row) => [String(row._id), row]));
      setOrders((prev) => prev.map((order) => {
        const updated = updatedMap.get(String(order._id));
        return updated
          ? { ...order, printed_at: updated.printed_at, print_count: updated.print_count }
          : order;
      }));
    } catch {
      showToast('Không thể lưu trạng thái in lên hệ thống', 'error');
    } finally {
      setSavingPrint(false);
    }
  }, [showToast]);

  const recordPrintedOrders = useCallback((printedOrders, increment = true) => {
    syncPrintStatus(printedOrders.map((order) => order._id), { printed: true, increment });
  }, [syncPrintStatus]);

  const clearPrintedOrders = useCallback((targetIds) => {
    syncPrintStatus(targetIds, { printed: false });
  }, [syncPrintStatus]);

  const normalizedQuery = searchQuery.trim().toLocaleLowerCase('vi');

  const baseOrders = useMemo(() => {
    const now = new Date();
    return orders.filter((order) => {
      // Loại bỏ hoàn toàn đơn huỷ / hoàn / giao thất bại khỏi danh sách in.
      const statusKey = getOrderStatusMeta(order).key;
      if (statusKey === 'cancelled' || statusKey === 'returned') return false;

      // 1. Search
      if (normalizedQuery) {
        const details = order.pancake_details || {};
        const values = [
          order.orderId,
          order._id,
          order.pancake_order_id,
          getTrackingNumber(order),
          order.customer_name,
          details.recipient_name,
          order.customer_phone,
          details.recipient_phone,
          order.customer_address,
          details.address,
          order.custom_group,
          ...(order.items || []).flatMap((item) => [item.product_name, item.sku_label, item.productId]),
        ];
        if (!values.some((v) => String(v || '').toLocaleLowerCase('vi').includes(normalizedQuery))) {
          return false;
        }
      }

      // 2. Date
      if (datePreset !== 'all' && order.ordered_at) {
        const d = new Date(order.ordered_at);
        if (datePreset === 'today' && d.toDateString() !== now.toDateString()) return false;
        if (datePreset === 'thisWeek') {
          const startOfWeek = new Date(now);
          startOfWeek.setDate(now.getDate() - (now.getDay() === 0 ? 6 : now.getDay() - 1));
          startOfWeek.setHours(0, 0, 0, 0);
          if (d < startOfWeek) return false;
        }
        if (datePreset === 'thisMonth' && (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear())) return false;
        if (datePreset === 'lastMonth') {
          const start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
          const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
          if (d < start || d > end) return false;
        }
        if (datePreset === 'custom') {
          const from = customFrom ? new Date(customFrom) : null;
          const to = customTo ? new Date(new Date(customTo).setHours(23, 59, 59, 999)) : null;
          if (from && d < from) return false;
          if (to && d > to) return false;
        }
      }

      // 3. Source
      const orderSource = order.source || 'khác';
      if (sourceFilter !== 'all' && orderSource !== sourceFilter) return false;

      // 4. Status / Delivery status (đồng bộ theo getOrderStatusMeta)
      if (statusFilter !== 'all') {
        if (statusFilter === 'to_pack') {
          if (!['pending', 'confirmed'].includes(statusKey)) return false;
        } else if (statusKey !== statusFilter) {
          return false;
        }
      }

      // 5. Carrier
      const carrierId = inferLegacyCarrier(order);
      if (carrierFilter === 'none') {
        if (carrierId) return false;
      } else if (carrierFilter !== 'all' && carrierId !== carrierFilter) {
        return false;
      }

      // 6. Shipping method
      const shipMethod = order.shippingMethod || 'standard';
      if (shippingMethodFilter !== 'all' && shipMethod !== shippingMethodFilter) return false;

      // 7. Payment method
      const payMethod = order.payment_method || 'cash';
      if (paymentFilter !== 'all' && payMethod !== paymentFilter) return false;

      return true;
    });
  }, [orders, normalizedQuery, datePreset, customFrom, customTo, sourceFilter, statusFilter, carrierFilter, shippingMethodFilter, paymentFilter]);

  const filteredOrders = useMemo(() => baseOrders.filter((order) => {
    const isPrinted = isOrderPrinted(order);
    if (printStatusFilter === 'printed' && !isPrinted) return false;
    if (printStatusFilter === 'unprinted' && isPrinted) return false;
    return true;
  }), [baseOrders, printStatusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / ITEMS_PER_PAGE));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, currentPage]);

  const selectedOrders = useMemo(
    () => orders.filter((order) => selectedIds.has(String(order._id))),
    [orders, selectedIds],
  );

  const stats = useMemo(() => {
    let printed = 0;
    let unprinted = 0;
    let express = 0;
    baseOrders.forEach((order) => {
      if (isOrderPrinted(order)) printed += 1;
      else unprinted += 1;
      if (order.shippingMethod === 'express') express += 1;
    });
    return { total: baseOrders.length, printed, unprinted, express };
  }, [baseOrders]);

  const allOnPageSelected = paginatedOrders.length > 0
    && paginatedOrders.every((order) => selectedIds.has(String(order._id)));

  const toggleSelectOne = (id) => {
    const key = String(id);
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) {
        paginatedOrders.forEach((order) => next.delete(String(order._id)));
      } else {
        paginatedOrders.forEach((order) => next.add(String(order._id)));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds(new Set(filteredOrders.map((order) => String(order._id))));
  };

  const selectUnprintedFiltered = () => {
    const unprintedIds = filteredOrders
      .filter((order) => !isOrderPrinted(order))
      .map((order) => String(order._id));
    setSelectedIds(new Set(unprintedIds));
  };

  const clearSelection = () => setSelectedIds(new Set());

  const handleBatchPrint = () => {
    if (selectedOrders.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 đơn hàng để in', 'error');
      return;
    }
    const ok = printInvoicesBatch(selectedOrders, { templateMode, paperSize, deliveryInstruction });
    if (ok) {
      recordPrintedOrders(selectedOrders);
      showToast(`Đã mở lệnh in ${paperSize} cho ${selectedOrders.length} đơn hàng`);
    }
  };

  const handleSinglePrint = (order) => {
    const ok = printInvoicesBatch([order], { templateMode, paperSize, deliveryInstruction });
    if (ok) {
      recordPrintedOrders([order]);
      showToast(`Đã mở lệnh in ${paperSize} đơn ${order.orderId || ''}`);
    }
  };

  const handlePrintPickingList = () => {
    if (selectedOrders.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 đơn hàng để in phiếu nhặt hàng', 'error');
      return;
    }
    const ok = printPickingList(selectedOrders);
    if (ok) showToast(`Đã tạo phiếu nhặt hàng cho ${selectedOrders.length} đơn`);
  };

  const advancedFilterCount = [
    sourceFilter !== 'all',
    statusFilter !== 'all',
    carrierFilter !== 'all',
    shippingMethodFilter !== 'all',
    paymentFilter !== 'all',
  ].filter(Boolean).length;

  const hasActiveFilters = Boolean(
    searchQuery.trim()
    || datePreset !== 'thisMonth'
    || advancedFilterCount > 0
    || printStatusFilter !== 'unprinted',
  );

  const resetFilters = () => {
    setSearchQuery('');
    setDatePreset('thisMonth');
    setCustomFrom('');
    setCustomTo('');
    setSourceFilter('all');
    setStatusFilter('all');
    setCarrierFilter('all');
    setShippingMethodFilter('all');
    setPaymentFilter('all');
    setPrintStatusFilter('unprinted');
  };

  return (
    <Layout>
      <div className="mx-auto max-w-[1440px] p-4 sm:p-6 space-y-4">
        {toast && (
          <div className={`fixed bottom-6 right-6 z-[95] flex items-center gap-2 rounded-xl px-4 py-3 text-xs font-bold shadow-xl ${toast.type === 'error' ? 'bg-red-600 text-white' : 'bg-stone-900 text-white'}`}>
            <span className="material-symbols-outlined !text-[16px] leading-none">{toast.type === 'error' ? 'error' : 'check_circle'}</span>
            {toast.message}
          </div>
        )}

        {/* Top Header — Gọn gàng, tập trung thao tác */}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary text-white shadow-sm">
              <span className="material-symbols-outlined text-[24px]">local_shipping</span>
            </div>
            <div>
              <h1 className="text-xl font-black tracking-tight text-stone-900 sm:text-2xl">Giao hàng loạt</h1>
              <p className="text-xs text-stone-500">In vận đơn Candlet A6 hàng loạt, xuất phiếu nhặt hàng và theo dõi trạng thái in.</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fetchOrders}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-bold text-stone-700 hover:bg-stone-50 disabled:opacity-50 cursor-pointer"
            >
              <span className={`material-symbols-outlined !text-[17px] leading-none ${loading ? 'animate-spin' : ''}`}>refresh</span>
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => navigate('/admin/orders')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3.5 text-xs font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
            >
              <span className="material-symbols-outlined !text-[17px] leading-none">receipt_long</span>
              Trang Đơn hàng
            </button>
          </div>
        </header>

        {/* Thanh Tabs trạng thái in + Tìm kiếm + Bộ lọc */}
        <section className="rounded-2xl border border-stone-200/90 bg-white shadow-2xs overflow-hidden">
          {/* Tầng 1: Tabs Chưa in / Đã in / Tất cả + Thời gian */}
          <div className="flex flex-col gap-3 border-b border-stone-100 px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="inline-flex rounded-xl bg-stone-100/90 p-1 self-start">
              {[
                { val: 'unprinted', label: 'Chưa in', count: stats.unprinted, dot: 'bg-amber-500' },
                { val: 'printed', label: 'Đã in', count: stats.printed, dot: 'bg-emerald-500' },
                { val: 'all', label: 'Tất cả', count: stats.total, dot: 'bg-stone-400' },
              ].map((tab) => {
                const active = printStatusFilter === tab.val;
                return (
                  <button
                    key={tab.val}
                    type="button"
                    onClick={() => setPrintStatusFilter(tab.val)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                      active ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
                    }`}
                  >
                    <span className={`size-1.5 rounded-full ${tab.dot}`} />
                    <span>{tab.label}</span>
                    <span className={`rounded-full px-1.5 py-0.2 text-[10px] font-black ${
                      active ? 'bg-primary/10 text-primary' : 'bg-stone-200/80 text-stone-600'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {DATE_PRESETS.map((preset) => (
                <button
                  key={preset.val}
                  type="button"
                  onClick={() => setDatePreset(preset.val)}
                  className={`rounded-lg px-2.5 py-1.5 text-[11.5px] font-bold transition cursor-pointer ${
                    datePreset === preset.val
                      ? 'bg-stone-900 text-white'
                      : 'text-stone-600 hover:bg-stone-100'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Tầng 2: Ô tìm kiếm + Nút bộ lọc nâng cao + Nút xóa lọc */}
          <div className="flex flex-col gap-2.5 px-4 py-3 sm:flex-row sm:items-center">
            <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50/60 px-3 focus-within:border-primary focus-within:bg-white transition">
              <span className="material-symbols-outlined !text-[18px] leading-none text-stone-400">search</span>
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm mã đơn, mã vận đơn, tên / SĐT khách, sản phẩm..."
                className="min-w-0 flex-1 bg-transparent text-xs font-medium text-stone-800 outline-none"
              />
              {searchQuery && (
                <button type="button" onClick={() => setSearchQuery('')} className="text-stone-400 hover:text-stone-700 cursor-pointer">
                  <span className="material-symbols-outlined !text-[16px] leading-none">close</span>
                </button>
              )}
            </label>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((prev) => !prev)}
                className={`inline-flex h-10 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition cursor-pointer ${
                  showAdvancedFilters || advancedFilterCount > 0
                    ? 'border-primary/35 bg-primary/5 text-primary'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <span className="material-symbols-outlined !text-[17px] leading-none">tune</span>
                <span>Bộ lọc</span>
                {advancedFilterCount > 0 && (
                  <span className="rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-black text-white">{advancedFilterCount}</span>
                )}
                <span className={`material-symbols-outlined !text-[16px] leading-none transition-transform ${showAdvancedFilters ? 'rotate-180' : ''}`}>expand_more</span>
              </button>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-10 items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                >
                  <span className="material-symbols-outlined !text-[16px] leading-none">filter_alt_off</span>
                  Xóa lọc
                </button>
              )}
            </div>
          </div>

          {datePreset === 'custom' && (
            <div className="flex flex-wrap items-center gap-2 border-t border-stone-100 bg-stone-50/70 px-4 py-2.5 text-xs">
              <span className="font-bold text-stone-600">Từ ngày:</span>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="h-8 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold outline-none focus:border-primary" />
              <span className="font-bold text-stone-600">Đến ngày:</span>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="h-8 rounded-lg border border-stone-200 bg-white px-2.5 text-xs font-semibold outline-none focus:border-primary" />
            </div>
          )}

          {/* Tầng 3 (Thu gọn / Mở rộng): 5 bộ lọc chi tiết */}
          {showAdvancedFilters && (
            <div className="grid grid-cols-1 gap-2.5 border-t border-stone-100 bg-stone-50/50 px-4 py-3.5 sm:grid-cols-2 lg:grid-cols-5">
              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">Kênh bán</span>
                <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="h-9 w-full rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-800 outline-none focus:border-primary">
                  {SOURCE_OPTIONS.map((opt) => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">Trạng thái đơn</span>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="h-9 w-full rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-800 outline-none focus:border-primary">
                  {DELIVERY_STATUS_OPTIONS.map((opt) => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">Hãng vận chuyển</span>
                <select value={carrierFilter} onChange={(e) => setCarrierFilter(e.target.value)} className="h-9 w-full rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-800 outline-none focus:border-primary">
                  <option value="all">Tất cả hãng</option>
                  {SHIPPING_CARRIERS.map((carrier) => (
                    <option key={carrier.id} value={carrier.id}>{carrier.name}</option>
                  ))}
                  <option value="none">Chưa gắn hãng</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">Hình thức giao</span>
                <select value={shippingMethodFilter} onChange={(e) => setShippingMethodFilter(e.target.value)} className="h-9 w-full rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-800 outline-none focus:border-primary">
                  <option value="all">Tất cả hình thức</option>
                  <option value="standard">Tiêu chuẩn</option>
                  <option value="express">Hỏa tốc ({stats.express})</option>
                </select>
              </label>

              <label className="block">
                <span className="mb-1 block text-[10px] font-bold uppercase tracking-wide text-stone-500">Thanh toán</span>
                <select value={paymentFilter} onChange={(e) => setPaymentFilter(e.target.value)} className="h-9 w-full rounded-xl border border-stone-200 bg-white px-2.5 text-xs font-bold text-stone-800 outline-none focus:border-primary">
                  <option value="all">Tất cả phương thức</option>
                  <option value="cash">COD / Tiền mặt</option>
                  <option value="transfer">Chuyển khoản</option>
                </select>
              </label>
            </div>
          )}
        </section>

        {/* Thanh thao tác In hàng loạt & Cài đặt mẫu in */}
        <section className={`rounded-2xl border px-4 py-3 shadow-2xs transition-colors ${
          selectedOrders.length > 0
            ? 'border-primary/35 bg-[#faf7f4]'
            : 'border-stone-200/90 bg-white'
        }`}>
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* Vế trái: Chọn đơn */}
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-black ${
                selectedOrders.length > 0 ? 'bg-primary text-white' : 'bg-stone-100 text-stone-700'
              }`}>
                <span className="material-symbols-outlined !text-[15px] leading-none">check_box</span>
                {selectedOrders.length} đơn đang chọn
              </span>

              {filteredOrders.length > 0 && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="h-8 rounded-lg border border-stone-200 bg-white px-2.5 text-[11.5px] font-bold text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  Chọn tất cả ({filteredOrders.length})
                </button>
              )}

              {printStatusFilter !== 'unprinted' && stats.unprinted > 0 && (
                <button
                  type="button"
                  onClick={selectUnprintedFiltered}
                  className="h-8 rounded-lg border border-amber-200 bg-amber-50 px-2.5 text-[11.5px] font-bold text-amber-800 hover:bg-amber-100 cursor-pointer"
                >
                  Chọn chưa in ({stats.unprinted})
                </button>
              )}

              {selectedOrders.length > 0 && (
                <>
                  <div className="h-4 w-px bg-stone-200 mx-0.5 hidden sm:block" />
                  <button
                    type="button"
                    disabled={savingPrint}
                    onClick={() => { recordPrintedOrders(selectedOrders, false); showToast(`Đã đánh dấu đã in ${selectedOrders.length} đơn`); }}
                    className="h-8 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-[11.5px] font-bold text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
                  >
                    Đánh dấu đã in
                  </button>
                  <button
                    type="button"
                    disabled={savingPrint}
                    onClick={() => { clearPrintedOrders(selectedOrders.map((o) => o._id)); showToast(`Đã chuyển ${selectedOrders.length} đơn về chưa in`); }}
                    className="h-8 rounded-lg border border-stone-200 bg-white px-2.5 text-[11.5px] font-bold text-stone-600 hover:bg-stone-100 disabled:opacity-50 cursor-pointer"
                  >
                    Đánh dấu chưa in
                  </button>
                  <button type="button" onClick={clearSelection} className="h-8 rounded-lg px-2 text-[11.5px] font-bold text-red-600 hover:bg-red-50 cursor-pointer">
                    Bỏ chọn
                  </button>
                </>
              )}
            </div>

            {/* Vế phải: Tùy chọn in + Nút in */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-stone-100/80 p-1">
                <select
                  value={templateMode}
                  onChange={(e) => setTemplateMode(e.target.value)}
                  aria-label="Chọn mẫu in"
                  className="h-8 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-stone-800 outline-none shadow-2xs cursor-pointer"
                >
                  {TEMPLATE_OPTIONS.map((opt) => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                </select>

                <select
                  value={paperSize}
                  onChange={(e) => setPaperSize(e.target.value)}
                  aria-label="Chọn khổ giấy"
                  className="h-8 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-stone-800 outline-none shadow-2xs cursor-pointer"
                >
                  {PAPER_SIZE_OPTIONS.map((opt) => <option key={opt.val} value={opt.val}>{opt.label}</option>)}
                </select>

                <select
                  value={deliveryInstruction}
                  onChange={(e) => setDeliveryInstruction(e.target.value)}
                  aria-label="Chỉ dẫn giao hàng"
                  className="h-8 rounded-lg bg-white px-2.5 text-[11.5px] font-bold text-stone-800 outline-none shadow-2xs cursor-pointer"
                >
                  {DELIVERY_INSTRUCTION_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                </select>
              </div>

              <button
                type="button"
                onClick={handlePrintPickingList}
                disabled={selectedOrders.length === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-3.5 text-xs font-bold text-stone-800 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <span className="material-symbols-outlined !text-[18px] leading-none">inventory</span>
                Nhặt hàng
              </button>

              <button
                type="button"
                onClick={handleBatchPrint}
                disabled={selectedOrders.length === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-primary px-4 text-xs font-black text-white shadow-sm hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
              >
                <span className="material-symbols-outlined !text-[18px] leading-none">print</span>
                In vận đơn ({selectedOrders.length})
              </button>
            </div>
          </div>
        </section>

        {/* Bảng danh sách đơn — 6 cột thoáng, bấm cả hàng để chọn */}
        <section className="overflow-hidden rounded-2xl border border-stone-200/90 bg-white shadow-2xs">
          {loading ? (
            <div className="grid min-h-64 place-items-center">
              <span className="material-symbols-outlined animate-spin text-3xl text-primary">progress_activity</span>
            </div>
          ) : paginatedOrders.length === 0 ? (
            <div className="grid min-h-64 place-items-center p-8 text-center">
              <div>
                <span className="material-symbols-outlined text-4xl text-stone-300">
                  {printStatusFilter === 'unprinted' ? 'task_alt' : 'print_disabled'}
                </span>
                <p className="mt-2 text-sm font-black text-stone-700">
                  {printStatusFilter === 'unprinted' ? 'Tất cả đơn trong bộ lọc đều đã được in!' : 'Không có đơn hàng nào khớp bộ lọc'}
                </p>
                <p className="mt-1 text-xs text-stone-500">
                  {printStatusFilter === 'unprinted'
                    ? 'Bạn có thể chuyển sang tab "Đã in" để xem lại hoặc in bổ sung.'
                    : 'Thử nới rộng thời gian hoặc bấm "Xóa lọc" để xem thêm đơn.'}
                </p>
                {printStatusFilter === 'unprinted' && stats.printed > 0 && (
                  <button
                    type="button"
                    onClick={() => setPrintStatusFilter('printed')}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-bold text-stone-700 hover:bg-stone-100 cursor-pointer"
                  >
                    Xem {stats.printed} đơn đã in
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left">
                <thead>
                  <tr className="border-b border-stone-200/80 bg-stone-50/80 text-[10.5px] font-bold uppercase tracking-wider text-stone-500">
                    <th className="w-11 px-4 py-3">
                      <input
                        type="checkbox"
                        checked={allOnPageSelected}
                        onChange={toggleSelectPage}
                        aria-label="Chọn tất cả đơn trên trang này"
                        className="size-4 accent-primary cursor-pointer"
                      />
                    </th>
                    <th className="px-3 py-3">Đơn hàng & Vận chuyển</th>
                    <th className="px-3 py-3">Người nhận</th>
                    <th className="px-3 py-3">Sản phẩm</th>
                    <th className="px-3 py-3">Thanh toán & Trạng thái</th>
                    <th className="px-4 py-3 text-right">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 text-xs">
                  {paginatedOrders.map((order) => {
                    const id = String(order._id);
                    const checked = selectedIds.has(id);
                    const srcBadge = SOURCE_BADGES[order.source || 'khác'] || SOURCE_BADGES['khác'];
                    const carrierId = inferLegacyCarrier(order);
                    const carrier = carrierId ? getShippingCarrier(carrierId) : null;
                    const carrierLabel = carrierId
                      ? (carrierId === 'other' && order.pancake_details?.carrier ? order.pancake_details.carrier : carrier?.shortName)
                      : 'Chưa gắn hãng';
                    const trackingNumber = getTrackingNumber(order);
                    const details = order.pancake_details || {};
                    const customerName = details.recipient_name || order.customer_name || 'Khách lẻ';
                    const customerPhone = details.recipient_phone || order.customer_phone || '';
                    const customerAddress = details.address || order.customer_address || '';
                    const totalQty = (order.items || []).reduce((sum, item) => sum + Number(item.quantity || 0), 0);
                    const printed = isOrderPrinted(order);
                    const deliveryMeta = getOrderStatusMeta(order);

                    return (
                      <tr
                        key={id}
                        onClick={() => toggleSelectOne(id)}
                        className={`cursor-pointer transition-colors ${checked ? 'bg-primary-container/25' : 'hover:bg-stone-50/90'}`}
                      >
                        <td className="px-4 py-3.5 align-top" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectOne(id)}
                            aria-label={`Chọn đơn ${order.orderId}`}
                            className="mt-1 size-4 accent-primary cursor-pointer"
                          />
                        </td>

                        <td className="px-3 py-3.5 align-top">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-mono text-[13px] font-black text-stone-900">{order.orderId || id.slice(-8).toUpperCase()}</span>
                            <span className={`inline-flex h-5 items-center rounded-md border px-1.5 text-[10px] font-bold leading-none ${srcBadge.cls}`}>{srcBadge.label}</span>
                            {order.shippingMethod === 'express' && (
                              <span className="inline-flex h-5 items-center gap-0.5 rounded-md border border-orange-200 bg-orange-50 px-1.5 text-[10px] font-bold leading-none text-orange-700">
                                <span className="material-symbols-outlined !text-[12px] leading-none">bolt</span>
                                Hỏa tốc
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-stone-500">
                            <span className="font-bold text-stone-700">{carrierLabel}</span>
                            {trackingNumber && trackingNumber !== order.orderId && (
                              <span className="font-mono text-[10.5px]">• {trackingNumber}</span>
                            )}
                          </div>
                          <p className="mt-0.5 text-[10.5px] text-stone-400">{formatDateTime(order.ordered_at)}</p>
                        </td>

                        <td className="max-w-[260px] px-3 py-3.5 align-top">
                          <div className="flex items-center gap-2">
                            <span className="truncate font-bold text-stone-900">{customerName}</span>
                            {customerPhone && <span className="shrink-0 font-mono text-[11px] font-semibold text-stone-500">{customerPhone}</span>}
                          </div>
                          {customerAddress ? (
                            <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-stone-500">{customerAddress}</p>
                          ) : (
                            <p className="mt-0.5 text-[10.5px] italic text-stone-400">Chưa có địa chỉ</p>
                          )}
                        </td>

                        <td className="max-w-[260px] px-3 py-3.5 align-top">
                          {order.custom_group ? (
                            <p className="truncate font-bold text-primary">{order.custom_group}</p>
                          ) : (
                            <p className="line-clamp-2 font-medium leading-relaxed text-stone-800">
                              {(order.items || []).map((i) => `${i.product_name}${i.sku_label ? ` (${i.sku_label})` : ''} ×${i.quantity}`).join(', ') || '—'}
                            </p>
                          )}
                          <span className="mt-1 inline-block rounded-md bg-stone-100 px-1.5 py-0.5 text-[10px] font-bold text-stone-600">
                            SL: {totalQty}
                          </span>
                        </td>

                        <td className="px-3 py-3.5 align-middle whitespace-nowrap">
                          <div className="flex items-baseline gap-1.5">
                            <span className="text-[13px] font-black text-stone-900">{formatPrice(order.total_price)}</span>
                            <span className="text-[10.5px] font-semibold text-stone-400">
                              {order.payment_method === 'transfer' ? 'CK' : 'COD'}
                            </span>
                          </div>
                          <div className="mt-1.5 flex items-center gap-2">
                            <span className={`inline-flex h-5 items-center rounded-md border px-2 text-[10px] font-bold leading-none ${deliveryMeta.cls}`}>
                              {deliveryMeta.label}
                            </span>
                            {printed ? (
                              <span className="inline-flex h-5 items-center gap-1 text-[10.5px] font-bold text-emerald-700 leading-none">
                                <span className="size-1.5 rounded-full bg-emerald-500" />
                                Đã in
                              </span>
                            ) : (
                              <span className="inline-flex h-5 items-center gap-1 text-[10.5px] font-bold text-amber-700 leading-none">
                                <span className="size-1.5 rounded-full bg-amber-500" />
                                Chưa in
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 align-middle text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleSinglePrint(order)}
                              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-2.5 text-[11px] font-bold text-stone-700 hover:border-primary hover:bg-primary hover:text-white transition cursor-pointer"
                              title="In vận đơn này"
                            >
                              <span className="material-symbols-outlined !text-[15px] leading-none">print</span>
                              In phiếu
                            </button>
                            <div className="w-8 flex justify-center">
                              {deliveryMeta.key !== 'delivered' && deliveryMeta.key !== 'completed' && (
                                <button
                                  type="button"
                                  disabled={savingPrint}
                                  onClick={() => {
                                    if (printed) {
                                      clearPrintedOrders([order._id]);
                                      showToast(`Đã chuyển ${order.orderId} về chưa in`);
                                    } else {
                                      recordPrintedOrders([order], false);
                                      showToast(`Đã đánh dấu đã in ${order.orderId}`);
                                    }
                                  }}
                                  title={printed ? 'Đánh dấu chưa in' : 'Đánh dấu đã in'}
                                  className="grid size-8 place-items-center rounded-lg text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-40 cursor-pointer transition"
                                >
                                  <span className="material-symbols-outlined !text-[16px] leading-none">{printed ? 'undo' : 'done'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Phân trang */}
          {totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 bg-stone-50/50 px-4 py-3 text-xs">
              <span className="font-semibold text-stone-500">
                Trang <strong className="text-stone-900">{currentPage}</strong> / {totalPages} • {filteredOrders.length} đơn
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-bold text-stone-700 hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-stone-200 bg-white px-3 py-1.5 font-bold text-stone-700 hover:bg-stone-100 disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Layout>
  );
}
