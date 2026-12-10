import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, ChartPie, ChevronDown, ChevronRight, ChevronsRight, FileBarChart, LayoutDashboard, Package, Settings, Store, TrendingDown, TrendingUp, WalletCards } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ReferenceLine, ResponsiveContainer,
  Tooltip as ChartTooltip, XAxis, YAxis,
} from 'recharts';
import Layout from '../components/Layout';
import DetailedAnalysisModal from '../components/DetailedAnalysis';
import OrderAnalysisModal from '../components/OrderAnalysis';
import FundOverviewModal from '../components/FundOverviewModal';
import { adminService } from '../services/adminService';
import { fundService } from '../services/fundService';
import { exportDashboardToPDF } from '../utils/pdfExport';
import { DEFAULT_QUICK_ACCESS, QUICK_ACCESS_EVENT, notifyQuickAccessChanged } from '../utils/quickAccess';

const DAY_MS = 24 * 60 * 60 * 1000;
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const QUICK_ACCESS_ICONS = {
  dashboard: LayoutDashboard, package: Package, droplet: Store, truck: Store, checklist: FileBarChart,
  box: Package, flask: Package, store: Store, receipt: FileBarChart, message: Store,
  wallet: WalletCards, chart: ChartPie, tag: Package, book: FileBarChart, layout: LayoutDashboard,
  users: Settings, settings: Settings, bag: Store, video: Store, calculator: ChartPie,
};
const COLORS = ['var(--admin-theme-primary, #4A2C2A)', 'var(--admin-theme-accent, #8C4A32)', 'var(--admin-theme-highlight, #D97706)', 'var(--admin-theme-deep, #381B18)', 'color-mix(in srgb, var(--admin-theme-primary, #4A2C2A) 45%, var(--admin-theme-accent, #8C4A32))'];
const COST_COLORS = ['var(--admin-theme-primary, #4A2C2A)', '#52A879', 'var(--admin-theme-highlight, #D97706)', 'var(--admin-theme-accent, #8C4A32)'];
const getPlatformColor = (source, index = 0) => {
  const key = String(source || '').trim().toLowerCase();
  const platformColors = {
    shopee: '#EE4D2D',
    facebook: '#1877F2',
    tiktok: '#000000',
    instagram: '#E1306C',
    website: '#4285F4',
    pos: '#059669',
    other: '#64748B',
    'khác': '#64748B',
  };
  return platformColors[key] || COLORS[index % COLORS.length];
};
const money = value => `${Math.round(Number(value) || 0).toLocaleString('vi-VN')} ₫`;
const compactMoney = value => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1).replace('.', ',')} tỷ ₫`;
  if (Math.abs(n) >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',')} tr ₫`;
  return money(n);
};
const preciseCompactMoney = value => {
  const n = Number(value) || 0;
  const format = amount => amount.toLocaleString('vi-VN', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
  if (Math.abs(n) >= 1e9) return `${format(n / 1e9)} tỷ ₫`;
  if (Math.abs(n) >= 1e6) return `${format(n / 1e6)} tr ₫`;
  return `${format(n)} ₫`;
};
const compactMetric = value => {
  const n = Number(value) || 0;
  if (Math.abs(n) >= 1e9) return `${(n / 1e9).toFixed(1).replace('.', ',')}t`;
  if (Math.abs(n) >= 1e6) return `${Math.round(n / 1e6)}tr`;
  if (Math.abs(n) >= 1e3) return `${Math.round(n / 1e3)}k`;
  return n.toLocaleString('vi-VN');
};
const vnToday = () => {
  const date = new Date(Date.now() + VIETNAM_OFFSET_MS);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
};
const dateInputToday = () => vnToday().toISOString().slice(0, 10);

const Card = ({ children, className = '', id }) => (
  <section id={id} className={`rounded-[20px] border border-outline-variant/70 bg-surface-container-lowest shadow-[0_8px_28px_rgba(44,24,16,.045)] ${className}`}>{children}</section>
);

const SectionHeading = ({ eyebrow, title, description, action }) => (
  <div className="mb-5 flex items-start justify-between gap-3">
    <div>
      {eyebrow && <p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">{eyebrow}</p>}
      <h2 className="mt-1 text-[17px] font-bold tracking-[-.025em] text-on-surface sm:text-[18px]">{title}</h2>
      {description && <p className="mt-1 text-xs font-normal text-on-surface-variant">{description}</p>}
    </div>
    {action}
  </div>
);

function Growth({ value }) {
  if (value == null) return <span className="text-[11px] text-on-surface-variant">So với kỳ trước</span>;
  const positive = Number(value) >= 0;
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold ${positive ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}><span className="material-symbols-outlined text-[14px]">{positive ? 'trending_up' : 'trending_down'}</span>{Math.abs(value)}% <span className="hidden font-medium text-on-surface-variant sm:inline">so kỳ trước</span></span>;
}

function TrendIcon({ value, className = '' }) {
  const Icon = Number(value) >= 0 ? TrendingUp : TrendingDown;
  return <Icon aria-hidden="true" className={`block shrink-0 ${className}`} strokeWidth={2.2} />;
}

export default function Dashboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [fund, setFund] = useState(null);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('this_month');
  const [customStart, setCustomStart] = useState(dateInputToday);
  const [customEnd, setCustomEnd] = useState(dateInputToday);
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);
  const [quickAccessMenuOpen, setQuickAccessMenuOpen] = useState(false);
  const [quickAccess, setQuickAccess] = useState(DEFAULT_QUICK_ACCESS);
  const [headerContextMenu, setHeaderContextMenu] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [showAnalysis, setShowAnalysis] = useState(false);
  const [showOrderAnalysis, setShowOrderAnalysis] = useState(false);
  const [showFund, setShowFund] = useState(false);

  const periodLabel = useMemo(() => {
    const labels = { today: 'Hôm nay', this_week: 'Tuần này', this_month: 'Tháng này', last_month: 'Tháng trước', this_year: 'Năm nay' };
    if (filterType !== 'custom') return labels[filterType] || 'Tháng này';
    const start = new Date(`${customStart}T00:00:00`);
    const end = new Date(`${customEnd}T00:00:00`);
    return `${start.toLocaleDateString('vi-VN')} – ${end.toLocaleDateString('vi-VN')}`;
  }, [filterType, customStart, customEnd]);

  const periodRangeLabel = useMemo(() => {
    const today = vnToday();
    let start = new Date(today);
    let end = new Date(today);
    if (filterType === 'this_week') {
      const daysSinceMonday = (today.getUTCDay() + 6) % 7;
      start.setUTCDate(start.getUTCDate() - daysSinceMonday);
    } else if (filterType === 'this_month') {
      start.setUTCDate(1);
    } else if (filterType === 'last_month') {
      start = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1));
      end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 0));
    } else if (filterType === 'this_year') {
      start = new Date(Date.UTC(today.getUTCFullYear(), 0, 1));
    } else if (filterType === 'custom') {
      start = new Date(`${customStart}T00:00:00.000Z`);
      end = new Date(`${customEnd}T00:00:00.000Z`);
    }
    const formatDate = value => value.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
    return start.getTime() === end.getTime() ? formatDate(start) : `${formatDate(start)} – ${formatDate(end)}`;
  }, [filterType, customStart, customEnd]);

  const fetchData = useCallback(() => {
    setLoading(true);
    const now = vnToday();
    let params = { days: 30 };
    if (filterType === 'today') params = { days: 1 };
    else if (filterType === 'this_week') params = { days: now.getUTCDay() || 7 };
    else if (filterType === 'this_month') params = { days: now.getUTCDate() };
    else if (filterType === 'last_month') {
      const last = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0));
      params = { days: last.getUTCDate(), endDate: last.toISOString().slice(0, 10) };
    } else if (filterType === 'this_year') {
      params = { days: Math.floor((now - new Date(Date.UTC(now.getUTCFullYear(), 0, 1))) / DAY_MS) + 1 };
    } else if (filterType === 'custom') {
      const start = new Date(`${customStart}T00:00:00.000Z`);
      const end = new Date(`${customEnd}T00:00:00.000Z`);
      params = start <= end
        ? { days: Math.ceil((end - start) / DAY_MS) + 1, endDate: customEnd }
        : { days: 1, endDate: customEnd };
    }
    window.dispatchEvent(new CustomEvent('candlet:ai-period-sync', { detail: { filterType, periodLabel, ...params } }));
    adminService.getDashboardStats(params)
      .then(response => setData(response.data.data))
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [filterType, customStart, customEnd, periodLabel]);

  useEffect(() => { fetchData(); }, [fetchData]);
  useEffect(() => { fundService.getSummary().then(response => setFund(response.data.data)).catch(console.error); }, []);
  useEffect(() => {
    adminService.getQuickAccess()
      .then(response => { if (Array.isArray(response.data?.data)) setQuickAccess(response.data.data); })
      .catch(console.error);
    const syncQuickAccess = event => { if (Array.isArray(event.detail)) setQuickAccess(event.detail); };
    window.addEventListener(QUICK_ACCESS_EVENT, syncQuickAccess);
    return () => {
      window.removeEventListener(QUICK_ACCESS_EVENT, syncQuickAccess);
    };
  }, []);
  useEffect(() => {
    if (!headerContextMenu) return undefined;
    const closeMenu = () => setHeaderContextMenu(null);
    const closeOnEscape = event => { if (event.key === 'Escape') closeMenu(); };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', closeOnEscape);
    window.addEventListener('scroll', closeMenu, true);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('scroll', closeMenu, true);
    };
  }, [headerContextMenu]);

  const pieData = useMemo(() => {
    if (!data?.costStructure) return [];
    return [
      { name: 'Quảng cáo', value: data.costStructure.ads || 0, color: COST_COLORS[0] },
      { name: 'Giá vốn', value: data.costStructure.inventory || 0, color: COST_COLORS[1] },
      { name: 'Vận chuyển & hoàn', value: data.costStructure.logistics || 0, color: '#E5A900' },
      { name: 'Affiliate', value: data.costStructure.affiliate || 0, color: COST_COLORS[3] },
    ].filter(item => item.value > 0);
  }, [data]);
  const costBreakdown = useMemo(() => {
    const items = [
      { name: 'Quảng cáo', amount: Number(data?.adCost || 0), color: COST_COLORS[0] },
      { name: 'Giá vốn', amount: Number(data?.cogs || 0), color: '#169B62' },
      { name: 'Phí vận chuyển', amount: Number(data?.logisticsCost || 0), color: '#E5A900' },
      { name: 'Phí hoàn', amount: Number(data?.returnCost || 0), color: '#DB4D4D' },
      { name: 'Phí giao bù', amount: Number(data?.replacementCost || 0), color: '#7648D8' },
      { name: 'Chi tiêu', amount: Number(data?.expenseCost || 0), color: '#64748B' },
    ];
    const total = items.reduce((sum, item) => sum + item.amount, 0);
    return { total, items: items.map(item => ({ ...item, percent: total > 0 ? (item.amount / total) * 100 : 0 })) };
  }, [data]);

  const platforms = data?.platformStats || [];
  const products = [...(data?.productStats || [])].sort((a, b) => b.totalRevenue - a.totalRevenue).slice(0, 5);
  const topProduct = products[0] || null;
  const orderFunnel = useMemo(() => {
    const sourceOrders = Array.isArray(data?.allOrders) ? data.allOrders : [];
    const isCancelled = order => order.status === 'cancelled' || order.delivery_status === 'cancelled';
    const isReturned = order => order.status === 'returned' || ['returning', 'returned', 'failed'].includes(order.delivery_status);
    const total = sourceOrders.length;
    const cancelled = sourceOrders.filter(isCancelled).length;
    const returned = sourceOrders.filter(order => !isCancelled(order) && isReturned(order)).length;
    const completed = sourceOrders.filter(order => (
      !isCancelled(order)
      && !isReturned(order)
      && !order.is_replacement
      && !order.is_seeding
    )).length;
    const counts = [
      { label: 'Tổng đơn', value: total },
      { label: 'Hoàn tất', value: completed },
      { label: 'Đơn huỷ', value: cancelled },
      { label: 'Đơn hoàn', value: returned },
    ];
    return counts.map(item => ({
      ...item,
      height: total > 0 ? (item.value / total) * 100 : 0,
      share: total ? (item.value / total) * 100 : 0,
    }));
  }, [data]);
  const orders = data?.recentOrders || [];
  const exportReport = async () => {
    if (!data || exporting) return;
    setExporting(true);
    try { await exportDashboardToPDF(data, periodLabel); }
    catch (error) { console.error(error); }
    finally { setExporting(false); }
  };
  const revenueTotal = Number(data?.totalRevenue || 0);
  const revenueGrowth = data?.revenueGrowth == null ? null : Number(data.revenueGrowth);
  const previousRevenue = revenueGrowth != null && revenueGrowth > -100 ? revenueTotal / (1 + revenueGrowth / 100) : null;
  const revenueDelta = previousRevenue == null ? null : revenueTotal - previousRevenue;
  const headerTabs = [
    { key: 'dashboard-top', label: 'Tổng quan', id: 'dashboard-top', icon: LayoutDashboard },
    { key: 'dashboard-performance', label: 'Hiệu suất', id: 'dashboard-performance', icon: ChartPie },
    { key: 'dashboard-finance', label: 'Chi phí', id: 'dashboard-finance', icon: WalletCards },
    { key: 'dashboard-channels', label: 'Kênh bán', id: 'dashboard-channels', icon: Store },
    { key: 'dashboard-products', label: 'Sản phẩm', id: 'dashboard-products', icon: Package },
    { key: 'dashboard-report', label: 'Báo cáo', action: exportReport, icon: FileBarChart },
    { key: 'dashboard-settings', label: 'Cài đặt', action: () => navigate('/admin/settings'), icon: Settings },
  ];
  const quickAccessEntries = quickAccess.map(entry => {
    const dashboardItem = headerTabs.find(tab => tab.key === entry.key);
    return { ...entry, icon: dashboardItem?.icon || QUICK_ACCESS_ICONS[entry.iconKey] || LayoutDashboard, target: dashboardItem?.id || entry.target, action: dashboardItem?.action };
  });
  const openQuickAccess = item => {
    setQuickAccessMenuOpen(false);
    if (item.action) item.action();
    else if (item.target && document.getElementById(item.target)) document.getElementById(item.target)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    else if (item.to) navigate(item.to);
  };
  const removeQuickAccess = async key => {
    const updatedItems = quickAccess.filter(item => item.key !== key);
    setQuickAccess(updatedItems);
    notifyQuickAccessChanged(updatedItems);
    setHeaderContextMenu(null);
    try {
      const response = await adminService.updateQuickAccess(updatedItems);
      if (Array.isArray(response.data?.data)) {
        setQuickAccess(response.data.data);
        notifyQuickAccessChanged(response.data.data);
      }
    } catch (error) {
      console.error(error);
      adminService.getQuickAccess().then(response => {
        if (Array.isArray(response.data?.data)) setQuickAccess(response.data.data);
      }).catch(console.error);
    }
  };
  const dashboardQuickAccess = (
    <nav aria-label="Truy cập nhanh dashboard" className="relative flex min-w-0 items-center gap-1 overflow-visible bg-surface-container-lowest px-0 py-0">
      <div className="flex min-w-0 flex-1 items-center gap-0.5 overflow-hidden">
        {quickAccessEntries.slice(0, 5).map((item, index) => { const Icon = item.icon; return <button key={item.key} type="button" title={item.label} onClick={() => openQuickAccess(item)} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); setQuickAccessMenuOpen(false); setHeaderContextMenu({ x: event.clientX, y: event.clientY, key: item.key, label: item.label }); }} className={`group inline-flex h-10 shrink-0 items-center gap-2 rounded-md pr-2.5 text-on-surface-variant transition-colors hover:bg-surface-container-low hover:text-primary sm:pr-3 ${index === 0 ? 'pl-0' : 'pl-2.5 sm:pl-3'}`}><Icon aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-on-surface-variant group-hover:text-primary" strokeWidth={1.8} /><span className="whitespace-nowrap text-[12px] font-medium">{item.label}</span></button>; })}
      </div>
      {quickAccessEntries.length > 5 && <div className="relative shrink-0">
        <button type="button" aria-label="Hiện thêm lối tắt" aria-haspopup="menu" aria-expanded={quickAccessMenuOpen} onClick={() => setQuickAccessMenuOpen(open => !open)} className="grid h-9 w-9 place-items-center rounded-full bg-surface-container-low text-on-surface-variant transition-colors hover:bg-primary-container hover:text-primary"><ChevronsRight aria-hidden="true" className="h-5 w-5" strokeWidth={2} /></button>
        {quickAccessMenuOpen && <div role="menu" className="absolute right-0 top-[calc(100%+9px)] z-[70] w-56 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 shadow-[0_12px_32px_rgba(24,24,27,.18)]">
          {quickAccessEntries.slice(5).map(item => { const Icon = item.icon; return <button key={item.key} type="button" role="menuitem" onClick={() => openQuickAccess(item)} onContextMenu={event => { event.preventDefault(); event.stopPropagation(); setQuickAccessMenuOpen(false); setHeaderContextMenu({ x: event.clientX, y: event.clientY, key: item.key, label: item.label }); }} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-[12px] font-medium text-on-surface transition-colors hover:bg-surface-container-low hover:text-primary"><Icon aria-hidden="true" className="h-4 w-4 text-on-surface-variant" strokeWidth={1.8} />{item.label}</button>; })}
        </div>}
      </div>}
      {headerContextMenu && <div role="menu" onClick={event => event.stopPropagation()} className="fixed z-[120] min-w-48 rounded-xl border border-outline-variant bg-white p-1.5 shadow-[0_12px_32px_rgba(24,24,27,.18)]" style={{ left: Math.min(headerContextMenu.x, window.innerWidth - 208), top: Math.min(headerContextMenu.y, window.innerHeight - 56) }}><button type="button" role="menuitem" onClick={() => removeQuickAccess(headerContextMenu.key)} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-low hover:text-primary"><span className="material-symbols-outlined text-[17px]">remove_circle_outline</span>Xóa khỏi quick access</button></div>}
    </nav>
  );

  return (
    <Layout headerContent={dashboardQuickAccess}>
      <main className="dashboard-font-scale -mx-4 -my-4 min-h-full bg-surface-container-low px-4 py-3 min-[1025px]:-mx-[60px] min-[1025px]:-my-8 min-[1025px]:px-8 min-[1025px]:py-3">
        <div className="mx-auto max-w-[1600px]">
          <div className="mb-6 flex flex-col gap-5 xl:flex-row xl:items-end xl:justify-between" id="dashboard-top">
            <div>
              <h1 className="text-[24px] font-bold tracking-[-.03em] text-on-surface">Tổng quan kinh doanh</h1>
              <p className="mt-1 text-[14px] text-on-surface-variant">Theo dõi doanh thu, đơn hàng và dòng tiền trên cùng một màn hình.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <button type="button" aria-label="Chọn khoảng thời gian" aria-haspopup="listbox" aria-expanded={periodMenuOpen} onClick={() => setPeriodMenuOpen(open => !open)} className={`inline-flex min-h-11 min-w-[148px] items-center gap-2 rounded-xl border bg-surface-container-lowest px-3 text-left shadow-sm transition hover:border-primary/40 hover:shadow-md ${periodMenuOpen ? 'border-primary/50 ring-2 ring-primary/10' : 'border-outline-variant'}`}>
                  <CalendarDays aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-primary" strokeWidth={1.8} />
                  <span className="flex-1 text-[12px] font-bold text-on-surface">{{ today: 'Hôm nay', this_week: 'Tuần này', this_month: 'Tháng này', last_month: 'Tháng trước', this_year: 'Năm nay', custom: 'Tùy chỉnh' }[filterType] || 'Tháng này'}</span>
                  <ChevronDown aria-hidden="true" className={`h-4 w-4 shrink-0 text-on-surface-variant transition-transform ${periodMenuOpen ? 'rotate-180' : ''}`} strokeWidth={1.8} />
                </button>
                {periodMenuOpen && <div role="listbox" aria-label="Khoảng thời gian" className="absolute right-0 top-[calc(100%+8px)] z-50 w-48 overflow-hidden rounded-xl border border-outline-variant bg-surface-container-lowest p-1.5 shadow-[0_12px_32px_rgba(24,24,27,.16)]">
                  {[[ 'today', 'Hôm nay' ], [ 'this_week', 'Tuần này' ], [ 'this_month', 'Tháng này' ], [ 'last_month', 'Tháng trước' ], [ 'this_year', 'Năm nay' ], [ 'custom', 'Tùy chỉnh' ]].map(([value, label]) => <button key={value} type="button" role="option" aria-selected={filterType === value} onClick={() => { setFilterType(value); setPeriodMenuOpen(false); }} className={`flex min-h-9 w-full items-center justify-between rounded-lg px-2.5 text-left text-[12px] transition ${filterType === value ? 'bg-primary text-white font-semibold' : 'text-on-surface hover:bg-surface-container-low hover:text-primary'}`}><span>{label}</span>{filterType === value && <span className="material-symbols-outlined text-[16px]">check</span>}</button>)}
                </div>}
              </div>
              {filterType === 'custom' && <div className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3 shadow-sm"><input aria-label="Từ ngày" type="date" value={customStart} max={customEnd} onChange={event => setCustomStart(event.target.value)} className="w-[125px] text-xs text-on-surface-variant outline-none" /><span className="text-outline-variant">–</span><input aria-label="Đến ngày" type="date" value={customEnd} min={customStart} max={dateInputToday()} onChange={event => setCustomEnd(event.target.value)} className="w-[125px] text-xs text-on-surface-variant outline-none" /></div>}
              <button onClick={exportReport} disabled={exporting || !data} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-primary px-4 text-[12px] font-bold text-white shadow-[0_6px_16px_rgba(74,44,42,.18)] transition hover:opacity-90 disabled:cursor-wait disabled:opacity-60"><span className={`material-symbols-outlined text-[18px] ${exporting ? 'animate-pulse' : ''}`}>{exporting ? 'hourglass_top' : 'download'}</span>{exporting ? 'Đang tạo…' : 'Xuất báo cáo'}</button>
            </div>
          </div>

          <section id="dashboard-assets" className="mb-5 scroll-mt-5 rounded-[18px] bg-[#fcfcfd] p-5 sm:p-6">
            <div className="flex flex-col gap-5 2xl:flex-row 2xl:items-center 2xl:justify-between 2xl:gap-6">
              <button type="button" onClick={() => setShowAnalysis(true)} aria-label="Mở phân tích hiệu quả kinh doanh" className="min-w-0 text-left xl:min-w-[280px] xl:flex-1">
                <p className="text-[14px] font-semibold tracking-[-.01em] text-[#18181b]">Doanh thu</p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="truncate text-[32px] font-bold leading-[1.05] tracking-[-.04em] text-[#111113] tabular-nums sm:text-[36px]">{loading ? '—' : money(data?.totalRevenue)}</p>
                  <div className="flex items-center gap-1.5">
                    {revenueGrowth != null && <span className={`inline-flex h-6 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold tabular-nums text-white ${revenueGrowth >= 0 ? 'bg-emerald-600' : 'bg-rose-600'}`}><TrendIcon value={revenueGrowth} className="h-3.5 w-3.5" />{Math.abs(revenueGrowth).toFixed(1)}%</span>}
                    {revenueDelta != null && <span className={`inline-flex h-6 items-center rounded-full px-2.5 text-[11px] font-semibold tabular-nums ${revenueDelta >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}>{revenueDelta > 0 ? '+' : ''}{money(revenueDelta)}</span>}
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] font-medium text-[#6b6b75]">
                  <span>So với kỳ trước{previousRevenue != null ? ` ${money(previousRevenue)}` : ''}</span>
                  <span className="text-[#c4c4cc]">·</span>
                  <span className="inline-flex items-center gap-1.5 text-[#18181b]"><CalendarDays aria-hidden="true" className="block h-3.5 w-3.5 shrink-0 text-[#71717a]" strokeWidth={1.7} />{periodRangeLabel}</span>
                </div>
              </button>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-7 xl:flex xl:shrink-0 xl:items-stretch xl:gap-2.5">
                <button type="button" onClick={() => setShowOrderAnalysis(true)} className="dashboard-summary-card dashboard-summary-wide col-span-2 min-w-0 text-left sm:col-span-2 xl:w-[148px] xl:shrink-0">
                  <span className="text-[11px] font-medium text-[#8e8e98]">Sản phẩm bán chạy</span>
                  <strong className="text-[18px] font-bold leading-tight tracking-[-.02em] text-[#18181b]">{loading ? '—' : Number(topProduct?.totalQty || 0).toLocaleString('vi-VN')}</strong>
                  <span className="flex min-w-0 items-center justify-between gap-2 text-[11px] font-medium text-[#52525b]"><span className="flex min-w-0 items-center gap-1.5">{topProduct?.product_image ? <img src={topProduct.product_image} alt="" className="h-[18px] w-[18px] rounded-full object-cover" /> : <span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-full bg-primary-container text-[9px] font-bold text-primary">{topProduct?.product_name?.slice(0, 1) || '•'}</span>}<span className="truncate">{topProduct?.product_name || 'Chưa có dữ liệu'}</span></span><span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md bg-[#f4f4f6] text-[#52525b]"><ChevronRight aria-hidden="true" className="block h-3 w-3" strokeWidth={2.2} /></span></span>
                </button>

                <button type="button" onClick={() => setShowFund(true)} className="dashboard-summary-card dashboard-summary-wide dashboard-summary-dark col-span-2 min-w-0 text-left sm:col-span-2 xl:w-[148px] xl:shrink-0">
                  <span className="text-[11px] font-medium text-white/65">Tài sản khả dụng</span>
                  <strong className="truncate text-[15px] font-bold leading-tight tracking-[-.02em] text-white">{fund ? preciseCompactMoney(fund.availableFundBalance ?? fund.totalFundBalance) : 'Đang tải…'}</strong>
                  <span className="flex items-center justify-between gap-2 text-[11px] font-medium text-white/75"><span>Số dư hiện tại</span><span className="grid h-[18px] w-[18px] shrink-0 place-items-center rounded-md bg-white text-primary"><ChevronRight aria-hidden="true" className="block h-3 w-3" strokeWidth={2.2} /></span></span>
                </button>

                <button type="button" onClick={() => setShowAnalysis(true)} className="dashboard-summary-card dashboard-summary-compact sm:col-span-1 xl:w-[82px] xl:shrink-0">
                  <span className="text-[11px] font-medium text-[#18181b]">Đơn hàng</span>
                  <span className="dashboard-summary-pill bg-[#cfcfd5] text-white">{loading ? '—' : compactMetric(data?.newOrders)}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#18181b]">{data?.ordersGrowth != null && <TrendIcon value={data.ordersGrowth} className="h-3 w-3" />}{data?.ordersGrowth != null ? `${Math.abs(Number(data.ordersGrowth)).toFixed(1)}%` : 'Kỳ này'}</span>
                </button>

                <button type="button" onClick={() => setShowAnalysis(true)} className="dashboard-summary-card dashboard-summary-compact dashboard-summary-highlight sm:col-span-1 xl:w-[126px] xl:shrink-0">
                  <span className="text-[11px] font-medium text-[#18181b]">Lợi nhuận</span>
                  <span className="dashboard-summary-pill bg-primary text-white">{loading ? '—' : preciseCompactMoney(data?.realProfit)}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#18181b]">{data?.realProfitGrowth != null && <TrendIcon value={data.realProfitGrowth} className="h-3 w-3" />}{data?.realProfitGrowth != null ? `${Math.abs(Number(data.realProfitGrowth)).toFixed(1)}%` : 'Kỳ này'}</span>
                </button>

                <button type="button" onClick={() => setShowAnalysis(true)} className="dashboard-summary-card dashboard-summary-compact sm:col-span-1 xl:w-[82px] xl:shrink-0">
                  <span className="text-[11px] font-medium text-[#18181b]">Tỷ lệ hoàn</span>
                  <span className="dashboard-summary-pill bg-[#cfcfd5] text-white">{loading ? '—' : `${Number(data?.returnRate || 0).toLocaleString('vi-VN')}%`}</span>
                  <span className="text-[11px] font-semibold text-[#18181b]">{Number(data?.returnedOrders || 0).toLocaleString('vi-VN')} đơn</span>
                </button>
              </div>
            </div>
            {!!fund?.platformBalances?.length && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-outline-variant/60 pt-3"><span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant">Doanh thu chưa rút</span>{fund.platformBalances.map(platform => <span key={platform.platform} className="rounded-full border border-outline-variant bg-white px-2.5 py-1 text-[10px] font-semibold capitalize text-on-surface-variant">{platform.platform} <b className="ml-1 text-primary">{compactMoney(platform.availableBalance)}</b></span>)}</div>}
          </section>

          <section id="dashboard-performance" className="mb-5 grid scroll-mt-5 gap-4 xl:grid-cols-[1.45fr_.95fr_1fr]">
            <Card className="p-5 sm:p-6">
              <SectionHeading eyebrow="Hiệu suất · doanh thu và đơn hàng" title="Xu hướng theo thời gian" action={<span className="rounded-full bg-surface-container-low px-3 py-1.5 text-[10px] font-bold text-on-surface-variant">{periodLabel}</span>} />
              <div className="mb-3 grid grid-cols-2 divide-x divide-outline-variant/70 border-b border-outline-variant/70 pb-3">
                <div className="pr-3"><div className="flex flex-wrap items-center gap-2"><strong className="text-[23px] font-black tracking-[-.045em] text-on-surface sm:text-[26px]">{loading ? '—' : compactMoney(data?.totalRevenue)}</strong>{!loading && <Growth value={data?.revenueGrowth} />}</div><p className="mt-0.5 text-[10px] text-on-surface-variant">Doanh thu trong kỳ</p></div>
                <div className="pl-4"><div className="flex flex-wrap items-center gap-2"><strong className="text-[23px] font-black tracking-[-.045em] text-on-surface sm:text-[26px]">{loading ? '—' : Number(data?.newOrders || 0).toLocaleString('vi-VN')}</strong>{!loading && <Growth value={data?.ordersGrowth} />}</div><p className="mt-0.5 text-[10px] text-on-surface-variant">Đơn hàng mới</p></div>
              </div>
              <div className="h-[220px] w-full sm:h-[240px]">
                {loading ? <div className="flex h-full items-center justify-center"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-outline-variant border-t-secondary" /></div> : <ResponsiveContainer width="100%" height="100%"><LineChart data={data?.chartData || []} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                  <CartesianGrid stroke="var(--admin-theme-border, #E3D8C7)" strokeDasharray="2 4" vertical />
                  <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--admin-theme-muted, #78665E)', fontWeight: 600 }} dy={7} minTickGap={20} />
                  <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--admin-theme-muted, #78665E)' }} tickFormatter={value => value >= 1e6 ? `${(value / 1e6).toFixed(0)}tr` : value >= 1000 ? `${(value / 1000).toFixed(0)}k` : value} />
                  <ChartTooltip cursor={{ stroke: 'var(--admin-theme-border, #E3D8C7)', strokeDasharray: '3 3' }} contentStyle={{ border: '1px solid var(--admin-theme-border, #E3D8C7)', borderRadius: 12, boxShadow: '0 12px 30px rgba(44,24,16,.1)', fontSize: 13 }} formatter={(value, name) => [money(value), name === 'revenue' ? 'Doanh thu' : 'Chi phí']} />
                  {data?.chartData?.length > 5 && <ReferenceLine x={data.chartData[Math.floor(data.chartData.length / 2)]?.date} stroke="var(--admin-theme-muted, #78665E)" strokeDasharray="4 4" opacity={0.55} />}
                  <Legend verticalAlign="top" align="right" height={26} iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 11, fontWeight: 700 }} formatter={value => value === 'revenue' ? 'Doanh thu' : 'Chi phí'} />
                  <Line type="monotone" dataKey="revenue" name="revenue" stroke="var(--admin-theme-primary, #4A2C2A)" strokeWidth={2.5} dot={false} activeDot={{ r: 4, fill: 'var(--admin-theme-primary, #4A2C2A)', stroke: '#fff', strokeWidth: 2 }} />
                  <Line type="monotone" dataKey="cost" name="cost" stroke="#E5484D" strokeWidth={2.25} dot={false} activeDot={{ r: 4, fill: '#E5484D', stroke: '#fff', strokeWidth: 2 }} />
                </LineChart></ResponsiveContainer>}
              </div>
            </Card>
            <Card className="flex h-full flex-col p-5 sm:p-6">
              <SectionHeading eyebrow="Cơ cấu chi phí" title="Tỷ trọng từng khoản" action={<span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-container text-secondary"><ChartPie className="h-5 w-5" strokeWidth={1.8} /></span>} />
              <div className="grid min-h-[285px] flex-1 grid-cols-[minmax(150px,1.1fr)_minmax(105px,.9fr)] items-center gap-2">
                <div className="relative h-full min-h-[270px] w-full">
                  {!loading && pieData.length > 0 ? <><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={pieData} dataKey="value" innerRadius="64%" outerRadius="91%" paddingAngle={3} cornerRadius={4} stroke="none">{pieData.map(item => <Cell key={item.name} fill={item.color} />)}</Pie></PieChart></ResponsiveContainer><div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center"><strong className="max-w-[105px] truncate text-[20px] font-black tracking-[-.04em] text-on-surface">{compactMoney((data?.adCost || 0) + (data?.cogs || 0) + (data?.logisticsCost || 0) + (data?.returnCost || 0) + (data?.affiliateFee || 0))}</strong><span className="mt-1 text-[9px] font-semibold text-on-surface-variant">Tổng chi phí</span></div></> : <div className="flex h-full items-center justify-center text-xs text-on-surface-variant">{loading ? 'Đang tải…' : 'Chưa có chi phí'}</div>}
                </div>
                <div className="flex h-full flex-col justify-center gap-4">{pieData.map(item => <div key={item.name}><div className="flex items-start gap-2"><span className="mt-0.5 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white" style={{ backgroundColor: item.color }} /><div className="min-w-0"><p className="text-[10px] font-semibold leading-tight text-on-surface-variant">{item.name}</p><strong className="mt-0.5 block text-[18px] font-black leading-tight text-on-surface">{item.value.toFixed(1)}%</strong></div></div></div>)}{!pieData.length && !loading && <span className="text-[10px] text-on-surface-variant">Chưa có dữ liệu</span>}</div>
              </div>
            </Card>
            <Card id="dashboard-channels" className="p-5 sm:p-6">
              <SectionHeading eyebrow="Kênh bán" title="Doanh thu theo nền tảng" action={<span aria-hidden="true" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-container text-secondary"><Store className="h-5 w-5" strokeWidth={1.8} /></span>} />
              <div className="h-[255px] w-full">
                {!loading && platforms.length ? <ResponsiveContainer width="100%" height="100%"><BarChart data={platforms.slice(0, 6)} layout="vertical" margin={{ top: 4, right: 8, left: 0, bottom: 2 }} barCategoryGap={12}>
                  <CartesianGrid stroke="var(--admin-theme-border, #E3D8C7)" strokeDasharray="4 4" horizontal={false} />
                  <XAxis type="number" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: 'var(--admin-theme-muted, #78665E)' }} tickFormatter={value => value >= 1e6 ? `${(value / 1e6).toFixed(0)}tr` : `${Math.round(value / 1000)}k`} />
                  <YAxis type="category" dataKey="source" width={72} axisLine={false} tickLine={false} tick={{ fontSize: 12, fill: 'var(--admin-theme-muted, #78665E)', fontWeight: 700 }} />
                  <ChartTooltip cursor={{ fill: 'var(--admin-theme-soft, #F5EFE6)' }} contentStyle={{ border: '1px solid var(--admin-theme-border, #E3D8C7)', borderRadius: 10, fontSize: 12 }} formatter={value => [money(value), 'Doanh thu']} />
                  <Bar dataKey="revenue" radius={[0, 5, 5, 0]} barSize={15}>{platforms.slice(0, 6).map((item, index) => <Cell key={item.source || index} fill={getPlatformColor(item.source, index)} />)}</Bar>
                </BarChart></ResponsiveContainer> : <div className="flex h-full items-center justify-center text-xs text-on-surface-variant">{loading ? 'Đang tải…' : 'Chưa có dữ liệu nền tảng'}</div>}
              </div>
              <div className="mt-1 flex items-center justify-between border-t border-outline-variant pt-3 text-[10px] text-on-surface-variant"><span>{platforms.length} nền tảng đang hoạt động</span><span className="font-bold text-secondary">{periodLabel}</span></div>
            </Card>
          </section>

          <section id="dashboard-finance" className="mb-5 grid scroll-mt-5 gap-4 xl:grid-cols-2">
            <Card id="dashboard-orders" className="scroll-mt-5 rounded-2xl border-[#ECECF1] p-5 shadow-[0_1px_3px_rgba(0,0,0,.03)] sm:px-[22px] sm:py-5">
              <SectionHeading eyebrow="Phân tích đơn hàng" title="Tình trạng xử lý" action={<button type="button" onClick={() => setShowOrderAnalysis(true)} aria-label="Mở phân tích đơn hàng" className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-container text-secondary transition hover:brightness-95"><svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M7 7h10v10"/></svg></button>} />
              <div className="grid grid-cols-4 gap-2 sm:gap-3" role="img" aria-label={`Biểu đồ tình trạng đơn hàng: ${orderFunnel.map(item => `${item.label} ${item.value}`).join(', ')}`}>
                {orderFunnel.map((item, index) => <div key={item.label} className="flex min-w-0 flex-col items-center gap-2">
                  <div className="relative h-[250px] w-full rounded-[10px]" style={index === 0 ? {} : { backgroundImage: 'repeating-linear-gradient(-45deg, transparent, transparent 6px, #E4E6EB 6px, #E4E6EB 7px)' }}>
                    <div className={`absolute inset-x-0 bottom-0 flex w-full flex-col items-center justify-end rounded-[10px] transition-[height,filter] duration-300 hover:brightness-[1.03] ${index === 0 ? 'border border-outline-variant bg-primary-container' : 'bg-primary'}`} style={{ height: `${item.height}%` }}>
                      {item.height >= 18 && <><strong className={`text-center text-[11px] font-semibold leading-[1.2] tracking-[-.015em] tabular-nums sm:text-[13px] ${index === 0 ? 'text-[#18181B]' : 'text-white'}`}>{Number(item.value).toLocaleString('vi-VN')}</strong><span className={`mb-[10px] mt-[5px] h-0.5 w-[14px] rounded-full ${index === 0 ? 'bg-primary' : 'bg-white/85'}`} aria-hidden="true" /></>}
                    </div>
                    {index > 0 && <span className="absolute left-1/2 z-[2] inline-flex h-[23px] -translate-x-1/2 items-center whitespace-nowrap rounded-md border border-primary/15 bg-surface-container-lowest px-2 text-[10px] font-semibold tracking-[-.01em] text-primary shadow-[0_2px_6px_rgba(0,0,0,.06)]" style={{ top: item.height < 18 ? 'calc(100% - 48px)' : `${Math.max(0, (100 - item.height) * 2.5 - 12)}px` }}>{item.share.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%</span>}
                    {item.height < 18 && <strong className="absolute left-1/2 -translate-x-1/2 text-center text-[11px] font-semibold leading-[1.2] tracking-[-.015em] tabular-nums text-primary sm:text-[13px]" style={{ bottom: `${Math.max(3, item.height * 2.5 + 3)}px` }}>{Number(item.value).toLocaleString('vi-VN')}</strong>}
                  </div>
                  <span className="text-center text-[10px] font-normal text-[#71717A] sm:text-xs">{item.label}</span>
                </div>)}
              </div>
            </Card>
            <Card className="rounded-2xl border-[#ECECF1] p-5 shadow-[0_1px_3px_rgba(0,0,0,.03)] sm:p-5">
              <SectionHeading eyebrow="Phân tích tài chính" title="Các khoản chi trong kỳ" description="Tổng chi phí" action={<label className="inline-flex h-[30px] shrink-0 items-center rounded-lg border border-outline-variant bg-white px-2.5 text-xs font-medium text-on-surface shadow-sm transition hover:bg-surface-container-low"><span className="sr-only">Chọn kỳ báo cáo</span><select aria-label="Kỳ báo cáo chi phí" value={filterType} onChange={event => setFilterType(event.target.value)} className="max-w-[118px] appearance-none bg-transparent pr-1 outline-none"><option value="today">Hôm nay</option><option value="this_week">Tuần này</option><option value="this_month">Tháng này</option><option value="last_month">Tháng trước</option><option value="this_year">Năm nay</option><option value="custom">Tùy chỉnh</option></select><svg className="ml-1 shrink-0" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></label>} />
              <strong className="my-4 block text-[30px] font-medium leading-[1.15] tracking-[-.025em] tabular-nums text-[#111113]">{compactMoney(costBreakdown.total)}</strong>
              <div className="mb-[18px] flex h-7 w-full items-stretch gap-[3px]" role="img" aria-label={`Cơ cấu tổng chi phí ${compactMoney(costBreakdown.total)}: ${costBreakdown.items.map(item => `${item.name} ${item.percent.toFixed(1)}%`).join(', ')}`}>
                {costBreakdown.items.filter(item => item.amount > 0).map(item => <div key={item.name} className="group relative min-w-[4px] overflow-visible rounded-[5px] transition-transform duration-150 hover:scale-y-[1.08]" style={{ flexGrow: item.amount, flexBasis: 0 }}>
                  <div className="relative h-full w-full overflow-hidden rounded-[5px]" style={{ backgroundColor: item.color }}><span className="absolute inset-0 bg-[repeating-linear-gradient(-45deg,rgba(255,255,255,.18)_0px,rgba(255,255,255,.18)_3px,transparent_3px,transparent_6px)]" /></div>
                  <div role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 flex -translate-x-1/2 flex-col whitespace-nowrap rounded-lg bg-[#18181B] px-2.5 py-1.5 text-[10px] leading-tight text-white opacity-0 shadow-lg transition-opacity duration-150 group-hover:opacity-100"><span className="font-medium text-white/75">{item.name}</span><strong className="mt-0.5 text-[11px] font-bold tabular-nums">{compactMoney(item.amount)}</strong></div>
                </div>)}
                {costBreakdown.total <= 0 && <div className="h-full w-full rounded-[5px] bg-surface-container" />}
              </div>
              <div className="flex flex-col gap-2.5">
                {costBreakdown.items.map(item => <div key={item.name} className="-mx-1 flex items-center justify-between rounded-md px-1 py-0.5 text-xs transition-colors hover:bg-surface-container-low">
                  <span className="flex min-w-0 items-center gap-[9px] text-on-surface-variant"><span className="h-[9px] w-[9px] shrink-0 rounded-[2.5px]" style={{ backgroundColor: item.color }} />{item.name}</span>
                  <span className="shrink-0 font-semibold tabular-nums text-on-surface">{compactMoney(item.amount)}</span>
                </div>)}
              </div>
              <div className="mt-4 flex items-center justify-between border-t border-outline-variant/60 pt-3"><span className="text-[10px] font-semibold text-on-surface-variant">Lợi nhuận thực trong kỳ</span><strong className={`text-[14px] font-bold ${(data?.realProfit || 0) < 0 ? 'text-rose-600' : 'text-primary'}`}>{preciseCompactMoney(data?.realProfit)}</strong></div>
            </Card>
          </section>

          <section id="dashboard-products" className="mb-5 grid scroll-mt-5 gap-4 xl:grid-cols-[.9fr_1.1fr]">
            <Card className="p-5 sm:p-6">
              <SectionHeading eyebrow="Hiệu quả bán hàng" title="Sản phẩm dẫn đầu" action={<button onClick={() => setShowOrderAnalysis(true)} className="text-[10px] font-bold text-secondary hover:underline">Phân tích đầy đủ</button>} />
              <div className="space-y-2.5">{products.length ? products.map((product, index) => <div key={product.productId || product.product_name || index} className="flex items-center gap-3 rounded-xl bg-surface-container-low p-2.5"><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[10px] font-black ${index === 0 ? 'bg-primary-container text-primary' : 'bg-surface-container-lowest text-on-surface-variant'}`}>{String(index + 1).padStart(2, '0')}</span>{product.product_image ? <img src={product.product_image} alt="" className="h-9 w-9 rounded-lg bg-surface-container-lowest object-cover" /> : <span className="material-symbols-outlined flex h-9 w-9 items-center justify-center rounded-lg bg-surface-container-lowest text-[18px] text-outline-variant">inventory_2</span>}<div className="min-w-0 flex-1"><p className="truncate text-[11px] font-bold text-on-surface">{product.product_name || 'Sản phẩm'}</p><p className="mt-0.5 text-[9px] text-on-surface-variant">Biên lãi gộp {product.grossMargin || 0}% · {product.totalQty || 0} sản phẩm</p></div><strong className="whitespace-nowrap text-[11px] text-on-surface">{compactMoney(product.totalRevenue)}</strong></div>) : <p className="rounded-xl bg-surface-container-low px-4 py-8 text-center text-xs text-on-surface-variant">Chưa có dữ liệu sản phẩm trong kỳ này.</p>}</div>
            </Card>

            <Card className="p-5 sm:p-6">
              <SectionHeading eyebrow="Hoạt động đơn hàng" title="Đơn hàng mới nhất" action={<button type="button" onClick={() => navigate('/admin/orders')} className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#009b8d] transition-colors hover:text-[#007f74]">Tất cả đơn hàng <ArrowRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.8} /></button>} />
              <div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left"><thead><tr className="border-b border-outline-variant/50 text-[9px] font-extrabold uppercase tracking-wider text-on-surface-variant"><th className="pb-2.5 pl-2">Mã đơn</th><th className="pb-2.5">Kênh</th><th className="pb-2.5">Ngày đặt</th><th className="pb-2.5 text-right">Giá trị</th><th className="pb-2.5 text-right">Trạng thái</th></tr></thead><tbody>{loading ? <tr><td colSpan="5" className="py-10 text-center text-xs text-on-surface-variant">Đang tải đơn hàng…</td></tr> : orders.slice(0, 5).map(order => {
                const status = order.status || 'completed';
                const statusMeta = status === 'returned' ? ['Hoàn trả', 'bg-rose-50 text-rose-600'] : status === 'pending' ? ['Chờ xử lý', 'bg-amber-50 text-amber-700'] : status === 'completed' ? ['Hoàn thành', 'bg-emerald-50 text-emerald-700'] : [status, 'bg-slate-100 text-on-surface-variant'];
                return <tr key={order._id} className="border-b border-slate-50 last:border-0"><td className="py-3 pl-2 text-[11px] font-extrabold text-secondary">#{order.orderId || String(order._id || '').slice(-5).toUpperCase()}</td><td className="py-3 text-[10px] font-semibold capitalize text-on-surface-variant">{order.source || 'POS'}</td><td className="py-3 text-[10px] text-on-surface-variant">{order.ordered_at ? new Date(order.ordered_at).toLocaleDateString('vi-VN') : '—'}</td><td className="py-3 text-right text-[11px] font-bold text-on-surface">{compactMoney(order.total_price)}</td><td className="py-3 text-right"><span className={`whitespace-nowrap rounded-full px-2 py-1 text-[9px] font-bold ${statusMeta[1]}`}>{statusMeta[0]}</span></td></tr>;
              })}{!loading && orders.length === 0 && <tr><td colSpan="5" className="py-10 text-center text-xs text-on-surface-variant">Chưa có đơn hàng trong kỳ này.</td></tr>}</tbody></table></div>
            </Card>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant bg-surface-container-lowest/80 px-4 py-3 text-[10px] text-on-surface-variant"><span>Dữ liệu báo cáo: <strong className="font-bold text-on-surface-variant">{periodLabel}</strong></span><button onClick={() => setShowAnalysis(true)} className="font-bold text-secondary hover:underline">Mở phân tích hiệu quả bán hàng</button></div>
        </div>
      </main>

      <DetailedAnalysisModal isOpen={showAnalysis} onClose={() => setShowAnalysis(false)} data={data} periodLabel={periodLabel} />
      <OrderAnalysisModal isOpen={showOrderAnalysis} onClose={() => setShowOrderAnalysis(false)} data={data} periodLabel={periodLabel} />
      {showFund && fund && <FundOverviewModal summary={fund} onClose={() => setShowFund(false)} />}
    </Layout>
  );
}
