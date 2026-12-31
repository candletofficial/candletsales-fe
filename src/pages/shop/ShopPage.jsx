import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { shopService } from '../../services/shopService';
import { useAuth } from '../../hooks/useAuth';
import { useWishlist } from '../../hooks/useWishlist';
import { resolveTagColor } from '../../utils/productTagUtils';
import { getImageUrl } from '../../utils/imageUtils';

function OutOfStockStamp({ compact = false }) {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-40 -translate-x-1/2 -translate-y-1/2 -rotate-[7deg] opacity-90 mix-blend-multiply">
      <div
        className={`relative overflow-hidden rounded-[4px] border-[#7A2F2B] shadow-[inset_0_0_0_1px_rgba(122,47,43,0.32),0_2px_0_rgba(122,47,43,0.18)] ${compact ? 'border-2 px-0.5 py-0.5' : 'border-[3px] px-1 py-1'
          }`}
      >
        <div
          className={`flex items-center justify-center border-y-2 border-[#7A2F2B] text-[#7A2F2B] ${compact
            ? 'min-w-[82px] gap-0.5 px-1 py-1'
            : 'min-w-[132px] gap-1.5 px-2 py-1.5 sm:min-w-[154px] sm:gap-2 sm:px-3 sm:py-2'
            }`}
        >
          <span className={compact ? 'text-[5px]' : 'text-[8px] sm:text-[10px]'} aria-hidden="true">
            ★
          </span>
          <span
            className={`whitespace-nowrap font-mono font-black uppercase leading-none tracking-[0.04em] ${compact ? 'text-[8px]' : 'text-[12px] sm:text-[14px]'
              }`}
          >
            Tạm hết hàng
          </span>
          <span className={compact ? 'text-[5px]' : 'text-[8px] sm:text-[10px]'} aria-hidden="true">
            ★
          </span>
        </div>

        <span className="absolute left-[12%] top-[3px] h-[3px] w-7 -rotate-6 bg-white/75" aria-hidden="true" />
        <span className="absolute right-[9%] top-1/2 h-[2px] w-5 rotate-3 bg-white/65" aria-hidden="true" />
        <span className="absolute bottom-[4px] left-[38%] h-[3px] w-9 rotate-2 bg-white/70" aria-hidden="true" />
        <span className="absolute left-[6px] top-[42%] h-2 w-[3px] bg-white/60" aria-hidden="true" />
      </div>
    </div>
  );
}

const isProductOutOfStock = (product) =>
  product?.stock !== null && product?.stock !== undefined && Number(product.stock) <= 0;

const CATEGORIES = [
  'Tất cả',
  'Nến Hũ Đơn',
  'Tinh Dầu Khuếch Tán',
  'Bộ Quà Tặng Giftset',
  'Phụ Kiện Chăm Sóc Nến',
];

const WHOLESALE_SHORTCUTS = [
  {
    to: '/custom-candles',
    eyebrow: 'Đặt theo yêu cầu',
    title: 'Nến Custom Doanh Nghiệp',
    meta: 'Tùy chọn cốc, nắp, mùi & tem riêng',
    image: '/custom-catalogue/official/cup-amber.webp',
  },
  {
    to: '/sunflower-wax',
    eyebrow: 'Lẻ & Sỉ · Từ 15K',
    title: 'Sáp thơm Sunflower',
    meta: 'Thẻ sáp treo phòng · Lẻ 34K · Sỉ từ 10c',
    image: '/quotes/sunflower/sunflower-1.png',
  },
  {
    to: '/flower-candles',
    eyebrow: 'Lẻ & Sỉ · Từ 12K',
    title: 'Nến thơm tạo hình hoa',
    meta: '5 mẫu hoa · Không que & kèm que',
    image: '/quotes/flower-candles/flower-1.png',
  },
];

