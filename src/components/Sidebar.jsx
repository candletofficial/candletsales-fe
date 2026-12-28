import { NavLink, useLocation } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { adminService } from '../services/adminService';
import {
  BookOpen, Box, Calculator, ChartNoAxesCombined, ChevronUp, ClipboardCheck,
  Droplet, FlaskConical, LayoutDashboard, MessageCircle, Package, PanelsTopLeft, ReceiptText,
  Search, Settings2, ShoppingBag, Star, Store, Tag, Truck, UsersRound, Video, Wallet, X,
} from 'lucide-react';
import { notifyQuickAccessChanged } from '../utils/quickAccess';

const NAV_ITEMS = [
  {
    isSection: true,
    label: 'Tổng quan',
  },
  {
    to: '/admin/dashboard',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1" />
        <rect x="14" y="3" width="7" height="7" rx="1" />
        <rect x="3" y="14" width="7" height="7" rx="1" />
        <rect x="14" y="14" width="7" height="7" rx="1" />
      </svg>
    ),
    label: 'Dashboard',
  },
  {
    isSection: true,
    label: 'Quản lý Kho',
  },
  {
    to: '/admin/materials',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
        <polyline points="3.27 6.96 12 12.01 20.73 6.96"></polyline>
        <line x1="12" y1="22.08" x2="12" y2="12"></line>
      </svg>
    ),
    label: 'Nguyên vật liệu',
  },
  {
    to: '/admin/essential-oils',
    icon: (
      <span className="material-symbols-outlined text-[20px]">water_drop</span>
    ),
    label: 'Tinh dầu',
  },
  {
    to: '/admin/imports',
    icon: (
      <span className="material-symbols-outlined text-[20px]">local_shipping</span>
    ),
    label: 'Nhập hàng',
  },
  {
    to: '/admin/inventory-checks',
    icon: (
      <span className="material-symbols-outlined text-[20px]">fact_check</span>
    ),
    label: 'Kiểm kho',
  },
  {
    isSection: true,
    label: 'Bán hàng',
  },
  {
    to: '/admin/products',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M20 16.2A2 2 0 0 0 21 14.5V9.5A2 2 0 0 0 20 7.8L13 3.8a2 2 0 0 0-2 0L4 7.8A2 2 0 0 0 3 9.5v5A2 2 0 0 0 4 16.2l7 4a2 2 0 0 0 2 0l7-4z" />
        <polyline points="3.29 7.8 12 12.7 20.71 7.8" />
        <line x1="12" y1="22" x2="12" y2="12" />
        <line x1="12" y1="12" x2="12" y2="2" />
      </svg>
    ),
    label: 'Sản phẩm',
  },
  {
    to: '/admin/custom-products',
    icon: (
      <span className="material-symbols-outlined text-[20px]">experiment</span>
    ),
    label: 'Đơn Custom',
  },
  {
    to: '/admin/pos',
    icon: (
      <span className="material-symbols-outlined text-[20px]">point_of_sale</span>
    ),
    label: 'POS Bán hàng',
  },
  {
    to: '/admin/orders',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2" />
        <rect x="9" y="3" width="6" height="4" rx="1" />
        <line x1="9" y1="12" x2="15" y2="12" />
        <line x1="9" y1="16" x2="13" y2="16" />
      </svg>
    ),
    label: 'Đơn hàng',
  },
  {
    to: '/admin/batch-shipping',
    icon: (
      <span className="material-symbols-outlined text-[20px]">local_shipping</span>
    ),
    label: 'Giao hàng loạt',
  },
  {
    to: '/admin/messenger-bot',
    icon: (
      <span className="material-symbols-outlined text-[20px]">smart_toy</span>
    ),
    label: 'Bot Messenger',
  },
  {
    isSection: true,
    label: 'Tài chính & Marketing',
  },
  {
    to: '/admin/fund',
    icon: (
      <span className="material-symbols-outlined text-[20px]">account_balance</span>
    ),
    label: 'Tài sản chung',
  },
  {
    to: '/admin/expenses',
    icon: (
      <span className="material-symbols-outlined text-[20px]">receipt_long</span>
    ),
    label: 'Chi tiêu',
  },
  {
    to: '/admin/ad-costs',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M22 12h-4l-3 9L9 3l-3 9H2" />
      </svg>
    ),
    label: 'Chi phí Quảng cáo',
  },
  {
    to: '/admin/coupons',
    icon: (
      <span className="material-symbols-outlined text-[20px]">local_offer</span>
    ),
    label: 'Khuyến mãi',
  },
  {
    to: '/admin/posts',
    icon: (
      <span className="material-symbols-outlined text-[20px]">auto_stories</span>
    ),
    label: 'Bài viết & Câu chuyện',
  },
  {
    to: '/admin/custom-page',
    icon: (
      <span className="material-symbols-outlined text-[20px]">edit_note</span>
    ),
    label: 'Trang Custom',
  },
  {
    isSection: true,
    label: 'Công cụ',
  },
  {
    label: 'Công cụ tính',
    isGroup: true,
    icon: (
      <span className="material-symbols-outlined text-[20px]">calculate</span>
    ),
    children: [
      {
        to: '/admin/tools/shopee',
        icon: (
          <span className="w-5 h-5 rounded flex-shrink-0 overflow-hidden">
            <svg viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
              <rect width="100" height="100" rx="18" fill="#EE4D2D"/>
              <path d="M50 18C43.4 18 38 23.4 38 30H28C26.3 30 25 31.3 25 33L22 72C22 73.7 23.3 75 25 75H75C76.7 75 78 73.7 78 72L75 33C75 31.3 73.7 30 72 30H62C62 23.4 56.6 18 50 18ZM50 24C53.3 24 56 26.7 56 30H44C44 26.7 46.7 24 50 24ZM50 52C46.7 52 44 49.3 44 46C44 42.7 46.7 40 50 40C53.3 40 56 42.7 56 46C56 49.3 53.3 52 50 52Z" fill="white"/>
            </svg>
          </span>
        ),
        label: 'Shopee',
      },
      {
        to: '/admin/tools/tiktok',
        icon: (
          <span className="w-5 h-5 bg-[#010101] rounded flex items-center justify-center flex-shrink-0">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="white"><path d="M19.59 6.69a4.83 4.83 0 01-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 01-2.88 2.5 2.89 2.89 0 01-2.89-2.89 2.89 2.89 0 012.89-2.89c.28 0 .54.04.79.1V9.01a6.33 6.33 0 00-.79-.05 6.34 6.34 0 00-6.34 6.34 6.34 6.34 0 006.34 6.34 6.34 6.34 0 006.33-6.34V8.69a8.23 8.23 0 004.84 1.56V6.79a4.85 4.85 0 01-1.07-.1z"/></svg>
          </span>
        ),
        label: 'TikTok Shop',
        comingSoon: true,
      },
    ],
  },
  {
    to: '/admin/tools/label-mockup',
    icon: (
      <span className="material-symbols-outlined text-[20px]">view_in_ar</span>
    ),
    label: 'Mockup tem cốc',
  },
  {
    isSection: true,
    label: 'Hệ thống',
  },
  {
    to: '/admin/users',
    icon: (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
    label: 'Quản lý tài khoản',
  },
  {
    to: '/admin/settings',
    icon: <span className="material-symbols-outlined text-[19px]">settings</span>,
    label: 'Cài đặt',
  },
];

