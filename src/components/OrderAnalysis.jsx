import React, { useState, useMemo } from 'react';

const fmt = (n) => Math.round(n || 0).toLocaleString('vi-VN') + ' ₫';
const fmtPct = (n) => (n || 0).toFixed(1) + '%';
const fmtNum = (n) => (n || 0).toLocaleString('vi-VN');

const SORT_OPTIONS = [
  { key: 'totalRevenue', label: 'Doanh thu' },
  { key: 'totalQty', label: 'Số lượng bán' },
  { key: 'grossMargin', label: 'Biên lãi gộp' },
  { key: 'netMargin', label: 'Biên lãi thực (sau Ads)' },
  { key: 'returnedQty', label: 'Số lượng hoàn' },
  { key: 'returnRate', label: 'Tỉ lệ hoàn' },
];

function MarginBar({ value, max, color }) {
  const pct = max > 0 ? Math.max(0, (value / max)) * 100 : 0;
  return (
    <div className="flex-1 bg-surface-container-low rounded-full h-1.5 overflow-hidden">
      <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: color }} />
    </div>
  );
}

function ProductTable({ products }) {
  const [expandedKeys, setExpandedKeys] = useState({});
  const toggleExpand = (key) => setExpandedKeys(prev => ({...prev, [key]: !prev[key]}));

  const maxRevenue = Math.max(...products.map(p => p.totalRevenue), 1);
  const maxGrossMargin = Math.max(...products.map(p => p.grossMargin), 1);
  const maxNetMargin = Math.max(...products.map(p => Math.abs(p.netMargin)), 1);

  return (
    <ol className="space-y-3">
      {products.map((p, idx) => {
        const itemKey = p.productId || idx;
        const isExpanded = !!expandedKeys[itemKey];
        const hasVariants = p.variants && p.variants.length > 0 && (p.variants.length > 1 || p.variants[0].sku_id);

        return (
        <li key={itemKey}>
        <article className="rounded-2xl border border-outline-variant/60 bg-white p-4 shadow-sm transition-all duration-300 sm:p-5">
          <header className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="flex items-center gap-4 min-w-[280px]">
              {/* Rank */}
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-[13px] font-extrabold ${idx === 0 ? 'bg-primary text-white' : 'border border-outline-variant/60 bg-primary-container text-primary'}`}>
                {idx + 1}
              </span>
              {/* Ảnh sản phẩm */}
              <figure className="relative m-0">
                {p.product_image ? (
                  <img src={p.product_image} alt={p.product_name} className="w-14 h-14 rounded-xl object-cover border border-outline-variant/20 flex-shrink-0 shadow-sm" />
                ) : (
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-primary-container text-[17px] font-extrabold text-primary">
                    {(p.product_name || '?').charAt(0)}
                  </span>
                )}
                {p.returnedQty > 0 && (
                  <span className="absolute -right-2 -top-2 rounded-full border-2 border-white bg-error px-1.5 py-0.5 text-[10px] font-bold text-white" title="Có hàng hoàn">
                    !
                  </span>
                )}
              </figure>
              {/* Info */}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-[15px] text-on-surface line-clamp-2 leading-tight">{p.product_name}</p>
                <div className="flex items-center gap-2 mt-1">
                  <p className="text-[12px] text-on-surface-variant font-mono bg-surface-container-low w-fit px-2 py-0.5 rounded-md">{p.productId}</p>
                  {hasVariants && (
                    <button 
                      onClick={() => toggleExpand(itemKey)}
                      className="text-[11px] font-bold text-primary bg-primary/10 hover:bg-primary/20 px-2 py-0.5 rounded-md transition-colors flex items-center gap-1"
                    >
                      {isExpanded ? 'Thu gọn phân loại' : `Xem ${p.variants.length} phân loại`}
                      <span className="material-symbols-outlined text-[14px]">
                        {isExpanded ? 'expand_less' : 'expand_more'}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
            
            {/* Stats Grid */}
            <dl className="flex-1 grid grid-cols-2 lg:grid-cols-4 gap-3 w-full border-t md:border-t-0 md:border-l border-outline-variant/50 pt-4 md:pt-0 md:pl-4 mt-2 md:mt-0">
              {/* Doanh thu */}
              <div className="rounded-xl bg-surface-container-low p-3">
                <dt className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-1">Doanh thu</dt>
                <dd className="text-[15px] font-extrabold text-primary mb-2">{fmt(p.totalRevenue)}</dd>
                <MarginBar value={p.totalRevenue} max={maxRevenue} color="var(--admin-theme-primary, #4A2C2A)" />
              </div>
              {/* SL bán */}
              <div className="rounded-xl bg-surface-container-low p-3">
                <dt className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-1">SL Bán</dt>
                <dd className="text-[15px] font-bold text-on-surface">{fmtNum(p.totalQty)} <span className="text-[12px] font-medium text-on-surface-variant">cái</span></dd>
                {p.returnedQty > 0 && (
                  <span className="mt-2 flex items-center justify-between rounded-md bg-rose-50 px-2 py-1 text-[10px] font-bold text-rose-700">
                    <span>{fmtNum(p.returnedQty)} hoàn</span>
                    <span>{fmtPct(p.returnRate)}</span>
                  </span>
                )}
              </div>
              {/* Biên lãi gộp */}
              <div className="rounded-xl bg-surface-container-low p-3">
                <dt className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-1">Lãi gộp</dt>
                <dd className={`text-[15px] font-extrabold mb-2 ${p.grossMargin >= 30 ? 'text-[#059669]' : p.grossMargin >= 15 ? 'text-[#d97706]' : 'text-error'}`}>
                  {fmtPct(p.grossMargin)}
                </dd>
                <MarginBar value={p.grossMargin} max={maxGrossMargin} color={p.grossMargin >= 30 ? '#059669' : p.grossMargin >= 15 ? '#d97706' : '#dc2626'} />
              </div>
              {/* Biên lãi thực (sau Ads) */}
              <div className="rounded-xl bg-surface-container-low p-3">
                <dt className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-1">Sau Ads</dt>
                <dd className={`text-[15px] font-extrabold mb-2 ${p.netMargin >= 0 ? 'text-[#059669]' : 'text-error'}`}>
                  {fmtPct(p.netMargin)}
                </dd>
                <MarginBar value={Math.abs(p.netMargin)} max={maxNetMargin} color={p.netMargin >= 0 ? '#169B62' : '#dc2626'} />
              </div>
            </dl>
          </header>
          
          {/* Variants Expansion */}
          {isExpanded && hasVariants && (
            <section className="mt-4 border-t border-outline-variant/50 pt-4 md:pl-12">
               <h4 className="text-[12px] font-bold text-on-surface-variant mb-3 uppercase tracking-wider flex items-center gap-1.5">
                 <span className="material-symbols-outlined text-[16px]">category</span> Chi tiết phân loại
               </h4>
               <ul className="space-y-2">
                 {p.variants.map((v, i) => (
                    <li key={v.sku_id || i} className="flex flex-col md:flex-row md:items-center justify-between p-3 bg-surface-container-low rounded-xl border border-outline-variant/50 gap-3">
                      <div className="flex-1 min-w-[150px]">
                        <p className="font-bold text-[14px] text-on-surface">{v.sku_label || 'Mặc định'}</p>
                        {v.sku_id && <p className="text-[11px] text-on-surface-variant font-mono mt-0.5">{v.sku_id}</p>}
                      </div>
                      <div className="flex-1 grid grid-cols-2 md:grid-cols-4 gap-4 md:text-right">
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-0.5">Doanh thu</p>
                          <p className="font-black text-[13px] text-primary">{fmt(v.totalRevenue)}</p>
                        </div>
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-0.5">SL Bán</p>
                          <p className="font-bold text-[13px] text-on-surface">{fmtNum(v.totalQty)}</p>
                        </div>
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-0.5">Lãi Gộp</p>
                          <p className={`font-black text-[13px] ${v.grossMargin >= 30 ? 'text-[#059669]' : v.grossMargin >= 15 ? 'text-[#d97706]' : 'text-error'}`}>{fmtPct(v.grossMargin)}</p>
                        </div>
                        <div className="text-left md:text-right">
                          <p className="text-[10px] text-on-surface-variant uppercase font-bold tracking-wider mb-0.5">Sau Ads</p>
                          <p className={`font-black text-[13px] ${v.netMargin >= 0 ? 'text-[#059669]' : 'text-error'}`}>{fmtPct(v.netMargin)}</p>
                        </div>
                      </div>
                      {v.returnedQty > 0 && (
                        <div className="md:ml-4 md:w-16 text-left md:text-right border-t md:border-t-0 md:border-l border-outline-variant/30 pt-2 md:pt-0 pl-0 md:pl-4 mt-1 md:mt-0">
                          <p className="text-[10px] text-error uppercase font-bold tracking-wider mb-0.5">Hoàn</p>
                          <p className="font-bold text-[13px] text-error">{fmtNum(v.returnedQty)}</p>
                        </div>
                      )}
                    </li>
                 ))}
               </ul>
            </section>
          )}
        </article>
        </li>
      )})}
    </ol>
  );
}

export default function OrderAnalysisModal({ isOpen, onClose, data, periodLabel }) {
  const [sortKey, setSortKey] = useState('totalRevenue');
  const [sortAsc, setSortAsc] = useState(false);
  const [search, setSearch] = useState('');

  const rawProducts = data?.productStats || [];
  const sortedProducts = useMemo(() => {
    let list = rawProducts;
    const term = search.trim().toLowerCase();
    if (term) {
      list = list.filter(product => product.product_name?.toLowerCase().includes(term) || product.productId?.toLowerCase().includes(term));
    }
    return [...list].sort((a, b) => {
      const first = a[sortKey] ?? 0;
      const second = b[sortKey] ?? 0;
      return sortAsc ? first - second : second - first;
    });
  }, [rawProducts, sortKey, sortAsc, search]);

  const topRevenue = useMemo(() => [...rawProducts].sort((a, b) => b.totalRevenue - a.totalRevenue)[0], [rawProducts]);
  const topGrossMargin = useMemo(() => [...rawProducts].filter(product => product.totalQty > 0).sort((a, b) => b.grossMargin - a.grossMargin)[0], [rawProducts]);
  const topNetMargin = useMemo(() => [...rawProducts].filter(product => product.totalQty > 0).sort((a, b) => b.netMargin - a.netMargin)[0], [rawProducts]);
  const topReturned = useMemo(() => [...rawProducts].filter(product => product.returnedQty > 0).sort((a, b) => b.returnedQty - a.returnedQty)[0], [rawProducts]);

  const totalRevenue = rawProducts.reduce((sum, product) => sum + (Number(product.totalRevenue) || 0), 0);
  const totalQty = rawProducts.reduce((sum, product) => sum + (Number(product.totalQty) || 0), 0);
  const totalReturnedQty = rawProducts.reduce((sum, product) => sum + (Number(product.returnedQty) || 0), 0);

  if (!isOpen || !data) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 backdrop-blur-sm sm:p-5 animate-[fadeIn_0.2s_ease]">
      <section role="dialog" aria-modal="true" aria-labelledby="order-analysis-title" className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-[20px] border border-outline-variant/70 bg-surface-container-lowest shadow-[0_24px_70px_rgba(28,20,16,.22)]">
        <header className="flex shrink-0 items-start justify-between gap-4 border-b border-outline-variant/60 bg-white px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-primary-container text-primary">
              <span className="material-symbols-outlined text-[21px]">analytics</span>
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Phân tích đơn hàng</p>
              <h2 id="order-analysis-title" className="mt-1 text-[18px] font-bold tracking-[-.025em] text-on-surface sm:text-[20px]">Sản phẩm & điểm nổi bật</h2>
              <p className="mt-1 truncate text-xs text-on-surface-variant">Kỳ báo cáo: <strong className="font-semibold text-primary">{periodLabel}</strong><span className="mx-2 text-outline-variant">·</span>{rawProducts.length} sản phẩm</p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Đóng phân tích" className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-outline-variant/70 bg-white text-on-surface-variant transition hover:bg-surface-container-low hover:text-on-surface">
            <span className="material-symbols-outlined text-[19px]">close</span>
          </button>
        </header>

        <main className="flex-1 space-y-5 overflow-y-auto bg-surface-container-low/60 p-4 sm:p-6">
          <section aria-label="Tổng quan sản phẩm" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <SummaryMetric label="Sản phẩm" value={fmtNum(rawProducts.length)} icon="inventory_2" />
            <SummaryMetric label="Doanh thu" value={fmt(totalRevenue)} icon="payments" accent />
            <SummaryMetric label="Đã bán" value={fmtNum(totalQty) + ' cái'} icon="shopping_bag" />
            <SummaryMetric label="Số lượng hoàn" value={fmtNum(totalReturnedQty) + ' cái'} icon="assignment_return" warning={totalReturnedQty > 0} />
          </section>

          <section className="space-y-4">
            <header className="mb-4 flex items-end justify-between gap-3">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Tổng quan</p>
                <h3 className="mt-1 text-[17px] font-bold tracking-[-.025em] text-on-surface">Điểm nổi bật</h3>
              </div>
              <span className="hidden text-xs text-on-surface-variant sm:inline">Các chỉ số nổi bật trong kỳ</span>
            </header>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <InsightCard title="Bán chạy nhất" icon="workspace_premium" subtitle="Doanh thu cao nhất" product={topRevenue} value={topRevenue ? fmt(topRevenue.totalRevenue) : null} color="var(--admin-theme-primary, #4A2C2A)" />
              <InsightCard title="Biên lãi gộp" icon="monitoring" subtitle="Tỷ suất gộp cao nhất" product={topGrossMargin} value={topGrossMargin ? fmtPct(topGrossMargin.grossMargin) : null} color="#169B62" />
              <InsightCard title="Sinh lời sau Ads" icon="trending_up" subtitle="Biên lãi thực cao nhất" product={topNetMargin} value={topNetMargin ? fmtPct(topNetMargin.netMargin) : null} color="#5B5BD6" />
              <InsightCard title="Hoàn nhiều nhất" icon="assignment_return" subtitle="Sản phẩm có lượng hoàn cao nhất" product={topReturned} value={topReturned ? fmtNum(topReturned.returnedQty) + ' cái · ' + fmtPct(topReturned.returnRate) : null} color="#DB4D4D" isWarning />
            </div>
          </section>

          <section className="space-y-4">
            <header className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.12em] text-secondary">Chi tiết</p>
                <div className="mt-1 flex items-baseline gap-2">
                  <h3 className="text-[17px] font-bold tracking-[-.025em] text-on-surface">Phân tích sản phẩm</h3>
                  <span className="text-xs font-medium text-on-surface-variant">{sortedProducts.length} sản phẩm</span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="flex min-w-[190px] flex-1 items-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container-low px-3 py-2 lg:flex-none">
                  <span className="material-symbols-outlined text-[17px] text-on-surface-variant">search</span>
                  <input type="search" placeholder="Tìm sản phẩm..." value={search} onChange={event => setSearch(event.target.value)} className="w-full bg-transparent text-[12px] text-on-surface outline-none placeholder:text-on-surface-variant/70" />
                </label>
                <label className="flex h-9 items-center gap-2 rounded-xl border border-outline-variant/70 bg-white px-3 text-[12px] font-semibold text-on-surface-variant">
                  <span className="hidden sm:inline">Sắp xếp</span>
                  <select value={sortKey} onChange={event => setSortKey(event.target.value)} className="max-w-[170px] bg-transparent text-on-surface outline-none">
                    {SORT_OPTIONS.map(option => <option key={option.key} value={option.key}>{option.label}</option>)}
                  </select>
                </label>
                <button type="button" onClick={() => setSortAsc(value => !value)} aria-label={sortAsc ? 'Sắp xếp giảm dần' : 'Sắp xếp tăng dần'} className="grid h-9 w-9 place-items-center rounded-xl border border-outline-variant/70 bg-white text-on-surface-variant transition hover:bg-surface-container-low">
                  <span className="material-symbols-outlined text-[17px]">{sortAsc ? 'arrow_upward' : 'arrow_downward'}</span>
                </button>
              </div>
            </header>
            {sortedProducts.length ? <ProductTable products={sortedProducts} sortKey={sortKey} /> : <div className="rounded-xl border border-dashed border-outline-variant px-4 py-10 text-center text-sm text-on-surface-variant">{rawProducts.length ? 'Không tìm thấy sản phẩm phù hợp.' : 'Chưa có dữ liệu sản phẩm trong kỳ này.'}</div>}
          </section>
        </main>
      </section>
    </div>
  );
}

function SummaryMetric({ label, value, icon, accent, warning }) {
  const tone = warning ? 'text-rose-600 bg-rose-50' : accent ? 'text-primary bg-primary-container' : 'text-on-surface-variant bg-surface-container-low';
  return (
    <article className="rounded-2xl border border-outline-variant/70 bg-white p-3.5 shadow-[0_2px_10px_rgba(44,24,16,.035)] sm:p-4">
      <header className="flex items-center gap-2">
        <span className={'grid h-8 w-8 shrink-0 place-items-center rounded-lg ' + tone}>
          <span className="material-symbols-outlined text-[17px]">{icon}</span>
        </span>
        <span className="text-[11px] font-semibold text-on-surface-variant">{label}</span>
      </header>
      <strong className="mt-3 block truncate text-[16px] font-extrabold tracking-[-.02em] text-on-surface sm:text-[18px]">{value}</strong>
    </article>
  );
}
function InsightCard({ title, subtitle, product, value, color, isWarning, icon }) {
  return (
    <article className="flex min-h-[158px] flex-col rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3.5 shadow-[0_2px_8px_rgba(44,24,16,.035)]">
      <header className="flex items-start gap-2.5">
        <span className={'grid h-8 w-8 shrink-0 place-items-center rounded-lg ' + (isWarning ? 'bg-rose-50' : 'bg-primary-container')} style={{ color }}>
          <span className="material-symbols-outlined text-[17px]">{icon || (isWarning ? 'warning' : 'insights')}</span>
        </span>
        <div className="min-w-0">
          <h4 className="truncate text-[12px] font-bold text-on-surface">{title}</h4>
          <p className="mt-0.5 line-clamp-2 text-[10px] leading-snug text-on-surface-variant">{subtitle}</p>
        </div>
      </header>
      {product ? (
        <div className="mt-auto pt-3">
          <strong className="block truncate text-[18px] font-extrabold tracking-[-.025em]" style={{ color }}>{value}</strong>
          <figure className="mt-2 flex min-w-0 items-center gap-2 rounded-lg bg-surface-container-low p-2">
            {product.product_image ? <img src={product.product_image} alt="" className="h-8 w-8 shrink-0 rounded-md border border-outline-variant/50 object-cover" /> : <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-primary-container text-[12px] font-bold text-primary">{(product.product_name || '?').charAt(0)}</span>}
            <span className="truncate text-[11px] font-semibold text-on-surface">{product.product_name}</span>
          </figure>
        </div>
      ) : <p className="mt-auto pt-3 text-[11px] font-medium text-on-surface-variant">Chưa có dữ liệu trong kỳ</p>}
    </article>
  );
}