export default function ShopPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toggleWishlist, isInWishlist } = useWishlist();

  const [products, setProducts] = useState([]);
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [viewMode, setViewMode] = useState('grid');
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [copiedCouponId, setCopiedCouponId] = useState(null);

  const [selectedCategory, setSelectedCategory] = useState('Tất cả');
  const [selectedVolume, setSelectedVolume] = useState('');
  const [selectedWaxes, setSelectedWaxes] = useState([]);
  const [selectedWicks, setSelectedWicks] = useState([]);
  const [priceRange, setPriceRange] = useState([0, 1500000]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('popular');

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const [productRes, couponRes] = await Promise.all([
          shopService.getProducts(),
          shopService.getActiveCoupons(user?._id).catch(() => ({ data: [] })),
        ]);

        if (!active) return;

        if (productRes && Array.isArray(productRes.data)) {
          setProducts(productRes.data);
        } else if (Array.isArray(productRes)) {
          setProducts(productRes);
        }

        if (couponRes && Array.isArray(couponRes.data)) {
          setActiveCoupons(couponRes.data);
        } else if (Array.isArray(couponRes)) {
          setActiveCoupons(couponRes);
        }
      } catch (error) {
        console.error('Lỗi khi tải dữ liệu cửa hàng:', error);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [user?._id]);

  useEffect(() => {
    document.body.style.overflow = isMobileFilterOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isMobileFilterOpen]);

  const VOLUME_OPTIONS = useMemo(
    () => [...new Set(products.map((p) => p.volume).filter(Boolean))],
    [products]
  );
  const WAX_OPTIONS = useMemo(
    () => [...new Set(products.flatMap((p) => p.wax_type || []))],
    [products]
  );
  const WICK_OPTIONS = useMemo(
    () => [...new Set(products.flatMap((p) => p.wick_type || []))],
    [products]
  );

  const toggleFilter = (setState, value) => {
    setState((prev) =>
      prev.includes(value) ? prev.filter((item) => item !== value) : [...prev, value]
    );
  };

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'Tất cả') count += 1;
    if (selectedVolume) count += 1;
    count += selectedWaxes.length;
    count += selectedWicks.length;
    if (priceRange[0] > 0 || priceRange[1] < 1500000) count += 1;
    return count;
  }, [selectedCategory, selectedVolume, selectedWaxes, selectedWicks, priceRange]);

  const resetAllFilters = () => {
    setSelectedCategory('Tất cả');
    setSelectedVolume('');
    setSelectedWaxes([]);
    setSelectedWicks([]);
    setPriceRange([0, 1500000]);
    setSearchQuery('');
  };

  const filteredProducts = useMemo(() => {
    const list = products.filter((p) => {
      const productCat = p.category || 'Nến Hũ Đơn';
      if (selectedCategory !== 'Tất cả' && productCat.toLowerCase() !== selectedCategory.toLowerCase()) {
        return false;
      }
      if (selectedVolume && p.volume !== selectedVolume) return false;
      if (selectedWaxes.length > 0 && !(p.wax_type || []).some((w) => selectedWaxes.includes(w))) {
        return false;
      }
      if (selectedWicks.length > 0 && !(p.wick_type || []).some((w) => selectedWicks.includes(w))) {
        return false;
      }
      if (p.base_price < priceRange[0] || p.base_price > priceRange[1]) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = p.name?.toLowerCase().includes(q);
        const matchDesc = p.description?.toLowerCase().includes(q);
        if (!matchName && !matchDesc) return false;
      }
      return true;
    });

    if (sortBy === 'price-asc') {
      list.sort((a, b) => (a.base_price || 0) - (b.base_price || 0));
    } else if (sortBy === 'price-desc') {
      list.sort((a, b) => (b.base_price || 0) - (a.base_price || 0));
    } else if (sortBy === 'rating') {
      list.sort((a, b) => (Number(b.avgRating) || 5) - (Number(a.avgRating) || 5));
    } else if (sortBy === 'newest') {
      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    }

    return list.sort((a, b) => Number(isProductOutOfStock(a)) - Number(isProductOutOfStock(b)));
  }, [products, selectedCategory, selectedVolume, selectedWaxes, selectedWicks, priceRange, searchQuery, sortBy]);

  const handleBuyNow = (e, product) => {
    e.preventDefault();
    e.stopPropagation();
    navigate(`/product/${product._id}`);
  };

  const handleCopyCoupon = (code, id) => {
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(code);
    }
    setCopiedCouponId(id);
    setTimeout(() => {
      setCopiedCouponId((prev) => (prev === id ? null : prev));
    }, 2000);
  };

  const featuredCoupon = activeCoupons[0] || null;

  return (
    <main className="min-h-screen bg-brand-cream text-brand-charcoal">
      {/* 1. HEADER BIÊN TẬP GỌN SẠCH */}
      <header className="border-b border-brand-sand/80">
        <div className="mx-auto max-w-7xl px-4 pb-6 pt-6 sm:px-8 sm:pb-8 sm:pt-10">
          <nav className="mb-3 flex items-center gap-2 text-[11px] uppercase tracking-[0.16em] text-stone-500">
            <Link to="/" className="transition-colors hover:text-brand-burgundy">
              Trang chủ
            </Link>
            <span>/</span>
            <span className="text-brand-charcoal">Cửa hàng</span>
          </nav>

          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <h1 className="font-serif-display text-3xl font-normal leading-tight text-brand-charcoal sm:text-5xl">
                Thư viện mùi hương Candlet
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-stone-600 sm:text-sm">
                Nến thơm thủ công từ 100% sáp đậu nành, sáp ong tự nhiên và tinh dầu tuyển chọn.
              </p>
            </div>

            <div className="hidden text-right md:block">
              <p className="text-[11px] uppercase tracking-[0.16em] text-stone-500">
                Hiện có trong cửa hàng
              </p>
              <p className="mt-0.5 font-serif-display text-2xl font-medium text-brand-burgundy">
                {filteredProducts.length} sản phẩm
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* 2. THANH DANH MỤC TỐI GIẢN */}
      <section className="border-b border-brand-sand/80">
        <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-8 sm:py-4">
          <div className="no-scrollbar -mx-1 flex items-center gap-2 overflow-x-auto px-1">
            {CATEGORIES.map((catName) => {
              const count =
                catName === 'Tất cả'
                  ? products.length
                  : products.filter(
                    (p) => (p.category || 'Nến Hũ Đơn').toLowerCase() === catName.toLowerCase()
                  ).length;
              const isSelected = selectedCategory === catName;

              return (
                <button
                  key={catName}
                  type="button"
                  onClick={() => setSelectedCategory(catName)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${isSelected
                    ? 'bg-brand-charcoal text-white'
                    : 'border border-brand-sand bg-white/75 text-stone-600 hover:border-stone-400 hover:text-brand-charcoal'
                    }`}
                >
                  <span>{catName}</span>
                  <span
                    className={`ml-1.5 font-mono text-[11px] ${isSelected ? 'text-white/75' : 'text-stone-400'
                      }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. LỐI TẮT QUÀ TẶNG & ĐẶT SỈ */}
      <section className="border-b border-brand-sand/80 bg-brand-warmIvory/45">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-8 sm:py-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-brand-terracotta">
              Quà tặng &amp; Đặt sỉ
            </span>
            <span className="hidden text-[11.5px] text-stone-500 sm:inline">
              Báo giá sự kiện, doanh nghiệp &amp; cá nhân hóa
            </span>
          </div>

          <div className="no-scrollbar flex gap-3 overflow-x-auto pb-0.5 md:grid md:grid-cols-3 md:gap-4 md:overflow-visible md:pb-0">
            {WHOLESALE_SHORTCUTS.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex min-w-[265px] shrink-0 items-center gap-3.5 rounded-2xl border border-brand-sand bg-white p-2.5 transition-colors hover:border-brand-terracotta/60 md:min-w-0 md:p-3"
              >
                <img
                  src={item.image}
                  alt={item.title}
                  loading="lazy"
                  className="size-14 shrink-0 rounded-xl object-cover sm:size-16"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-terracotta">
                    {item.eyebrow}
                  </p>
                  <h2 className="mt-0.5 truncate font-serif-display text-[17px] font-semibold text-brand-charcoal transition-colors group-hover:text-brand-burgundy">
                    {item.title}
                  </h2>
                  <p className="mt-0.5 truncate text-[11px] text-stone-500">{item.meta}</p>
                </div>
                <i className="ph-bold ph-arrow-up-right shrink-0 text-sm text-stone-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-burgundy" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Dải mã giảm giá gọn cho Mobile */}
      {featuredCoupon && (
        <section className="border-b border-brand-sand/80 px-4 py-3 lg:hidden">
          <div className="flex items-center justify-between gap-3 rounded-xl border border-brand-sand bg-white px-3.5 py-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-brand-charcoal">
                {featuredCoupon.name || 'Ưu đãi hiện có'}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-stone-500">
                Mã: <strong className="text-brand-burgundy">{featuredCoupon.code}</strong>
                {featuredCoupon.type === 'percent'
                  ? ` · Giảm ${featuredCoupon.value}%`
                  : featuredCoupon.type === 'fixed'
                    ? ` · Giảm ${new Intl.NumberFormat('vi-VN').format(featuredCoupon.value)}đ`
                    : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopyCoupon(featuredCoupon.code, featuredCoupon._id || 'promo')}
              className="shrink-0 rounded-full bg-brand-charcoal px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-white cursor-pointer"
            >
              {copiedCouponId === (featuredCoupon._id || 'promo') ? 'Đã chép' : 'Lấy mã'}
            </button>
          </div>
        </section>
      )}

      {/* 4. TOOLBAR TÌM KIẾM & SẮP XẾP */}
      <section className="border-b border-brand-sand/80">
        <div className="mx-auto max-w-7xl px-4 py-3.5 sm:px-8 sm:py-4">
          <div className="flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="relative flex-1">
              <i className="ph ph-magnifying-glass absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-stone-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm theo tên sản phẩm hoặc mùi hương..."
                className="w-full rounded-full border border-brand-sand bg-white py-2.5 pl-9 pr-9 text-xs text-brand-charcoal outline-none placeholder:text-stone-400 focus:border-brand-burgundy"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-0.5 text-stone-400 hover:text-stone-700 cursor-pointer"
                  title="Xóa tìm kiếm"
                >
                  <i className="ph-bold ph-x text-xs" />
                </button>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(true)}
                className={`relative flex h-9 items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors cursor-pointer lg:hidden ${activeFiltersCount > 0
                  ? 'border-brand-burgundy bg-brand-burgundy text-white'
                  : 'border-brand-sand bg-white text-stone-700 hover:border-stone-400'
                  }`}
              >
                <i className="ph-bold ph-sliders-horizontal text-xs" />
                <span>Lọc</span>
                {activeFiltersCount > 0 && (
                  <span className="font-mono text-[10px]">({activeFiltersCount})</span>
                )}
              </button>

              <div className="flex h-9 items-center gap-1.5 rounded-full border border-brand-sand bg-white px-3.5">
                <span className="hidden text-[11px] text-stone-400 sm:inline">Sắp xếp:</span>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value)}
                  className="max-w-[116px] cursor-pointer border-none bg-transparent text-[11.5px] font-semibold text-brand-charcoal outline-none sm:max-w-none sm:text-xs"
                >
                  <option value="popular">Bán chạy nhất</option>
                  <option value="price-asc">Giá: Thấp → Cao</option>
                  <option value="price-desc">Giá: Cao → Thấp</option>
                  <option value="rating">Đánh giá cao</option>
                  <option value="newest">Mới nhất</option>
                </select>
              </div>

              <div className="hidden items-center rounded-full border border-brand-sand bg-white p-0.5 sm:flex">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`rounded-full p-1.5 transition-colors cursor-pointer ${viewMode === 'grid'
                    ? 'bg-brand-charcoal text-white'
                    : 'text-stone-400 hover:text-stone-700'
                    }`}
                  title="Xem dạng lưới"
                >
                  <i className="ph-fill ph-squares-four block text-sm" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  className={`rounded-full p-1.5 transition-colors cursor-pointer ${viewMode === 'list'
                    ? 'bg-brand-charcoal text-white'
                    : 'text-stone-400 hover:text-stone-700'
                    }`}
                  title="Xem dạng danh sách"
                >
                  <i className="ph-bold ph-list block text-sm" />
                </button>
              </div>
            </div>
          </div>

          {/* Chip bộ lọc đang kích hoạt */}
          {activeFiltersCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-3">
              <span className="text-[11px] text-stone-500">Đang lọc:</span>

              {selectedCategory !== 'Tất cả' && (
                <span className="inline-flex items-center gap-1 rounded-full border border-brand-sand bg-white px-2.5 py-0.5 text-[11px] text-stone-700">
                  {selectedCategory}
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('Tất cả')}
                    className="hover:text-brand-burgundy cursor-pointer"
                  >
                    <i className="ph-bold ph-x text-[10px]" />
                  </button>
                </span>
              )}

              {selectedVolume && (
                <span className="inline-flex items-center gap-1 rounded-full border border-brand-sand bg-white px-2.5 py-0.5 text-[11px] text-stone-700">
                  {selectedVolume}
                  <button
                    type="button"
                    onClick={() => setSelectedVolume('')}
                    className="hover:text-brand-burgundy cursor-pointer"
                  >
                    <i className="ph-bold ph-x text-[10px]" />
                  </button>
                </span>
              )}

              {selectedWaxes.map((wax) => (
                <span
                  key={wax}
                  className="inline-flex items-center gap-1 rounded-full border border-brand-sand bg-white px-2.5 py-0.5 text-[11px] text-stone-700"
                >
                  {wax}
                  <button
                    type="button"
                    onClick={() => toggleFilter(setSelectedWaxes, wax)}
                    className="hover:text-brand-burgundy cursor-pointer"
                  >
                    <i className="ph-bold ph-x text-[10px]" />
                  </button>
                </span>
              ))}

              {selectedWicks.map((wick) => (
                <span
                  key={wick}
                  className="inline-flex items-center gap-1 rounded-full border border-brand-sand bg-white px-2.5 py-0.5 text-[11px] text-stone-700"
                >
                  {wick}
                  <button
                    type="button"
                    onClick={() => toggleFilter(setSelectedWicks, wick)}
                    className="hover:text-brand-burgundy cursor-pointer"
                  >
                    <i className="ph-bold ph-x text-[10px]" />
                  </button>
                </span>
              ))}

              {(priceRange[0] > 0 || priceRange[1] < 1500000) && (
                <span className="inline-flex items-center gap-1 rounded-full border border-brand-sand bg-white px-2.5 py-0.5 text-[11px] text-stone-700">
                  {priceRange[0].toLocaleString('vi-VN')}đ – {priceRange[1].toLocaleString('vi-VN')}đ
                  <button
                    type="button"
                    onClick={() => setPriceRange([0, 1500000])}
                    className="hover:text-brand-burgundy cursor-pointer"
                  >
                    <i className="ph-bold ph-x text-[10px]" />
                  </button>
                </span>
              )}

              <button
                type="button"
                onClick={resetAllFilters}
                className="ml-1 text-[11px] font-semibold text-brand-burgundy hover:underline cursor-pointer"
              >
                Xóa tất cả
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 5. BỐ CỤC CHÍNH: SIDEBAR LỌC LIỀN MẠCH + LƯỚI SẢN PHẨM */}
      <section className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 py-6 sm:px-8 sm:py-10 lg:grid-cols-12 lg:gap-10">
        {/* Sidebar Desktop — Liền mạch ngăn bằng đường kẻ hairline, không chồng hộp */}
        <aside className="hidden lg:col-span-3 lg:block">
          <div className="sticky top-24 divide-y divide-brand-sand border-y border-brand-sand">
            {/* Dung tích */}
            {VOLUME_OPTIONS.length > 0 && (
              <div className="py-5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-charcoal">
                  Dung tích &amp; Trọng lượng
                </h3>
                <div className="mt-3.5 space-y-2.5">
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="radio"
                      name="volume-desktop"
                      checked={selectedVolume === ''}
                      onChange={() => setSelectedVolume('')}
                      className="size-3.5 accent-brand-burgundy"
                    />
                    <span className={`text-xs ${selectedVolume === '' ? 'font-semibold text-brand-charcoal' : 'text-stone-600'}`}>
                      Tất cả dung tích
                    </span>
                  </label>
                  {VOLUME_OPTIONS.map((vol) => (
                    <label key={vol} className="flex cursor-pointer items-center gap-2.5">
                      <input
                        type="radio"
                        name="volume-desktop"
                        checked={selectedVolume === vol}
                        onChange={() => setSelectedVolume(vol)}
                        className="size-3.5 accent-brand-burgundy"
                      />
                      <span className={`text-xs ${selectedVolume === vol ? 'font-semibold text-brand-charcoal' : 'text-stone-600'}`}>
                        {vol}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            {/* Khoảng giá */}
            <div className="py-5">
              <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-charcoal">
                Khoảng giá
              </h3>
              <div className="mt-4 px-1">
                <div className="relative h-1 w-full rounded-full bg-brand-sand">
                  <div
                    className="absolute h-full rounded-full bg-brand-burgundy"
                    style={{
                      left: `${(priceRange[0] / 1500000) * 100}%`,
                      right: `${100 - (priceRange[1] / 1500000) * 100}%`,
                    }}
                  />
                  <input
                    type="range"
                    min="0"
                    max="1500000"
                    step="10000"
                    value={priceRange[0]}
                    onChange={(e) =>
                      setPriceRange([Math.min(Number(e.target.value), priceRange[1]), priceRange[1]])
                    }
                    className="pointer-events-none absolute z-10 h-full w-full cursor-pointer opacity-0 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none"
                  />
                  <input
                    type="range"
                    min="0"
                    max="1500000"
                    step="10000"
                    value={priceRange[1]}
                    onChange={(e) =>
                      setPriceRange([priceRange[0], Math.max(Number(e.target.value), priceRange[0])])
                    }
                    className="pointer-events-none absolute z-20 h-full w-full cursor-pointer opacity-0 [&::-webkit-slider-thumb]:pointer-events-auto [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none"
                  />
                  <div
                    className="pointer-events-none absolute top-1/2 z-0 size-3.5 -translate-y-1/2 rounded-full border-2 border-brand-burgundy bg-white"
                    style={{ left: `calc(${(priceRange[0] / 1500000) * 100}% - 7px)` }}
                  />
                  <div
                    className="pointer-events-none absolute top-1/2 z-0 size-3.5 -translate-y-1/2 rounded-full border-2 border-brand-burgundy bg-white"
                    style={{ left: `calc(${(priceRange[1] / 1500000) * 100}% - 7px)` }}
                  />
                </div>
                <div className="mt-3 flex justify-between font-mono text-[11px] text-stone-600">
                  <span>{priceRange[0].toLocaleString('vi-VN')}đ</span>
                  <span>{priceRange[1].toLocaleString('vi-VN')}đ</span>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPriceRange([0, 350000])}
                  className={`rounded-full border py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${priceRange[0] === 0 && priceRange[1] === 350000
                    ? 'border-brand-burgundy bg-brand-burgundy text-white'
                    : 'border-brand-sand bg-white text-stone-600 hover:border-stone-400'
                    }`}
                >
                  Dưới 350k
                </button>
                <button
                  type="button"
                  onClick={() => setPriceRange([350000, 600000])}
                  className={`rounded-full border py-1.5 text-[11px] font-medium transition-colors cursor-pointer ${priceRange[0] === 350000 && priceRange[1] === 600000
                    ? 'border-brand-burgundy bg-brand-burgundy text-white'
                    : 'border-brand-sand bg-white text-stone-600 hover:border-stone-400'
                    }`}
                >
                  350k – 600k
                </button>
              </div>
            </div>

            {/* Loại sáp & bấc */}
            {(WAX_OPTIONS.length > 0 || WICK_OPTIONS.length > 0) && (
              <div className="py-5">
                <h3 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-charcoal">
                  Chất liệu
                </h3>

                {WAX_OPTIONS.length > 0 && (
                  <div className="mt-3.5 space-y-2">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-stone-400">Loại sáp</p>
                    {WAX_OPTIONS.map((wax) => (
                      <label key={wax} className="flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedWaxes.includes(wax)}
                          onChange={() => toggleFilter(setSelectedWaxes, wax)}
                          className="size-3.5 rounded accent-brand-burgundy"
                        />
                        <span className={`text-xs ${selectedWaxes.includes(wax) ? 'font-semibold text-brand-charcoal' : 'text-stone-600'}`}>
                          {wax}
                        </span>
                      </label>
                    ))}
                  </div>
                )}

                {WICK_OPTIONS.length > 0 && (
                  <div className="mt-4 space-y-2 border-t border-brand-sand/70 pt-3.5">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-stone-400">Loại bấc</p>
                    {WICK_OPTIONS.map((wick) => (
                      <label key={wick} className="flex cursor-pointer items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={selectedWicks.includes(wick)}
                          onChange={() => toggleFilter(setSelectedWicks, wick)}
                          className="size-3.5 rounded accent-brand-burgundy"
                        />
                        <span className={`text-xs ${selectedWicks.includes(wick) ? 'font-semibold text-brand-charcoal' : 'text-stone-600'}`}>
                          {wick}
                        </span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Mã ưu đãi gọn gàng (không animate-pulse) */}
            {featuredCoupon && (
              <div className="py-5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-terracotta">
                  Mã ưu đãi hiện có
                </p>
                <p className="mt-1.5 text-xs font-semibold text-brand-charcoal">
                  {featuredCoupon.name}
                </p>
                <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                  {featuredCoupon.special_condition || 'Áp dụng khi đặt hàng trực tuyến'}
                </p>
                <div className="mt-3 flex items-center justify-between gap-2 rounded-full border border-brand-sand bg-white py-1 pl-3.5 pr-1">
                  <span className="font-mono text-xs font-bold text-brand-burgundy">
                    {featuredCoupon.code}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyCoupon(featuredCoupon.code, featuredCoupon._id || 'side')}
                    className="rounded-full bg-brand-charcoal px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-burgundy cursor-pointer"
                  >
                    {copiedCouponId === (featuredCoupon._id || 'side') ? 'Đã chép' : 'Sao chép'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </aside>

        {/* Khu vực danh sách sản phẩm */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div
                  key={n}
                  className="animate-pulse overflow-hidden rounded-2xl border border-brand-sand/80 bg-white"
                >
                  <div className="aspect-square w-full bg-brand-sand/60" />
                  <div className="p-3 sm:p-4">
                    <div className="h-3 w-1/3 rounded bg-brand-sand/60" />
                    <div className="mt-2 h-5 w-3/4 rounded bg-brand-sand/60" />
                    <div className="mt-3 h-4 w-1/2 rounded bg-brand-sand/50" />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="mx-auto my-8 max-w-md rounded-2xl border border-brand-sand bg-white/70 p-10 text-center">
              <h3 className="font-serif-display text-2xl text-brand-charcoal">
                Không tìm thấy sản phẩm phù hợp
              </h3>
              <p className="mt-2 text-xs leading-relaxed text-stone-500">
                Hãy thử đổi từ khóa hoặc đặt lại bộ lọc để xem toàn bộ mùi hương hiện có.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-5 rounded-full bg-brand-charcoal px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-burgundy cursor-pointer"
              >
                Đặt lại bộ lọc
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* CHẾ ĐỘ LƯỚI — Layout thẻ trắng tràn ảnh tỉ lệ 1:1 */
            <div className="grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-3">
              {filteredProducts.map((product) => {
                const isOutOfStock = isProductOutOfStock(product);
                const hasDiscount = Number(product.original_price) > Number(product.base_price);

                return (
                  <article
                    key={product._id}
                    className={`group flex flex-col overflow-hidden rounded-2xl border border-brand-sand/85 bg-white shadow-[0_2px_14px_rgba(44,24,16,0.04)] transition-all duration-300 ${
                      isOutOfStock
                        ? 'opacity-70'
                        : 'hover:-translate-y-0.5 hover:border-[#D4C2AB] hover:shadow-[0_14px_30px_-12px_rgba(44,24,16,0.12)]'
                    }`}
                  >
                    <div className="relative aspect-square overflow-hidden bg-brand-warmIvory">
                      {isOutOfStock && (
                        <>
                          <div className="pointer-events-none absolute inset-0 z-30 bg-white/45 backdrop-grayscale-[35%]" />
                          <OutOfStockStamp />
                        </>
                      )}

                      <Link to={`/product/${product._id}`} className="block size-full">
                        {product.image ? (
                          <img
                            src={getImageUrl(product.image)}
                            alt={product.name}
                            loading="lazy"
                            className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-xs text-stone-400">
                            Chưa có ảnh
                          </div>
                        )}
                      </Link>

                      {product.tag && (
                        <span
                          className="absolute left-2.5 top-2.5 z-20 rounded-full px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white"
                          style={{ backgroundColor: resolveTagColor(product.tag, product.tag_color) }}
                        >
                          {product.tag}
                        </span>
                      )}

                      <button
                        type="button"
                        aria-label="Yêu thích"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleWishlist(product, navigate);
                        }}
                        title={isInWishlist(product._id) ? 'Bỏ yêu thích' : 'Lưu vào yêu thích'}
                        className="absolute right-2.5 top-2.5 z-20 flex size-8 items-center justify-center rounded-full bg-white/90 text-stone-700 backdrop-blur-xs transition-colors hover:bg-white hover:text-rose-600 cursor-pointer"
                      >
                        <i
                          className={`${isInWishlist(product._id)
                            ? 'ph-fill ph-heart text-rose-600'
                            : 'ph ph-heart'
                            } text-[15px]`}
                        />
                      </button>
                    </div>

                    <div className="flex flex-1 flex-col p-3 sm:p-4">
                      <p className="truncate text-[10px] uppercase tracking-[0.12em] text-stone-500 sm:text-[10.5px]">
                        {product.category || 'Nến Hũ Đơn'}
                        {product.volume ? ` · ${product.volume}` : ''}
                      </p>

                      <Link
                        to={`/product/${product._id}`}
                        className="mt-1 block transition-colors group-hover:text-brand-burgundy"
                      >
                        <h3
                          className="line-clamp-1 font-serif-display text-lg font-semibold leading-snug text-brand-charcoal transition-colors group-hover:text-brand-burgundy sm:text-[20px]"
                          title={product.name}
                        >
                          {product.name}
                        </h3>
                      </Link>

                      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-[14.5px] font-bold text-brand-burgundy sm:text-[15.5px]">
                            {product.base_price?.toLocaleString('vi-VN')}đ
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-stone-400 line-through">
                              {Number(product.original_price).toLocaleString('vi-VN')}đ
                            </span>
                          )}
                        </div>

                        <Link
                          to={`/product/${product._id}`}
                          aria-label={`Chọn mua ${product.name}`}
                          className="flex size-8 shrink-0 items-center justify-center rounded-full border border-brand-sand bg-brand-cream/60 text-stone-700 transition-colors group-hover:border-brand-charcoal group-hover:bg-brand-charcoal group-hover:text-white"
                        >
                          <i className="ph ph-shopping-cart text-[15px]" />
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            /* CHẾ ĐỘ DANH SÁCH — Ngăn hairline tinh gọn */
            <div className="divide-y divide-brand-sand border-y border-brand-sand">
              {filteredProducts.map((product) => {
                const isOutOfStock = isProductOutOfStock(product);
                const hasDiscount = Number(product.original_price) > Number(product.base_price);

                return (
                  <article
                    key={product._id}
                    className={`group flex items-stretch gap-4 py-5 sm:gap-6 ${isOutOfStock ? 'opacity-70' : ''
                      }`}
                  >
                    <div className="relative aspect-square w-24 shrink-0 overflow-hidden rounded-xl bg-brand-warmIvory sm:w-36">
                      {isOutOfStock && (
                        <>
                          <div className="pointer-events-none absolute inset-0 z-30 bg-white/45 backdrop-grayscale-[35%]" />
                          <OutOfStockStamp compact />
                        </>
                      )}
                      {product.tag && (
                        <span
                          className="absolute left-2 top-2 z-20 rounded-full px-2 py-0.5 text-[8.5px] font-bold uppercase tracking-wider text-white"
                          style={{ backgroundColor: resolveTagColor(product.tag, product.tag_color) }}
                        >
                          {product.tag}
                        </span>
                      )}
                      <Link to={`/product/${product._id}`} className="block size-full">
                        {product.image ? (
                          <img
                            src={getImageUrl(product.image)}
                            alt={product.name}
                            loading="lazy"
                            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex size-full items-center justify-center text-xs text-stone-400">
                            Chưa có ảnh
                          </div>
                        )}
                      </Link>
                    </div>

                    <div className="flex min-w-0 flex-1 flex-col justify-between py-0.5">
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <p className="text-[10.5px] uppercase tracking-[0.14em] text-stone-500">
                            {product.category || 'Nến Hũ Đơn'}
                            {product.volume ? ` · ${product.volume}` : ''}
                            {product.wax_type?.[0] ? ` · ${product.wax_type[0]}` : ''}
                          </p>
                          <button
                            type="button"
                            aria-label="Yêu thích"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              toggleWishlist(product, navigate);
                            }}
                            className="shrink-0 text-stone-400 transition-colors hover:text-rose-600 cursor-pointer"
                          >
                            <i
                              className={`${isInWishlist(product._id)
                                ? 'ph-fill ph-heart text-rose-600'
                                : 'ph ph-heart'
                                } text-base`}
                            />
                          </button>
                        </div>

                        <Link to={`/product/${product._id}`} className="mt-1 block">
                          <h3 className="font-serif-display text-xl font-semibold text-brand-charcoal transition-colors group-hover:text-brand-burgundy sm:text-2xl">
                            {product.name}
                          </h3>
                        </Link>

                        {product.description && (
                          <p className="mt-1.5 hidden line-clamp-2 max-w-xl text-xs leading-relaxed text-stone-600 sm:block">
                            {product.description}
                          </p>
                        )}
                      </div>

                      <div className="mt-4 flex items-center justify-between gap-3">
                        <div className="flex items-baseline gap-2">
                          <span className="text-base font-bold text-brand-burgundy sm:text-lg">
                            {product.base_price?.toLocaleString('vi-VN')}đ
                          </span>
                          {hasDiscount && (
                            <span className="text-xs text-stone-400 line-through">
                              {Number(product.original_price).toLocaleString('vi-VN')}đ
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={(e) => handleBuyNow(e, product)}
                          disabled={isOutOfStock}
                          className="rounded-full bg-brand-charcoal px-4 py-2 text-[11px] font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-burgundy disabled:cursor-not-allowed cursor-pointer"
                        >
                          Xem chi tiết
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* MOBILE FILTER DRAWER */}
      {isMobileFilterOpen && (
        <div className="fixed inset-0 z-50 flex flex-col justify-end lg:hidden">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-xs"
            onClick={() => setIsMobileFilterOpen(false)}
          />

          <div className="relative z-10 flex max-h-[85vh] w-full flex-col rounded-t-3xl bg-brand-cream shadow-2xl">
            <div className="mx-auto my-3 h-1 w-10 shrink-0 rounded-full bg-brand-sand" />

            <div className="flex shrink-0 items-center justify-between border-b border-brand-sand px-5 pb-3.5">
              <h3 className="font-serif-display text-xl font-semibold text-brand-charcoal">
                Bộ lọc sản phẩm
              </h3>
              <div className="flex items-center gap-3">
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-xs font-semibold text-brand-burgundy cursor-pointer"
                  >
                    Đặt lại
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMobileFilterOpen(false)}
                  className="flex size-8 items-center justify-center rounded-full border border-brand-sand bg-white text-stone-600 cursor-pointer"
                  aria-label="Đóng bộ lọc"
                >
                  <i className="ph-bold ph-x text-sm" />
                </button>
              </div>
            </div>

            <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto p-5">
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-600">
                    Khoảng giá
                  </h4>
                  <span className="font-mono text-xs font-semibold text-brand-burgundy">
                    {priceRange[0].toLocaleString('vi-VN')}đ – {priceRange[1].toLocaleString('vi-VN')}đ
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    ['Dưới 350k', [0, 350000]],
                    ['350k – 600k', [350000, 600000]],
                    ['Trên 600k', [600000, 1500000]],
                  ].map(([label, range]) => {
                    const active = priceRange[0] === range[0] && priceRange[1] === range[1];
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setPriceRange(range)}
                        className={`rounded-full border px-2 py-2 text-[11px] font-semibold transition-colors cursor-pointer ${active
                          ? 'border-brand-charcoal bg-brand-charcoal text-white'
                          : 'border-brand-sand bg-white text-stone-600'
                          }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {VOLUME_OPTIONS.length > 0 && (
                <div>
                  <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-600">
                    Dung tích
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedVolume('')}
                      className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${selectedVolume === ''
                        ? 'border-brand-charcoal bg-brand-charcoal text-white'
                        : 'border-brand-sand bg-white text-stone-600'
                        }`}
                    >
                      Tất cả
                    </button>
                    {VOLUME_OPTIONS.map((vol) => (
                      <button
                        key={vol}
                        type="button"
                        onClick={() => setSelectedVolume(selectedVolume === vol ? '' : vol)}
                        className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${selectedVolume === vol
                          ? 'border-brand-charcoal bg-brand-charcoal text-white'
                          : 'border-brand-sand bg-white text-stone-600'
                          }`}
                      >
                        {vol}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {WAX_OPTIONS.length > 0 && (
                <div>
                  <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-600">
                    Loại sáp
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {WAX_OPTIONS.map((wax) => {
                      const isChecked = selectedWaxes.includes(wax);
                      return (
                        <button
                          key={wax}
                          type="button"
                          onClick={() => toggleFilter(setSelectedWaxes, wax)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${isChecked
                            ? 'border-brand-burgundy bg-brand-burgundy text-white'
                            : 'border-brand-sand bg-white text-stone-600'
                            }`}
                        >
                          {wax}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {WICK_OPTIONS.length > 0 && (
                <div>
                  <h4 className="mb-2.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-stone-600">
                    Loại bấc
                  </h4>
                  <div className="flex flex-wrap gap-2">
                    {WICK_OPTIONS.map((wick) => {
                      const isChecked = selectedWicks.includes(wick);
                      return (
                        <button
                          key={wick}
                          type="button"
                          onClick={() => toggleFilter(setSelectedWicks, wick)}
                          className={`rounded-full border px-3.5 py-1.5 text-xs font-medium cursor-pointer ${isChecked
                            ? 'border-brand-burgundy bg-brand-burgundy text-white'
                            : 'border-brand-sand bg-white text-stone-600'
                            }`}
                        >
                          {wick}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 border-t border-brand-sand bg-brand-cream p-4 pb-6">
              <button
                type="button"
                onClick={() => setIsMobileFilterOpen(false)}
                className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-charcoal py-3.5 text-xs font-semibold uppercase tracking-widest text-white cursor-pointer"
              >
                <span>Xem {filteredProducts.length} sản phẩm</span>
                <i className="ph-bold ph-arrow-right text-xs" />
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