const NAV_SCROLL_KEY = 'candlet-admin-nav-scroll';
const ICONS = {
  dashboard: LayoutDashboard, package: Package, droplet: Droplet, truck: Truck,
  checklist: ClipboardCheck, box: Box, flask: FlaskConical, store: Store,
  receipt: ReceiptText, message: MessageCircle, wallet: Wallet, chart: ChartNoAxesCombined,
  tag: Tag, book: BookOpen, layout: PanelsTopLeft, users: UsersRound, settings: Settings2,
  bag: ShoppingBag, video: Video, calculator: Calculator,
};
const NAV_ICON_BY_PATH = {
  '/admin/dashboard': 'dashboard', '/admin/materials': 'package', '/admin/essential-oils': 'droplet',
  '/admin/imports': 'truck', '/admin/inventory-checks': 'checklist', '/admin/products': 'box',
  '/admin/custom-products': 'flask', '/admin/pos': 'store', '/admin/orders': 'receipt',
  '/admin/batch-shipping': 'truck',
  '/admin/messenger-bot': 'message', '/admin/fund': 'wallet', '/admin/expenses': 'receipt',
  '/admin/ad-costs': 'chart', '/admin/coupons': 'tag', '/admin/posts': 'book',
  '/admin/custom-page': 'layout', '/admin/tools/label-mockup': 'box', '/admin/users': 'users',
  '/admin/settings': 'settings', '/admin/tools/shopee': 'bag', '/admin/tools/tiktok': 'video',
};

function SidebarIcon({ name, className = '', active = false }) {
  const Icon = ICONS[name] || PanelsTopLeft;
  return <Icon aria-hidden="true" className={`sidebar-lucide-icon h-[17px] w-[17px] shrink-0 transition-transform duration-150 ${active ? 'scale-[1.04]' : ''} ${className}`} strokeWidth={active ? 2.1 : 1.8} fill="none" />;
}

export default function Sidebar({ isOpen, onClose }) {
  const location = useLocation();
  const [openGroups, setOpenGroups] = useState(() => {
    // Auto-open if on a tool page
    return location.pathname.startsWith('/admin/tools') ? { 'Công cụ tính': true } : {};
  });
  const [collapsedSections, setCollapsedSections] = useState({});
  const [navSearch, setNavSearch] = useState('');
  const [sidebarContextMenu, setSidebarContextMenu] = useState(null);
  const navRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const focusSearch = (event) => {
      if (event.key === '/' && !['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName) && !document.activeElement?.isContentEditable) {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', focusSearch);
    return () => window.removeEventListener('keydown', focusSearch);
  }, []);
  useEffect(() => {
    const closeMenu = () => setSidebarContextMenu(null);
    const closeOnEscape = event => { if (event.key === 'Escape') closeMenu(); };
    window.addEventListener('click', closeMenu);
    window.addEventListener('scroll', closeMenu, true);
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('scroll', closeMenu, true);
      window.removeEventListener('keydown', closeOnEscape);
    };
  }, []);
  useLayoutEffect(() => {
    const savedPosition = Number(sessionStorage.getItem(NAV_SCROLL_KEY) || 0);
    const frame = window.requestAnimationFrame(() => {
      if (navRef.current) navRef.current.scrollTop = savedPosition;
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  const toggleGroup = (label) => setOpenGroups(g => ({ ...g, [label]: !g[label] }));
  const showQuickAccessMenu = (event, item) => {
    event.preventDefault();
    event.stopPropagation();
    setSidebarContextMenu({ x: event.clientX, y: event.clientY, item: { key: item.to, label: item.label, to: item.to, iconKey: NAV_ICON_BY_PATH[item.to] || 'layout' } });
  };
  const addSidebarQuickAccess = async () => {
    if (!sidebarContextMenu) return;
    try {
      const response = await adminService.getQuickAccess();
      const current = Array.isArray(response.data?.data) ? response.data.data : [];
      if (!current.some(entry => entry.key === sidebarContextMenu.item.key)) {
        const updated = [...current, sidebarContextMenu.item];
        const saved = await adminService.updateQuickAccess(updated);
        notifyQuickAccessChanged(Array.isArray(saved.data?.data) ? saved.data.data : updated);
      }
    } catch (error) {
      console.error('Không thể thêm shortcut quick access:', error);
    }
    setSidebarContextMenu(null);
  };

  const linkClass = (isActive) => `group relative mx-0 flex min-h-[36px] items-center gap-2.5 rounded-lg border border-transparent px-3 py-2 text-[13px] transition-colors duration-150 ${isActive
    ? 'border-[#e1e3e7] bg-white font-semibold text-[#111113] shadow-[0_1px_3px_rgba(0,0,0,.06)]'
    : 'font-medium text-[#52525b] hover:bg-black/[.035] hover:text-[#18181b]'}`;
  const normalizedSearch = navSearch.trim().toLocaleLowerCase('vi');
  const visibleNavItems = normalizedSearch
    ? NAV_ITEMS.flatMap((item) => {
        if (item.isSection) return [];
        if (item.isGroup) {
          const children = item.children.filter((child) => child.label.toLocaleLowerCase('vi').includes(normalizedSearch));
          if (item.label.toLocaleLowerCase('vi').includes(normalizedSearch)) return [item];
          return children.length ? [{ ...item, children }] : [];
        }
        return item.label.toLocaleLowerCase('vi').includes(normalizedSearch) ? [item] : [];
      })
    : (() => {
        let sectionCollapsed = false;
        return NAV_ITEMS.filter((item) => {
          if (item.isSection) {
            sectionCollapsed = Boolean(collapsedSections[item.label]);
            return true;
          }
          return !sectionCollapsed;
        });
      })();
  const navIcon = (item, active = false) => <SidebarIcon name={item.isGroup ? 'calculator' : NAV_ICON_BY_PATH[item.to]} active={active} />;
  return (
    <aside aria-label="Điều hướng quản trị" className={`sidebar z-40 overflow-hidden border-r border-[#e7e9ec] bg-[#f6f6f7] ${isOpen ? 'open' : ''}`}>
      <div className="shrink-0 px-3 pb-2 pt-3">
        <div className="mb-3 flex h-10 items-center justify-center px-1"><img src="/brand-wordmark-transparent.png" alt="Candlet Shop" className="h-9 w-[142px] object-contain object-center" /></div>
        <div className="mb-2 flex justify-end lg:hidden"><button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-on-surface-variant transition hover:bg-white hover:text-primary" aria-label="Đóng thanh điều hướng"><X className="h-4 w-4" strokeWidth={1.8} /></button></div>
        <label className="group relative block">
          <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-[17px] w-[17px] -translate-y-1/2 text-[#737b85] transition group-focus-within:text-primary" strokeWidth={1.8} />
          <input
            ref={searchInputRef}
            type="search"
            value={navSearch}
            onChange={(event) => setNavSearch(event.target.value)}
            placeholder="Search"
            className="h-9 w-full rounded-lg border border-[#e6e6ea] bg-[#efeff2] pl-9 pr-9 text-[13px] font-normal text-[#18181b] outline-none transition placeholder:text-[#71717a] focus:border-[#d4d4d8] focus:bg-white focus:shadow-sm"
          />
          {navSearch ? <button type="button" onClick={() => setNavSearch('')} className="absolute right-1.5 top-1/2 grid h-6 w-6 -translate-y-1/2 place-items-center rounded-md text-[#7d858f] hover:bg-white hover:text-primary" aria-label="Xóa tìm kiếm"><X className="h-3.5 w-3.5" strokeWidth={1.8} /></button> : <kbd className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-[5px] border border-[#e2e2e7] bg-white text-[11px] font-medium text-[#71717a] shadow-[0_1px_0_rgba(0,0,0,.03)]">/</kbd>}
        </label>
      </div>

      <nav
        ref={navRef}
        onScroll={(event) => sessionStorage.setItem(NAV_SCROLL_KEY, String(event.currentTarget.scrollTop))}
        className="sidebar-nav overflow-y-auto overflow-x-hidden py-1 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-[#cbd0d6]"
      >
        {normalizedSearch && visibleNavItems.length === 0 && <div className="mx-2 mt-4 rounded-2xl border border-dashed border-outline-variant bg-white/60 px-4 py-7 text-center"><span className="material-symbols-outlined text-2xl text-on-surface-variant/50">search_off</span><p className="mt-2 text-xs font-bold text-on-surface">Không tìm thấy chức năng</p><p className="mt-1 text-[10px] text-on-surface-variant">Thử tìm bằng từ khóa khác</p></div>}
        {visibleNavItems.map((item, idx) => {
          if (item.isSection) {
            const isCollapsed = !normalizedSearch && Boolean(collapsedSections[item.label]);
            return (
              <button key={`sec-${idx}`} type="button" aria-expanded={!isCollapsed} onClick={() => setCollapsedSections((current) => ({ ...current, [item.label]: !current[item.label] }))} className="group/section flex w-full items-center justify-between rounded-md px-2 pb-1 pt-3.5 text-left transition-colors hover:bg-black/[.025] first:pt-1">
                <span className="flex min-w-0 items-center gap-[7px]">
                  <ChevronUp aria-hidden="true" className={`h-3 w-3 shrink-0 text-[#9ca3af] transition-transform ${isCollapsed ? 'rotate-180' : ''}`} strokeWidth={1.8} />
                  <span className="truncate text-[10px] font-medium uppercase tracking-[.055em] text-[#8e8e98]">{item.label}</span>
                </span>
              </button>
            );
          }
          if (item.isGroup) {
            const isOpen = normalizedSearch ? true : !!openGroups[item.label];
            const isChildActive = item.children.some(c => location.pathname === c.to);
            return (
              <div key={item.label}>
                <button
                  onClick={() => toggleGroup(item.label)}
                  className={`${linkClass(!isOpen && isChildActive)} ${!isOpen && isChildActive ? 'sidebar-link-active' : isChildActive ? 'font-semibold text-[#18181b]' : ''} w-[calc(100%_-_0.5rem)] text-left`}
                >
                  <span className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center transition ${!isOpen && isChildActive ? 'text-primary' : isChildActive ? 'text-[#18181b]' : 'text-[#6b6b75] group-hover:text-[#18181b]'}`}>{navIcon(item, isChildActive)}</span>
                  <span className="flex-1">{item.label}</span>
                  <ChevronUp aria-hidden="true" className={`h-3 w-3 text-[#9ca3af] transition-transform ${isOpen ? '' : 'rotate-180'}`} strokeWidth={1.8} />
                </button>
                <div className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out ${isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`}>
                  <div className="min-h-0 overflow-hidden"><div className="mb-1 ml-5 mt-1 space-y-0.5 border-l border-[#dfe2e6] pl-2.5">
                    {item.children.map(child => (
                      <NavLink
                        key={child.to}
                        to={child.to}
                        onClick={onClose}
                        onContextMenu={event => showQuickAccessMenu(event, child)}
                        className={({ isActive }) =>
                          `relative flex items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] transition-colors ${
                            isActive
                              ? 'bg-primary/[.08] font-semibold text-primary before:absolute before:-left-[11px] before:top-1.5 before:bottom-1.5 before:w-[2px] before:rounded-full before:bg-primary'
                              : 'font-medium text-[#52525b] hover:bg-black/[.035] hover:text-[#18181b]'
                          }`
                        }
                      >
                        <span className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center ${location.pathname === child.to ? 'text-primary' : 'text-[#6b6b75]'}`}>{navIcon(child, location.pathname === child.to)}</span>
                        <span className="min-w-0 flex-1 truncate">{child.label}</span>
                        {child.comingSoon && (
                          <span className="text-[10px] font-bold bg-[#fef3c7] text-[#d97706] px-1.5 py-0.5 rounded-full">Soon</span>
                        )}
                      </NavLink>
                    ))}
                  </div></div>
                </div>
              </div>
            );
          }
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={onClose}
              onContextMenu={event => showQuickAccessMenu(event, item)}
              className={({ isActive }) => `${linkClass(isActive)} ${isActive ? 'sidebar-link-active' : ''}`}
            >
              {({ isActive }) => <><span className={`flex h-[17px] w-[17px] shrink-0 items-center justify-center transition ${isActive ? 'text-primary' : 'text-[#6b6b75] group-hover:text-[#18181b]'}`}>{navIcon(item, isActive)}</span><span className="truncate">{item.label}</span></>}
            </NavLink>
          );
        })}
      </nav>

      {sidebarContextMenu && createPortal(<div role="menu" onClick={event => event.stopPropagation()} className="fixed z-[120] min-w-52 rounded-xl border border-outline-variant bg-white p-1.5 shadow-[0_12px_32px_rgba(24,24,27,.18)]" style={{ left: Math.min(sidebarContextMenu.x, window.innerWidth - 220), top: Math.min(sidebarContextMenu.y, window.innerHeight - 56) }}>
        <button type="button" role="menuitem" onClick={addSidebarQuickAccess} className="flex min-h-10 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-low hover:text-primary"><Star aria-hidden="true" className="h-4 w-4 text-primary" strokeWidth={1.8} />Thêm vào quick access</button>
      </div>, document.body)}

    </aside>
  );
}
