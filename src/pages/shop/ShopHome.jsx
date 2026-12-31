import { Link, useNavigate } from 'react-router-dom';
import { useState, useEffect, useMemo, useRef } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useWishlist } from '../../hooks/useWishlist';
import { shopService } from '../../services/shopService';
import CandleAtmosphereCanvas from '../../components/CandleAtmosphereCanvas';
import { resolveTagColor } from '../../utils/productTagUtils';
import { getImageUrl } from '../../utils/imageUtils';
import { shippingDiscountLabel, shippingDiscountConditions } from '../../utils/couponUtils';
import systemConfigService from '../../services/systemConfigService';
import { CUSTOM_PAGE_CONFIG_KEY, defaultCustomPageConfig, mergeCustomPageConfig } from './customPageConfig';

const RITUAL_STEPS = [
  {
    no: '01',
    title: 'Nguyên liệu thực vật thuần khiết',
    desc: '100% sáp đậu nành và sáp ong tự nhiên kết hợp bấc cotton không lõi chì, cháy đều êm ái và hạn chế tối đa muội than.',
  },
  {
    no: '02',
    title: 'Ba tầng hương chuyển nhịp tự nhiên',
    desc: 'Tinh dầu tuyển chọn hòa quyện theo từng độ cháy — mở đầu nhẹ nhàng, êm dịu ở tầng giữa và lưu lại dư âm ấm áp trong phòng.',
  },
  {
    no: '03',
    title: 'Gọn đẹp cho không gian & quà tặng',
    desc: 'Hũ thủy tinh chịu nhiệt kèm nắp gỗ tối giản, dễ bày trí tại phòng ngủ, bàn làm việc hoặc chuẩn bị làm quà tặng dịp đặc biệt.',
  },
];

const WHOLESALE_LINES = [
  {
    title: 'Nến Custom Doanh Nghiệp',
    desc: 'Tùy chọn cốc thủy tinh, nắp gỗ, mùi hương & tem nhận diện riêng.',
    price: 'Từ 85.000đ · Nhận từ 10 hũ',
    to: '/custom-candles',
    image: '/custom-catalogue/official/cup-amber.webp',
  },
  {
    title: 'Sáp Thơm Treo Phòng Sunflower',
    desc: 'Hoa hướng dương nổi trên thẻ giấy 10 × 15 cm, hương hoa ấm nhẹ.',
    price: 'Lẻ 34.000đ · Sỉ từ 15.000đ',
    to: '/sunflower-wax',
    image: '/quotes/sunflower/sunflower-1.png',
  },
  {
    title: 'Nến Thơm Tạo Hình Hoa',
    desc: 'Năm mẫu hoa thủ công (Mẫu đơn, Tulip, Cúc, Hồng), không que & kèm que.',
    price: 'Lẻ & Sỉ từ 12.000đ',
    to: '/flower-candles',
    image: '/quotes/flower-candles/flower-1.png',
  },
];

const CATEGORY_TABS = [
  { id: 'all', label: 'Tất cả' },
  { id: 'bestseller', label: 'Bán chạy' },
  { id: 'scented', label: 'Nến thơm' },
  { id: 'gift', label: 'Set quà tặng' },
];

export default function ShopHome() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { toggleWishlist, isInWishlist } = useWishlist();

  const [products, setProducts] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hoveredCardIdx, setHoveredCardIdx] = useState(null);
  const [copiedCouponId, setCopiedCouponId] = useState(null);
  const [activeMobileCoupon, setActiveMobileCoupon] = useState(0);
  const couponTouchStartX = useRef(null);
  const couponTouchDeltaX = useRef(0);
  const isVoucherPausedRef = useRef(false);
  const scrollBarRef = useRef(null);
  const heroParallaxImgRef = useRef(null);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');
  const [customPageConfig, setCustomPageConfig] = useState(defaultCustomPageConfig);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [newsletterSubmitted, setNewsletterSubmitted] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const [prodRes, couponRes, customConfigRes] = await Promise.allSettled([
          shopService.getProducts(),
          shopService.getActiveCoupons(user?._id),
          systemConfigService.getConfig(CUSTOM_PAGE_CONFIG_KEY),
        ]);

        if (!active) return;

        if (prodRes.status === 'fulfilled') {
          const data = prodRes.value;
          if (data && Array.isArray(data.data)) {
            setProducts(data.data);
          } else if (Array.isArray(data)) {
            setProducts(data);
          }
        }

        if (couponRes.status === 'fulfilled') {
          const cData = couponRes.value;
          if (cData && Array.isArray(cData.data)) {
            setCoupons(cData.data);
          } else if (Array.isArray(cData)) {
            setCoupons(cData);
          }
        }

        if (customConfigRes.status === 'fulfilled') {
          setCustomPageConfig(mergeCustomPageConfig(customConfigRes.value?.data?.value));
        }
      } catch (error) {
        console.error('Lỗi khi tải dữ liệu trang chủ:', error);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchData();
    return () => {
      active = false;
    };
  }, [user?._id]);

  // Reveal observer cho các hiệu ứng của phần Hero & Voucher gốc
  useEffect(() => {
    const selector = '.reveal-on-scroll, .reveal-from-left, .reveal-from-right, .voucher-stage-reveal';
    const elements = document.querySelectorAll(selector);
    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-revealed');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: '0px 0px 12% 0px' }
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [products, coupons, loading]);

  // Thanh tiến trình cuộn & parallax cho ảnh Hero desktop
  useEffect(() => {
    let rafId = null;
    const updateScrollEffects = () => {
      rafId = null;
      const scrollY = window.scrollY || 0;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;
      if (scrollBarRef.current) {
        scrollBarRef.current.style.transform = `scaleX(${progress})`;
      }
      if (window.innerWidth >= 1024 && heroParallaxImgRef.current && scrollY < 900) {
        const heroOffset = Math.min(36, scrollY * 0.06);
        heroParallaxImgRef.current.style.transform = `translate3d(0, ${heroOffset}px, 0)`;
      } else if (heroParallaxImgRef.current) {
        heroParallaxImgRef.current.style.transform = '';
      }
    };
    const onScroll = () => {
      if (!rafId) rafId = requestAnimationFrame(updateScrollEffects);
    };
    updateScrollEffects();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  const handleCopyCoupon = (code, id, e) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (navigator?.clipboard) {
      navigator.clipboard.writeText(code);
    }
    setCopiedCouponId(id);
    isVoucherPausedRef.current = true;
    setTimeout(() => {
      setCopiedCouponId((prev) => (prev === id ? null : prev));
      isVoucherPausedRef.current = false;
    }, 2200);
  };

  const handleNewsletterSubmit = (e) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setNewsletterSubmitted(true);
    setNewsletterEmail('');
  };

  const formatCouponValue = (coupon) => {
    if (!coupon) return '';
    if (coupon.type === 'freeship') return shippingDiscountLabel(coupon).toUpperCase();
    if (coupon.type === 'percent') return `GIẢM ${coupon.value}%`;
    return `GIẢM ${new Intl.NumberFormat('vi-VN').format(coupon.value)}đ`;
  };

  const formatCouponDate = (dateStr) => {
    if (!dateStr) return '';
    try {
      const d = new Date(dateStr);
      return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
    } catch {
      return dateStr;
    }
  };

  // Tối đa 2 mã ưu đãi thực tế từ cửa hàng
  const displayCoupons = useMemo(() => {
    const list = [...coupons];
    list.sort((a, b) => (b.type === 'percent' ? 1 : 0) - (a.type === 'percent' ? 1 : 0));

    if (list.length >= 2) return list.slice(0, 2);
    if (list.length === 1) return list;
    return [
      {
        _id: 'sample-1',
        code: 'CANDLELOVE10',
        name: 'Ưu đãi dành cho đơn đầu tiên',
        type: 'percent',
        value: 10,
        max_discount: 30000,
        end_date: '2026-10-09T10:00:00.000Z',
        special_condition: 'Áp dụng mọi dòng nến thơm thủ công',
      },
      {
        _id: 'sample-2',
        code: 'WINTER2026',
        name: 'Ưu đãi đặt trực tuyến',
        type: 'fixed',
        value: 10000,
        end_date: '2026-10-09T03:00:00.000Z',
        special_condition: 'Áp dụng cho đơn hàng đặt tại website',
      },
    ];
  }, [coupons]);

  const primaryCoupon = displayCoupons[0];
  const secondaryCoupon = displayCoupons[1] || displayCoupons[0];

  useEffect(() => {
    if (displayCoupons.length < 2) return;
    const timer = setInterval(() => {
      if (isVoucherPausedRef.current) return;
      setActiveMobileCoupon((prev) => (prev + 1) % displayCoupons.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [displayCoupons.length]);

  const handleVoucherTouchStart = (e) => {
    if (displayCoupons.length < 2) return;
    couponTouchStartX.current = e.touches[0].clientX;
    couponTouchDeltaX.current = 0;
    isVoucherPausedRef.current = true;
  };

  const handleVoucherTouchMove = (e) => {
    if (couponTouchStartX.current === null) return;
    couponTouchDeltaX.current = e.touches[0].clientX - couponTouchStartX.current;
  };

  const handleVoucherTouchEnd = () => {
    if (couponTouchStartX.current === null) return;
    const delta = couponTouchDeltaX.current;
    if (Math.abs(delta) >= 40 && displayCoupons.length >= 2) {
      setActiveMobileCoupon((prev) =>
        delta < 0
          ? (prev + 1) % displayCoupons.length
          : (prev - 1 + displayCoupons.length) % displayCoupons.length
      );
    }
    couponTouchStartX.current = null;
    couponTouchDeltaX.current = 0;
    setTimeout(() => {
      isVoucherPausedRef.current = false;
    }, 1500);
  };

  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        if (selectedCategoryFilter === 'all') return true;
        if (selectedCategoryFilter === 'bestseller') {
          return (
            (product.tag &&
              (product.tag.toLowerCase().includes('bán chạy') ||
                product.tag.toLowerCase().includes('hot') ||
                product.tag.toLowerCase().includes('best'))) ||
            Number(product.avgRating) >= 4.8
          );
        }
        if (selectedCategoryFilter === 'scented') {
          const category = typeof product.category === 'string' ? product.category : product.category?.name;
          return !category || category.toLowerCase().includes('nến');
        }
        if (selectedCategoryFilter === 'gift') {
          return (
            product.name?.toLowerCase().includes('quà') ||
            product.name?.toLowerCase().includes('set') ||
            product.category?.name?.toLowerCase().includes('quà')
          );
        }
        return true;
      })
      .slice(0, 4);
  }, [products, selectedCategoryFilter]);

  return (
    <div className="bg-brand-cream text-brand-charcoal">
      {/* Thanh tiến trình ánh nến siêu mảnh trên cùng màn hình */}
      <div
        ref={scrollBarRef}
        aria-hidden="true"
        className="scroll-progress-bar"
        style={{ transform: 'scaleX(0)' }}
      />

      {/* BEGIN: HeroSection */}
      <section className="dashed-grid-border relative overflow-hidden border-b-8 border-stone-100 bg-white sm:border-b sm:border-dashed sm:bg-[#f9f9f9]" data-purpose="editorial-hero" id="home">
        {/* Khí quyển hạt ánh sáng hổ phách tinh tế bay nhẹ */}
        <CandleAtmosphereCanvas variant="hero" className="opacity-70" />

        {/* MOBILE HERO (Thiết kế tối ưu hóa riêng biệt cho màn hình nhỏ < 1024px) */}
        <div className="relative z-10 flex flex-col gap-5 px-4 pb-10 pt-4 sm:p-6 lg:hidden">
          {/* Top Mini Pill & Rating */}
          <div className="hero-enter-1 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-amber-900 sm:rounded-full sm:border sm:border-amber-500/25 sm:bg-amber-500/10 sm:px-3 sm:py-1 sm:text-[10.5px]">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse shrink-0"></span>
              Nến Thơm Thủ Công Cao Cấp
            </span>
            <div className="flex shrink-0 items-center space-x-1 text-xs font-bold text-brand-charcoal sm:rounded-full sm:border sm:border-stone-200/80 sm:bg-white/90 sm:px-2.5 sm:py-1 sm:shadow-2xs sm:backdrop-blur-xs">
              <span>4.9</span>
              <i className="ph-fill ph-star text-amber-500"></i>
              <span className="text-[10px] text-stone-500 font-normal">(1.2k+)</span>
            </div>
          </div>

          {/* Mobile Main Visual Banner with rounded frame and glowing effect */}
          <div className="hero-visual-reveal group relative -mx-4 overflow-hidden border-y border-stone-200/80 bg-stone-100 sm:mx-0 sm:rounded-2xl sm:border sm:shadow-md">
            <div className="hero-sheen-overlay" aria-hidden="true" />
            <img
              alt="Bộ sưu tập nến thơm thủ công Candlet"
              className="w-full h-auto object-cover transition-transform duration-500 ease-out sm:group-hover:scale-102"
              src="/hero-banner.png"
            />
            {/* Overlay Gradient at Bottom */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent pointer-events-none"></div>
            <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between pointer-events-none">
              <span className="bg-black/60 backdrop-blur-md text-white text-[10px] font-medium px-2.5 py-1 rounded-full border border-white/20">
                ✦ 100% Sáp Thực Vật
              </span>
              <span className="bg-amber-400 text-stone-950 text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                Hương Thơm Thủ Công
              </span>
            </div>
          </div>

          {/* Mobile Narrative & Headline */}
          <div className="hero-enter-2 text-center pt-1">
            <h1 className="font-serif-display text-3xl sm:text-4xl text-brand-charcoal leading-[1.18] font-normal mb-2">
              Khoảnh khắc an yên<br />
              <span className="italic font-light text-brand-burgundy">trong từng nhịp thở</span>
            </h1>
            <p className="text-stone-600 text-xs sm:text-sm leading-relaxed max-w-md mx-auto font-normal">
              Chế tác từ 100% sáp thực vật cùng hương thơm được tuyển chọn kỹ lưỡng. Từng ngọn nến mang đến một khoảng lặng ấm áp và dễ chịu cho không gian sống.
            </p>
          </div>

          {/* Mobile Action Buttons */}
          <div className="hero-enter-3 flex flex-col gap-2 pt-1">
            <a
              href="#collection"
              className="w-full py-3.5 px-6 rounded-full bg-brand-charcoal text-white sm:hover:bg-black text-xs font-bold uppercase tracking-widest text-center transition-all shadow-md active:scale-98 flex items-center justify-center gap-2 btn-shimmer"
            >
              <span>Khám Phá Bộ Sưu Tập</span>
              <i className="ph-bold ph-arrow-right text-xs"></i>
            </a>
            <div className="flex items-center justify-center gap-4 text-xs font-medium text-stone-600 pt-1">
              <a href="#special-offers" className="sm:hover:text-amber-800 flex items-center gap-1">
                <i className="ph-fill ph-ticket text-amber-600"></i>
                <span>Voucher giảm giá</span>
              </a>
              <span className="text-stone-300">•</span>
              <a href="#story" className="sm:hover:text-amber-800 flex items-center gap-1">
                <i className="ph-fill ph-heart text-rose-600"></i>
                <span>Câu chuyện Candlet</span>
              </a>
            </div>
          </div>

          {/* Mobile 3 Core Values (Compact Touch Cards) */}
          <div className="hero-enter-4 grid grid-cols-3 divide-x divide-stone-200 border-y border-stone-200 py-3 text-center sm:gap-2 sm:divide-x-0 sm:border-y-0 sm:py-0 sm:pt-1">
            <div className="flex flex-col items-center px-1 sm:rounded-xl sm:border sm:border-stone-200/80 sm:bg-white/90 sm:p-2.5 sm:shadow-2xs">
              <i className="ph-fill ph-flame text-xl text-amber-600 mb-1 animate-flame-flicker"></i>
              <span className="text-[11px] font-bold text-brand-charcoal leading-tight">Hương Cuốn Hút</span>
              <span className="text-[9.5px] text-stone-500 mt-0.5">Tinh dầu trị liệu</span>
            </div>
            <div className="flex flex-col items-center px-1 sm:rounded-xl sm:border sm:border-stone-200/80 sm:bg-white/90 sm:p-2.5 sm:shadow-2xs">
              <i className="ph-fill ph-shield-check text-xl text-emerald-600 mb-1"></i>
              <span className="text-[11px] font-bold text-brand-charcoal leading-tight">0% Muội Than</span>
              <span className="text-[9.5px] text-stone-500 mt-0.5">Không khói độc</span>
            </div>
            <div className="flex flex-col items-center px-1 sm:rounded-xl sm:border sm:border-stone-200/80 sm:bg-white/90 sm:p-2.5 sm:shadow-2xs">
              <i className="ph-fill ph-hand-heart text-xl text-rose-600 mb-1"></i>
              <span className="text-[11px] font-bold text-brand-charcoal leading-tight">Rót Tay Thủ Công</span>
              <span className="text-[9.5px] text-stone-500 mt-0.5">Chăm chút từng hũ</span>
            </div>
          </div>
        </div>

        {/* DESKTOP HERO (Giữ nguyên cấu trúc Editorial thanh lịch cho màn hình lớn) */}
        <div className="relative z-10 hidden lg:grid max-w-7xl mx-auto grid-cols-12 min-h-[640px]">
          {/* Hero Left Column */}
          <div className="lg:col-span-4 border-r border-dashed dashed-grid-border flex flex-col p-10">

            {/* Top Mini Promo Card */}
            <div className="hero-enter-1 pb-8 border-b border-dashed dashed-grid-border">
              <div className="flex items-center space-x-4">
                <div className="relative h-28 sm:h-32 flex-shrink-0 group flex items-center justify-center">
                  {/* Soft Background Glow with Breathing Animation */}
                  <div className="absolute inset-1 bg-amber-500/25 rounded-full blur-xl scale-125 animate-pulse-glow pointer-events-none"></div>
                  <img
                    alt="Mini Promo"
                    className="relative w-auto h-full object-contain transition-transform duration-500 ease-out sm:group-hover:-translate-y-1.5 sm:group-hover:scale-105 z-10 drop-shadow-md animate-float-gentle"
                    src="/banner-nho.png"
                  />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-bold text-brand-charcoal leading-snug">
                    Thắp sáng không gian sống bằng nghệ thuật hương thơm.
                  </p>
                  <a
                    className="inline-flex items-center text-[11px] font-bold text-stone-500 sm:hover:text-brand-burgundy mt-2 transition-colors uppercase tracking-wider group"
                    href="#collection"
                  >
                    <span>Sở Hữu Ngay</span>
                    <i className="ph ph-arrow-right ml-1 text-sm transition-transform duration-300 sm:group-hover:translate-x-1"></i>
                  </a>
                  {/* Avatars & Rating Score */}
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex -space-x-2 overflow-hidden">
                      <img alt="Khách hàng" className="inline-block h-6 w-6 rounded-full ring-2 ring-[#f9f9f9] object-cover sm:hover:scale-110 transition-transform" src="https://lh3.googleusercontent.com/aida-public/AB6AXuCc7nFY_CgHNNkx49ODLx1LVbeVRkdbJi3Gf1ReF5B9_LBEWqJgCwU37UHyfeXadz1PAMrUQPQaTA2STlbhnqp3KXJu6LGE11jzHzX6P-KrcoGOlzTdE3ZRzkHqkuOgUxGA3KjulKQpdzAYmKXZAn-9ey3blh0WpoVi3U4LyKhKsFokxKGvWROTLQ1sLdRYOCD_s_LYMNs2Y6C-Rahu7go1NszvDol0HRQbJWZATw7u7mEIAnzNTJbEig" />
                      <img alt="Khách hàng" className="inline-block h-6 w-6 rounded-full ring-2 ring-[#f9f9f9] object-cover sm:hover:scale-110 transition-transform" src="https://lh3.googleusercontent.com/aida-public/AB6AXuC9McRw5tXWNfB_G5BUhWZq-tJeevRcogl57irvu3h2BzLUXRqCecIMajg-p-_UuvoRLDCelwLUublKk8mWKTpNsEKu3EA7DepSvlAjoNEhCud1ze0nMZk-30C2X9kIiaTgWCQRkpq1AJcAvgba8a_ndOKK7oC6T7jRhXuIOesPXVxY1Ift9UAn6T3t6OgNPS4kYrCZ4jyuLJXxA7N5mN-YWhaDW9CfmcqoXTyeVxkBCfHQxwSdAL5b7w" />
                      <img alt="Khách hàng" className="inline-block h-6 w-6 rounded-full ring-2 ring-[#f9f9f9] object-cover sm:hover:scale-110 transition-transform" src="https://lh3.googleusercontent.com/aida-public/AB6AXuAoWdYjYTfNhBmx8ZyZsj0_sFFY8HZpNC8F0MD1K9zlIcAoLY5BWfrz9P4g2SsJrNLyKpqVVnqtjJ57hp7ueV_1ExKaAurV-uCaTBjuLu3iDAZ_LqncUj1K1VQPn5Tkl-fAqFDYseKn3VeUMJt9HdM6ELPXgl-pEJrSf02cYBUelcXLGYC4mqDXwNppM7Q6DB62Eq1Rj13ZUhuRl4o5NpbxsVhFLCbxHgNZixtcd2Jlc4_k49YnoVHxCw" />
                    </div>
                    <div className="flex items-center text-xs space-x-1">
                      <span className="font-bold text-brand-charcoal">4.9</span>
                      <i className="ph-fill ph-star text-amber-500"></i>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Middle Value Narrative */}
            <div className="hero-enter-2 py-8 border-b border-dashed dashed-grid-border">
              <p className="text-stone-700 text-xs leading-relaxed font-mono font-medium">
                Những thiết kế cuốn hút và tinh tế, kết hợp cùng nguyên liệu tự nhiên cao cấp an toàn tuyệt đối, là cách hoàn hảo để gợi mở không gian chánh niệm thư thái.
              </p>
              <div className="mt-8">
                <a
                  className="inline-flex items-center justify-center bg-[#1A1A1A] text-white sm:hover:bg-black px-12 py-3.5 text-xs font-mono font-semibold tracking-wide transition-all duration-300 relative group btn-shimmer shadow-sm sm:hover:shadow-lg sm:hover:scale-[1.02] active:scale-[0.98]"
                  href="#collection"
                >
                  <div className="absolute inset-0 border-[3px] border-dotted border-[#f9f9f9] m-1 pointer-events-none opacity-50 sm:group-hover:opacity-90 transition-opacity"></div>
                  Mua Ngay
                </a>
              </div>
            </div>

            {/* Bottom 3 Pillars Icons */}
            <div className="hero-enter-3 pt-8 grid grid-cols-3 gap-2 text-center mt-auto">
              <div className="flex flex-col items-center group cursor-default p-2 rounded-xl sm:hover:bg-white/80 transition-all duration-300 sm:hover:-translate-y-1">
                <i className="ph-light ph-flame text-4xl text-brand-charcoal mb-3 transition-transform duration-300 sm:group-hover:scale-110 sm:group-hover:text-amber-600 animate-flame-flicker"></i>
                <span className="text-xs font-mono font-semibold text-brand-charcoal sm:group-hover:text-amber-900 transition-colors">Hương Cuốn Hút</span>
              </div>
              <div className="flex flex-col items-center group cursor-default p-2 rounded-xl sm:hover:bg-white/80 transition-all duration-300 sm:hover:-translate-y-1">
                <i className="ph-light ph-flask text-4xl text-brand-charcoal mb-3 transition-transform duration-300 sm:group-hover:scale-110 sm:group-hover:text-emerald-700"></i>
                <span className="text-xs font-mono font-semibold text-brand-charcoal sm:group-hover:text-emerald-900 transition-colors">Không Khói Độc</span>
              </div>
              <div className="flex flex-col items-center group cursor-default p-2 rounded-xl sm:hover:bg-white/80 transition-all duration-300 sm:hover:-translate-y-1">
                <i className="ph-light ph-plant text-4xl text-brand-charcoal mb-3 transition-transform duration-300 sm:group-hover:scale-110 sm:group-hover:text-teal-700"></i>
                <span className="text-xs font-mono font-semibold text-brand-charcoal sm:group-hover:text-teal-900 transition-colors">Sáp Hữu Cơ</span>
              </div>
            </div>
          </div>

          {/* Hero Right Column */}
          <div className="hero-visual-reveal relative lg:col-span-8 flex overflow-hidden group">
            <div className="hero-sheen-overlay" aria-hidden="true" />
            <div ref={heroParallaxImgRef} className="w-full will-change-transform">
              <img
                alt="Banner Candlet"
                className="w-full h-auto object-contain transition-transform duration-700 ease-out sm:group-hover:scale-[1.015]"
                src="/hero-banner.png"
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. BỘ SƯU TẬP NỔI BẬT — Đưa sản phẩm thật lên ngay dưới Hero */}
      <section
        className="border-b border-brand-sand/80 bg-brand-cream py-14 sm:py-20"
        data-purpose="product-collection"
        id="collection"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="flex flex-col gap-5 border-b border-brand-sand/80 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-brand-terracotta">
                Bộ sưu tập hiện có
              </p>
              <h2 className="mt-2 font-serif-display text-3xl font-normal text-brand-charcoal sm:text-5xl">
                Mùi hương được yêu thích
              </h2>
            </div>

            <Link
              to="/shop"
              className="inline-flex items-center gap-2 self-start border-b border-brand-charcoal pb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-charcoal transition-colors hover:border-brand-burgundy hover:text-brand-burgundy sm:self-end"
            >
              <span>Xem tất cả sản phẩm</span>
              <i className="ph-bold ph-arrow-right text-xs" />
            </Link>
          </div>

          {/* Thanh lọc danh mục tinh giản — không icon thừa */}
          <div className="halloween-category-filters no-scrollbar -mx-4 mt-5 flex items-center gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {CATEGORY_TABS.map((cat) => {
              const isSelected = selectedCategoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(cat.id)}
                  className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors cursor-pointer ${isSelected
                    ? 'bg-brand-charcoal text-white'
                    : 'border border-brand-sand bg-white/70 text-stone-600 hover:border-stone-400 hover:text-brand-charcoal'
                    }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {/* Lưới sản phẩm */}
          {loading ? (
            <div className="mt-8 grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-4">
              {[1, 2, 3, 4].map((n) => (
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
          ) : products.length === 0 ? (
            <div className="mt-8 rounded-2xl border border-brand-sand bg-white/60 px-6 py-14 text-center">
              <h3 className="font-serif-display text-2xl text-brand-charcoal">
                Bộ sưu tập đang được chuẩn bị
              </h3>
              <p className="mt-2 text-sm text-stone-500">
                Các mẻ nến thơm mới đang trong quá trình rót sáp và ủ hương thủ công.
              </p>
              <Link
                to="/shop"
                className="mt-5 inline-flex h-10 items-center rounded-full bg-brand-charcoal px-6 text-xs font-semibold uppercase tracking-wider text-white"
              >
                Ghé cửa hàng
              </Link>
            </div>
          ) : (
            <div className="mt-8 grid grid-cols-2 gap-3.5 sm:gap-6 lg:grid-cols-4">
              {filteredProducts.map((product) => {
                const hasDiscount = Number(product.original_price) > Number(product.base_price);

                return (
                  <article
                    key={`${selectedCategoryFilter}-${product._id}`}
                    className="group flex flex-col overflow-hidden rounded-2xl border border-brand-sand/85 bg-white shadow-[0_2px_14px_rgba(44,24,16,0.04)] transition-all duration-300 hover:-translate-y-0.5 hover:border-[#D4C2AB] hover:shadow-[0_14px_30px_-12px_rgba(44,24,16,0.12)]"
                  >
                    <div className="relative aspect-square overflow-hidden bg-brand-warmIvory">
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
                          className="absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-white"
                          style={{ backgroundColor: resolveTagColor(product.tag, product.tag_color) }}
                        >
                          {product.tag}
                        </span>
                      )}

                      <button
                        type="button"
                        aria-label="Thêm vào yêu thích"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          toggleWishlist(product, navigate);
                        }}
                        className="absolute right-2.5 top-2.5 flex size-8 items-center justify-center rounded-full bg-white/90 text-stone-700 backdrop-blur-xs transition-colors hover:bg-white hover:text-rose-600 cursor-pointer"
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
                        {typeof product.category === 'string'
                          ? product.category
                          : product.category?.name || 'Nến thơm thủ công'}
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
          )}
        </div>
      </section>

      {/* 3. TRẢI NGHIỆM MÙI HƯƠNG — Editorial 2 cột sạch */}
      <section
        className="border-b border-brand-sand/80 bg-brand-warmIvory/70 py-14 sm:py-22"
        data-purpose="mindfulness-philosophy"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="grid gap-10 lg:grid-cols-12 lg:items-start lg:gap-16">
            <div className="lg:col-span-5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-brand-terracotta">
                Trải nghiệm mùi hương
              </p>
              <h2 className="mt-3 font-serif-display text-3xl font-normal leading-[1.12] text-brand-charcoal sm:text-5xl">
                Một ngọn lửa nhỏ,{' '}
                <span className="italic text-brand-burgundy">đổi nhịp cả không gian.</span>
              </h2>
              <p className="mt-4 text-sm leading-7 text-stone-600 sm:text-[15px]">
                Mỗi hũ nến Candlet được cân đo thủ công từ sáp thực vật và tinh dầu tuyển chọn —
                lan tỏa dịu nhẹ, dễ chịu khi thư giãn một mình hay dành làm quà tặng.
              </p>
              <div className="mt-6">
                <Link
                  to="/guide"
                  className="inline-flex items-center gap-2 border-b border-brand-charcoal/40 pb-1 text-xs font-semibold uppercase tracking-[0.14em] text-brand-charcoal transition-colors hover:border-brand-burgundy hover:text-brand-burgundy"
                >
                  <span>Xem hướng dẫn chăm sóc nến</span>
                  <i className="ph-bold ph-arrow-right text-xs" />
                </Link>
              </div>
            </div>

            <ol className="divide-y divide-brand-sand border-y border-brand-sand lg:col-span-7">
              {RITUAL_STEPS.map((step) => (
                <li
                  key={step.no}
                  className="grid grid-cols-[48px_1fr] items-baseline gap-4 py-6 sm:grid-cols-[64px_1fr] sm:py-7"
                >
                  <span className="font-serif-display text-2xl font-medium text-brand-terracotta sm:text-3xl">
                    {step.no}
                  </span>
                  <div>
                    <h3 className="font-serif-display text-xl font-semibold text-brand-charcoal sm:text-2xl">
                      {step.title}
                    </h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-stone-600">{step.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      {/* BEGIN: TicketSpecialOfferSection */}
      <section className="dashed-grid-border relative overflow-hidden border-b-8 border-stone-100 bg-brand-warmIvory py-8 sm:border-b sm:border-dashed sm:py-24" data-purpose="special-offer-ticket" id="special-offers">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-12 items-center">
          {/* Cột trái: Tối đa 2 Thẻ Vé Xòe Bài Chân Thực Ngoài Đời */}
          <div className="lg:col-span-7 flex flex-col items-center">
            {/* Tiêu đề Editorial gọn đẹp cho Mobile (thay cho khoảng trống phía trên vé) */}
            <div className="w-full sm:hidden mb-3 flex items-end justify-between gap-3">
              <div>
                <h3 className="font-serif-display text-[28px] font-normal text-brand-charcoal leading-[1.12]">
                  Ưu đãi đặc quyền{' '}
                  <span className="italic font-light text-amber-800 block">Thắp Sáng Cảm Xúc</span>
                </h3>
              </div>
              {displayCoupons.length >= 2 && (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-stone-500 pb-1 shrink-0">
                  <span>Vuốt xem mã</span>
                  <i className="ph ph-arrow-right text-xs"></i>
                </span>
              )}
            </div>

            {/* Tag tiêu đề nhỏ (Chỉ hiện từ sm trở lên) */}
            <div className="hidden sm:flex items-center gap-2 mb-2">
              <span className="bg-[#EA580C] text-white text-[11px] font-bold px-3.5 py-1 rounded-full uppercase tracking-wider shadow-sm flex items-center gap-1.5">
                <i className="ph-fill ph-ticket"></i>
                Phiếu Quà Tặng Độc Quyền
              </span>
              <span className="text-[11px] text-stone-500 font-serif italic">
                (Rê chuột vào thẻ để xem)
              </span>
            </div>

            {/* Container Xòe Bài (Desktop) & Vuốt Chuyển Mã Tự Động (Mobile) */}
            <div
              className="voucher-stage-reveal relative w-full max-w-[480px] h-[200px] sm:h-[330px] flex items-center justify-center select-none touch-pan-y"
              onMouseLeave={() => setHoveredCardIdx(null)}
              onTouchStart={handleVoucherTouchStart}
              onTouchMove={handleVoucherTouchMove}
              onTouchEnd={handleVoucherTouchEnd}
            >
              {/* Thẻ 0: Ivory & Amber Gold Foil Stub (primaryCoupon) */}
              <div
                onMouseEnter={() => setHoveredCardIdx(0)}
                className={`absolute w-[320px] xs:w-[340px] sm:w-[410px] h-[180px] sm:h-[195px] flex cursor-pointer transition-all duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] text-stone-900 ${activeMobileCoupon === 1
                  ? 'max-sm:opacity-0 max-sm:pointer-events-none max-sm:-translate-x-10 max-sm:scale-95'
                  : 'max-sm:z-20 max-sm:scale-100 max-sm:rotate-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:drop-shadow-xl'
                  } ${displayCoupons.length === 1
                    ? 'sm:z-20 sm:scale-100 sm:drop-shadow-2xl sm:hover:scale-[1.03]'
                    : hoveredCardIdx === 0
                      ? 'sm:z-30 sm:rotate-0 sm:-translate-y-7 sm:-translate-x-1 sm:scale-[1.05] sm:drop-shadow-[0_25px_30px_rgba(0,0,0,0.3)] sm:opacity-100'
                      : hoveredCardIdx === 1
                        ? 'sm:z-10 sm:-rotate-[13deg] sm:-translate-x-12 sm:translate-y-5 sm:scale-[0.95] sm:opacity-75 sm:drop-shadow-md'
                        : 'sm:z-10 sm:-rotate-[7deg] sm:-translate-x-7 sm:translate-y-2 sm:scale-100 sm:drop-shadow-xl sm:opacity-95 sm:animate-float-gentle'
                  }`}
              >
                <div className="voucher-foil-glint" aria-hidden="true" />
                {/* SVG Die-Cut Background (Vết cắt trong suốt 100%, viền vàng uốn lượn tự nhiên, không rò rỉ góc) */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 190" preserveAspectRatio="none">
                  <defs>
                    <linearGradient id="voucherGrad1" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#FFFDF9" />
                      <stop offset="45%" stopColor="#FAF3E0" />
                      <stop offset="100%" stopColor="#F4E3B8" />
                    </linearGradient>
                    <clipPath id="voucherClip1">
                      <path d="M 16,0 H 269 A 11,11 0 0,0 291,0 H 384 A 16,16 0 0,1 400,16 V 174 A 16,16 0 0,1 384,190 H 291 A 11,11 0 0,0 269,190 H 16 A 16,16 0 0,1 0,174 V 16 A 16,16 0 0,1 16,0 Z" />
                    </clipPath>
                  </defs>
                  {/* Nền vé và cuống vé được clip chính xác 100% theo hình dáng vé có vết cắn & góc bo */}
                  <g clipPath="url(#voucherClip1)">
                    <rect x="0" y="0" width="400" height="190" fill="url(#voucherGrad1)" />
                    <rect x="280" y="0" width="120" height="190" fill="#78350F" fillOpacity="0.04" />
                  </g>
                  {/* Đường viền uốn lượn sắc sảo theo đúng mép vé */}
                  <path
                    d="M 16,0 H 269 A 11,11 0 0,0 291,0 H 384 A 16,16 0 0,1 400,16 V 174 A 16,16 0 0,1 384,190 H 291 A 11,11 0 0,0 269,190 H 16 A 16,16 0 0,1 0,174 V 16 A 16,16 0 0,1 16,0 Z"
                    fill="none"
                    stroke="#D97706"
                    strokeOpacity="0.75"
                    strokeWidth="1.5"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>

                {/* Phần Thân Vé Chính (Bên trái - 70%) */}
                <div className="w-[70%] p-3 sm:p-3.5 pr-4 flex flex-col justify-between relative z-10">
                  {/* Viền chỉ may chìm */}
                  <div className="absolute inset-2 border border-dashed border-amber-900/15 rounded-xl pointer-events-none"></div>

                  {/* Header thân vé */}
                  <div className="flex justify-between items-start gap-1.5 z-10">
                    <div>
                      <h4 className="font-serif-display text-2xl sm:text-3xl font-black tracking-tight text-amber-950 leading-none">
                        Candlet
                      </h4>
                      <span className="text-[8.5px] uppercase tracking-widest text-amber-900/75 font-bold block mt-1">
                        ✦ Aroma Gift Voucher
                      </span>
                    </div>
                    <span className="bg-stone-900 text-amber-300 text-[8.5px] sm:text-[9.5px] font-extrabold px-2 py-0.5 sm:px-2.5 rounded-full shadow-xs tracking-wider whitespace-nowrap shrink-0">
                      {formatCouponValue(primaryCoupon)}
                    </span>
                  </div>

                  {/* Body thân vé */}
                  <div className="my-auto py-1 z-10 flex items-center justify-between gap-2">
                    <div className="flex-1">
                      <p className="text-xs sm:text-sm font-bold text-stone-900 leading-snug">
                        {primaryCoupon.name}
                      </p>
                      <p className="text-[10.5px] text-stone-600 leading-relaxed line-clamp-2 mt-0.5">
                        {primaryCoupon.special_condition || 'Áp dụng cho mọi dòng nến thơm thủ công'}
                        {primaryCoupon.type === 'freeship' ? ` • ${shippingDiscountConditions(primaryCoupon)}` : primaryCoupon.max_discount ? ` • Giảm tối đa ${new Intl.NumberFormat('vi-VN').format(primaryCoupon.max_discount)}đ` : ''}
                      </p>
                    </div>

                    {/* Con dấu sáp thủ công tròn */}
                    <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-dashed border-amber-900/40 bg-amber-600/10 flex flex-col items-center justify-center text-center p-0.5 select-none transform rotate-6 shrink-0 shadow-2xs sm:group-hover:rotate-12 transition-transform duration-500">
                      <span className="font-serif-display font-black text-xs sm:text-[13px] text-amber-950 leading-none">
                        {primaryCoupon.type === 'percent' ? `${primaryCoupon.value}%` : 'CANDLET'}
                      </span>
                      <span className="text-[7px] font-mono tracking-tighter text-amber-900 uppercase font-bold mt-0.5">
                        {primaryCoupon.type === 'percent' ? 'OFF' : '100% SOY'}
                      </span>
                    </div>
                  </div>

                  {/* Chân vé */}
                  <div className="text-[8.5px] font-mono text-amber-900/60 uppercase tracking-widest z-10">
                    Candlet Artisan Scented Candles
                  </div>
                </div>

                {/* Rãnh xé nét đứt dọc giữa thân & cuống vé */}
                <div className="absolute top-4 bottom-4 left-[70%] border-r-2 border-dashed border-amber-900/30 z-10 pointer-events-none"></div>
                <span className="absolute top-5 left-[70%] -translate-x-1/2 text-[9px] text-amber-900/40 transform -rotate-90 z-10 pointer-events-none">
                  ✂
                </span>

                {/* Phần Cuống Vé Xé (Bên phải - 30%) - trong suốt hoàn toàn, màu nền do SVG xử lý không bị lem */}
                <div className="w-[30%] p-2.5 sm:p-3 flex flex-col justify-between items-center text-center relative z-10">
                  {/* Mã Barcode mô phỏng vé ngoài đời */}
                  <div className="flex items-center justify-center gap-[2px] h-6 sm:h-7 my-auto text-amber-950 opacity-75">
                    <span className="w-[1.5px] h-full bg-current"></span>
                    <span className="w-[3px] h-full bg-current"></span>
                    <span className="w-[1px] h-full bg-current"></span>
                    <span className="w-[2.5px] h-full bg-current"></span>
                    <span className="w-[1px] h-full bg-current"></span>
                    <span className="w-[3.5px] h-full bg-current"></span>
                    <span className="w-[1px] h-full bg-current"></span>
                    <span className="w-[2px] h-full bg-current"></span>
                    <span className="w-[1.5px] h-full bg-current"></span>
                    <span className="w-[3px] h-full bg-current"></span>
                  </div>

                  {/* Mã CODE kèm nút bấm sao chép */}
                  <button
                    type="button"
                    onClick={(e) => handleCopyCoupon(primaryCoupon.code, primaryCoupon._id || 'primary', e)}
                    className={`w-full overflow-hidden bg-amber-950/10 sm:hover:bg-amber-950/20 active:scale-95 border border-amber-900/25 py-1.5 px-1 rounded font-mono font-bold text-amber-950 text-center transition-all cursor-pointer shadow-2xs leading-tight break-all ${(primaryCoupon.code || '').length >= 10
                      ? 'text-[9px] sm:text-[10px] tracking-tight'
                      : 'text-[10.5px] sm:text-xs tracking-wider'
                      }`}
                    title="Bấm để sao chép mã ưu đãi"
                  >
                    {copiedCouponId === (primaryCoupon._id || 'primary') ? (
                      <span className="text-emerald-800 font-bold flex items-center justify-center gap-0.5 text-[10px]">
                        <i className="ph-bold ph-check text-xs"></i> ĐÃ CHÉP!
                      </span>
                    ) : (
                      <span>{primaryCoupon.code}</span>
                    )}
                  </button>

                  {/* HSD & Seri */}
                  <div className="mt-1">
                    <span className="text-[8.5px] sm:text-[9px] font-mono tracking-tight text-amber-900/80 block">
                      HSD: {formatCouponDate(primaryCoupon.end_date)}
                    </span>
                    <span className="text-[7.5px] font-mono text-amber-900/50 uppercase tracking-widest block mt-0.5">
                      #CDL-{primaryCoupon.code.slice(0, 4)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Thẻ 1: Vintage Burgundy Velvet & Gold Stub (secondaryCoupon) - Chỉ render khi có thẻ thứ 2 */}
              {displayCoupons.length >= 2 && (
                <div
                  onMouseEnter={() => setHoveredCardIdx(1)}
                  className={`absolute w-[320px] xs:w-[340px] sm:w-[410px] h-[180px] sm:h-[195px] flex cursor-pointer transition-all duration-500 ease-[cubic-bezier(0.25,1,0.5,1)] text-amber-50 ${activeMobileCoupon === 0
                    ? 'max-sm:opacity-0 max-sm:pointer-events-none max-sm:translate-x-10 max-sm:scale-95'
                    : 'max-sm:z-20 max-sm:scale-100 max-sm:rotate-0 max-sm:translate-x-0 max-sm:translate-y-0 max-sm:drop-shadow-xl'
                    } ${hoveredCardIdx === 1
                      ? 'sm:z-30 sm:rotate-0 sm:-translate-y-7 sm:translate-x-1 sm:scale-[1.05] sm:drop-shadow-[0_25px_30px_rgba(0,0,0,0.35)] sm:opacity-100'
                      : hoveredCardIdx === 0
                        ? 'sm:z-10 sm:rotate-[13deg] sm:translate-x-12 sm:translate-y-5 sm:scale-[0.95] sm:opacity-75 sm:drop-shadow-md'
                        : 'sm:z-20 sm:rotate-[7deg] sm:translate-x-7 sm:translate-y-0 sm:scale-100 sm:drop-shadow-2xl sm:opacity-100 sm:animate-float-slow'
                    }`}
                >
                  <div className="voucher-foil-glint" style={{ animationDelay: '3.2s' }} aria-hidden="true" />
                  {/* SVG Die-Cut Background (Vết cắt trong suốt 100%, viền vàng uốn lượn tự nhiên, không rò rỉ góc) */}
                  <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 400 190" preserveAspectRatio="none">
                    <defs>
                      <linearGradient id="voucherGrad2" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#6B181E" />
                        <stop offset="50%" stopColor="#4A0E13" />
                        <stop offset="100%" stopColor="#2E070B" />
                      </linearGradient>
                      <clipPath id="voucherClip2">
                        <path d="M 16,0 H 269 A 11,11 0 0,0 291,0 H 384 A 16,16 0 0,1 400,16 V 174 A 16,16 0 0,1 384,190 H 291 A 11,11 0 0,0 269,190 H 16 A 16,16 0 0,1 0,174 V 16 A 16,16 0 0,1 16,0 Z" />
                      </clipPath>
                    </defs>
                    {/* Nền vé và cuống vé được clip chính xác 100% theo hình dáng vé có vết cắn & góc bo */}
                    <g clipPath="url(#voucherClip2)">
                      <rect x="0" y="0" width="400" height="190" fill="url(#voucherGrad2)" />
                      <rect x="280" y="0" width="120" height="190" fill="#000000" fillOpacity="0.22" />
                    </g>
                    {/* Đường viền vàng uốn lượn sắc nét theo mép vé */}
                    <path
                      d="M 16,0 H 269 A 11,11 0 0,0 291,0 H 384 A 16,16 0 0,1 400,16 V 174 A 16,16 0 0,1 384,190 H 291 A 11,11 0 0,0 269,190 H 16 A 16,16 0 0,1 0,174 V 16 A 16,16 0 0,1 16,0 Z"
                      fill="none"
                      stroke="#F59E0B"
                      strokeOpacity="0.5"
                      strokeWidth="1.5"
                      vectorEffect="non-scaling-stroke"
                    />
                  </svg>

                  {/* Phần Thân Vé Chính (Bên trái - 70%) */}
                  <div className="w-[70%] p-3 sm:p-3.5 pr-4 flex flex-col justify-between relative z-10">
                    {/* Viền chỉ may chìm */}
                    <div className="absolute inset-2 border border-dashed border-amber-400/20 rounded-xl pointer-events-none"></div>

                    {/* Header thân vé */}
                    <div className="flex justify-between items-start gap-1.5 z-10">
                      <div>
                        <h4 className="font-serif-display text-2xl sm:text-3xl font-black tracking-tight text-amber-200 leading-none">
                          Candlet VIP
                        </h4>
                        <span className="text-[8.5px] uppercase tracking-widest text-amber-300/80 font-bold block mt-1">
                          ✦ Signature Voucher
                        </span>
                      </div>
                      <span className="bg-amber-400 text-stone-950 text-[8.5px] sm:text-[9.5px] font-black px-2 py-0.5 sm:px-2.5 rounded-full shadow-xs tracking-wider whitespace-nowrap shrink-0">
                        {formatCouponValue(secondaryCoupon)}
                      </span>
                    </div>

                    {/* Body thân vé */}
                    <div className="my-auto py-1 z-10 flex items-center justify-between gap-2">
                      <div className="flex-1">
                        <p className="text-xs sm:text-sm font-bold text-white leading-snug">
                          {secondaryCoupon.name}
                        </p>
                        <p className="text-[10.5px] text-amber-100/80 leading-relaxed line-clamp-2 mt-0.5 font-light">
                          {secondaryCoupon.type === 'freeship' ? shippingDiscountConditions(secondaryCoupon) : secondaryCoupon.special_condition || 'Ưu đãi độc quyền dành cho đơn hàng đặt trực tuyến'}
                        </p>
                      </div>

                      {/* Con dấu sáp thủ công tròn */}
                      <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full border-2 border-dashed border-amber-400/40 bg-white/5 flex flex-col items-center justify-center text-center p-0.5 select-none transform -rotate-6 shrink-0 shadow-2xs sm:group-hover:-rotate-12 transition-transform duration-500">
                        <span className="font-serif-display font-black text-xs sm:text-[13px] text-amber-200 leading-none">
                          {secondaryCoupon.type === 'freeship' ? 'SHIP' : secondaryCoupon.type === 'percent' ? `${secondaryCoupon.value}%` : '10K'}
                        </span>
                        <span className="text-[7px] font-mono tracking-tighter text-amber-300 uppercase font-bold mt-0.5">
                          VIP ONLY
                        </span>
                      </div>
                    </div>

                    {/* Chân vé */}
                    <div className="text-[8.5px] font-mono text-amber-200/50 uppercase tracking-widest z-10">
                      Candlet Exclusive Membership
                    </div>
                  </div>

                  {/* Rãnh xé nét đứt dọc giữa thân & cuống vé */}
                  <div className="absolute top-4 bottom-4 left-[70%] border-r-2 border-dashed border-white/20 z-10 pointer-events-none"></div>
                  <span className="absolute top-5 left-[70%] -translate-x-1/2 text-[9px] text-amber-200/40 transform -rotate-90 z-10 pointer-events-none">
                    ✂
                  </span>

                  {/* Phần Cuống Vé Xé (Bên phải - 30%) - trong suốt hoàn toàn, màu nền do SVG xử lý không bị lem */}
                  <div className="w-[30%] p-2.5 sm:p-3 flex flex-col justify-between items-center text-center relative z-10">
                    {/* Mã Barcode */}
                    <div className="flex items-center justify-center gap-[2px] h-6 sm:h-7 my-auto text-amber-200 opacity-75">
                      <span className="w-[1.5px] h-full bg-current"></span>
                      <span className="w-[3px] h-full bg-current"></span>
                      <span className="w-[1px] h-full bg-current"></span>
                      <span className="w-[2.5px] h-full bg-current"></span>
                      <span className="w-[1px] h-full bg-current"></span>
                      <span className="w-[3.5px] h-full bg-current"></span>
                      <span className="w-[1px] h-full bg-current"></span>
                      <span className="w-[2px] h-full bg-current"></span>
                      <span className="w-[1.5px] h-full bg-current"></span>
                      <span className="w-[3px] h-full bg-current"></span>
                    </div>

                    {/* Mã CODE kèm nút sao chép */}
                    <button
                      type="button"
                      onClick={(e) => handleCopyCoupon(secondaryCoupon.code, secondaryCoupon._id || 'secondary', e)}
                      className={`w-full overflow-hidden bg-white/10 sm:hover:bg-white/20 active:scale-95 border border-amber-400/30 py-1.5 px-1 rounded font-mono font-bold text-amber-300 text-center transition-all cursor-pointer shadow-2xs leading-tight break-all ${(secondaryCoupon.code || '').length >= 10
                        ? 'text-[9px] sm:text-[10px] tracking-tight'
                        : 'text-[10.5px] sm:text-xs tracking-wider'
                        }`}
                      title="Bấm để sao chép mã ưu đãi"
                    >
                      {copiedCouponId === (secondaryCoupon._id || 'secondary') ? (
                        <span className="text-amber-200 font-bold flex items-center justify-center gap-0.5 text-[10px]">
                          <i className="ph-bold ph-check text-xs"></i> ĐÃ CHÉP!
                        </span>
                      ) : (
                        <span>{secondaryCoupon.code}</span>
                      )}
                    </button>

                    {/* HSD & Seri */}
                    <div className="mt-1">
                      <span className="text-[8.5px] sm:text-[9px] font-mono tracking-tight text-amber-200/80 block">
                        HSD: {formatCouponDate(secondaryCoupon.end_date)}
                      </span>
                      <span className="text-[7.5px] font-mono text-amber-200/50 uppercase tracking-widest block mt-0.5">
                        #CDL-{secondaryCoupon.code.slice(0, 4)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Chấm chỉ báo & gợi ý vuốt trên Mobile */}
            {displayCoupons.length >= 2 && (
              <div className="flex sm:hidden items-center justify-center gap-2 mt-2">
                {displayCoupons.map((coupon, idx) => (
                  <button
                    key={coupon._id || idx}
                    type="button"
                    aria-label={`Xem mã ưu đãi ${idx + 1}`}
                    onClick={() => setActiveMobileCoupon(idx)}
                    className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${activeMobileCoupon === idx
                      ? 'w-6 bg-brand-burgundy'
                      : 'w-1.5 bg-stone-300'
                      }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Cột phải: Thông tin Ưu Đãi Đặc Quyền */}
          <div className="lg:col-span-5 text-left reveal-from-right">
            <h3 className="hidden sm:block font-serif-display text-3xl sm:text-5xl font-normal text-brand-charcoal leading-tight mb-3 sm:mb-4">
              <span className="reveal-mask">
                <span className="reveal-mask-inner">Ưu đãi đặc quyền</span>
              </span>
              <span className="reveal-mask">
                <span className="reveal-mask-inner reveal-delay-200 italic font-light text-amber-800">Thắp Sáng Cảm Xúc</span>
              </span>
            </h3>
            <p className="text-xs sm:text-sm text-stone-700 leading-relaxed mb-6 sm:mb-8 font-normal">
              Candlet dành tặng bạn những nốt hương an yên cùng các mã ưu đãi độc quyền. Từng ly nến thơm thủ công được rót từ 100% sáp đậu nành thiên nhiên, bấc cotton hữu cơ và tinh dầu thuần khiết — hoàn hảo để chăm sóc bản thân hoặc trao gửi yêu thương.
            </p>

            {/* Các nút hành động CTA */}
            <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
              <Link
                to="/shop"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 bg-brand-charcoal text-white sm:hover:bg-black px-7 py-3.5 sm:py-3 rounded-full text-xs tracking-widest uppercase font-bold transition-all duration-300 shadow-md sm:hover:shadow-xl sm:hover:-translate-y-0.5 btn-shimmer active:scale-[0.98]"
              >
                <span>Mua Sắm & Dùng Mã</span>
                <i className="ph-bold ph-arrow-right"></i>
              </Link>
              <a
                href="#collection"
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 border border-stone-400 text-stone-700 sm:hover:border-brand-charcoal sm:hover:text-brand-charcoal px-6 py-3.5 sm:py-3 rounded-full text-xs tracking-widest uppercase font-medium transition-all duration-300 sm:hover:scale-[1.02] active:scale-[0.98]"
              >
                <span>Xem Bộ Sưu Tập</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* 5. QUÀ TẶNG DOANH NGHIỆP & ĐẶT SỈ — Kết nối cả 3 trang báo giá */}
      <section
        className="border-b border-brand-sand/80 bg-brand-warmIvory/55 py-14 sm:py-22"
        data-purpose="corporate-custom-intro"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-start lg:gap-16">
            <div className="lg:col-span-5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-brand-terracotta">
                Candlet Custom &amp; Wholesale
              </p>
              <h2 className="mt-3 font-serif-display text-3xl font-normal leading-[1.1] text-brand-charcoal sm:text-5xl">
                Quà tặng sự kiện &amp;{' '}
                <span className="italic text-brand-burgundy">báo giá đối tác.</span>
              </h2>
              <p className="mt-4 text-sm leading-7 text-stone-600 sm:text-[15px]">
                Dành cho doanh nghiệp, tiệc cưới, sự kiện và cửa hàng muốn đặt sản phẩm mang dấu ấn
                thương hiệu riêng. Candlet đồng hành từ chọn mẫu, thử hương đến hoàn thiện bao bì.
              </p>

              <dl className="mt-7 grid grid-cols-2 gap-y-5 border-y border-brand-sand py-5">
                {[
                  ['10+', 'Đơn tối thiểu linh hoạt'],
                  [`${customPageConfig.scents.length}`, 'Mùi hương tuyển chọn'],
                  [`${String(customPageConfig.cups.length).padStart(2, '0')}`, 'Mẫu cốc & màu sắc'],
                  ['85K', 'Nến custom 200ml từ'],
                ].map(([val, label], i) => (
                  <div key={label} className={i % 2 ? 'border-l border-brand-sand pl-5' : 'pr-4'}>
                    <dt className="font-serif-display text-2xl font-semibold text-brand-burgundy sm:text-3xl">
                      {val}
                    </dt>
                    <dd className="mt-0.5 text-xs text-stone-600">{label}</dd>
                  </div>
                ))}
              </dl>

              <div className="mt-7 flex flex-wrap items-center gap-4">
                <Link
                  to="/custom-candles"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-brand-burgundy px-6 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-brand-deepWine"
                >
                  <span>Xem catalogue Custom</span>
                  <i className="ph-bold ph-arrow-right text-xs" />
                </Link>
                <a
                  href={customPageConfig.contact.zaloUrl || `https://zalo.me/${customPageConfig.contact.zaloPhone}`}
                  target="_blank"
                  rel="noreferrer"
                  className="border-b border-brand-burgundy/40 pb-1 text-xs font-semibold uppercase tracking-wider text-brand-burgundy transition-colors hover:border-brand-burgundy"
                >
                  Nhắn Zalo tư vấn
                </a>
              </div>
            </div>

            <div className="divide-y divide-brand-sand border-y border-brand-sand lg:col-span-7">
              {WHOLESALE_LINES.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="group flex items-center gap-4 py-5 transition-colors sm:gap-6 sm:py-6"
                >
                  <img
                    src={item.image}
                    alt={item.title}
                    loading="lazy"
                    className="size-20 shrink-0 rounded-xl object-cover sm:size-24"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-brand-terracotta">
                      {item.price}
                    </p>
                    <h3 className="mt-1 font-serif-display text-xl font-semibold text-brand-charcoal transition-colors group-hover:text-brand-burgundy sm:text-2xl">
                      {item.title}
                    </h3>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-stone-600 sm:text-[13.5px]">
                      {item.desc}
                    </p>
                  </div>
                  <i className="ph-bold ph-arrow-up-right shrink-0 text-base text-stone-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-brand-burgundy" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* 6. CÂU CHUYỆN XƯỞNG RÓT TAY — 1 mảng nền trầm sâu duy nhất, ảnh sạch 100% */}
      <section
        className="bg-brand-deepWine py-16 text-[#F4EBE2] sm:py-24"
        data-purpose="brand-differentiation"
        id="story"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-14">
            <div className="lg:col-span-5">
              <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-amber-300/85">
                Xưởng rót tay tại Việt Nam
              </p>
              <h2 className="mt-3 font-serif-display text-3xl font-normal leading-[1.12] text-white sm:text-5xl">
                Làm chậm từng mẻ nhỏ,{' '}
                <span className="italic text-amber-200/90">giữ trọn hương thơm thật.</span>
              </h2>
              <p className="mt-5 text-sm leading-7 text-[#D8C5BC] sm:text-[15px]">
                Mỗi mẻ sáp tại Candlet được cân đo thủ công, canh chuẩn ngưỡng nhiệt để tinh dầu
                hòa quyện tự nhiên và mặt sáp mịn phẳng mà không cần phụ gia công nghiệp.
              </p>

              <ul className="mt-7 divide-y divide-white/12 border-y border-white/12 text-xs text-[#E4D5CD] sm:text-[13.5px]">
                <li className="py-3.5">
                  <strong className="font-semibold text-white">Sáp đậu nành &amp; sáp ong tự nhiên</strong>{' '}
                  — không paraffin, độ tan chảy êm và an toàn cho phòng kín.
                </li>
                <li className="py-3.5">
                  <strong className="font-semibold text-white">Bấc cotton nguyên chất không chì</strong>{' '}
                  — ngọn lửa ổn định, hạn chế tối đa muội than.
                </li>
                <li className="py-3.5">
                  <strong className="font-semibold text-white">Hũ thủy tinh chịu nhiệt tái sử dụng</strong>{' '}
                  — dễ vệ sinh sau khi dùng hết để cắm hoa hoặc đựng đồ nhỏ.
                </li>
              </ul>

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <Link
                  to="/stories"
                  className="inline-flex h-11 items-center gap-2 rounded-full bg-amber-100 px-6 text-xs font-semibold uppercase tracking-wider text-brand-deepWine transition-colors hover:bg-white"
                >
                  <span>Đọc câu chuyện Candlet</span>
                  <i className="ph-bold ph-arrow-right text-xs" />
                </Link>
                <Link
                  to="/shop"
                  className="border-b border-amber-200/40 pb-1 text-xs font-semibold uppercase tracking-wider text-amber-100 transition-colors hover:border-white hover:text-white"
                >
                  Ghé cửa hàng
                </Link>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:col-span-7">
              <figure>
                <img
                  src="/story-botanicals.jpg"
                  alt="Cân sáp đậu nành tự nhiên thủ công tại xưởng Candlet"
                  loading="lazy"
                  className="aspect-[3/4] w-full rounded-2xl object-cover"
                />
                <figcaption className="mt-3 text-[11px] tracking-wide text-[#C9B5AB]">
                  01 · Cân sáp đậu nành nguyên chất theo từng mẻ nhỏ
                </figcaption>
              </figure>

              <figure className="mt-6 sm:mt-10">
                <img
                  src="/story-craft.jpg"
                  alt="Rót sáp nến thủ công vào hũ thủy tinh hổ phách Candlet"
                  loading="lazy"
                  className="aspect-[3/4] w-full rounded-2xl object-cover"
                />
                <figcaption className="mt-3 text-[11px] tracking-wide text-[#C9B5AB]">
                  02 · Canh chuẩn nhiệt độ rót tay vào hũ thủy tinh
                </figcaption>
              </figure>
            </div>
          </div>
        </div>
      </section>

      {/* 7. BẢN TIN CANDLET — Tối giản, tinh tế, phản hồi ngay trên trang */}
      <section
        className="bg-brand-cream py-16 sm:py-22"
        data-purpose="newsletter-signup"
      >
        <div className="mx-auto max-w-2xl px-4 text-center sm:px-8">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-brand-terracotta">
            Bản tin Candlet
          </p>
          <h2 className="mt-3 font-serif-display text-3xl font-normal leading-tight text-brand-charcoal sm:text-5xl">
            Nhận tin về những mẻ hương mới theo mùa
          </h2>
          <p className="mt-3 text-sm leading-relaxed text-stone-600">
            Cập nhật bộ sưu tập giới hạn và ưu đãi dành riêng cho thành viên — cam kết không gửi thư
            rác.
          </p>

          {newsletterSubmitted ? (
            <div className="mt-8 rounded-2xl border border-brand-sand bg-white px-6 py-4 text-sm text-brand-burgundy">
              Cảm ơn bạn đã đăng ký. Candlet sẽ gửi thông tin bộ sưu tập mới đến email của bạn.
            </div>
          ) : (
            <form
              onSubmit={handleNewsletterSubmit}
              className="mx-auto mt-8 flex max-w-md items-center gap-3 border-b border-brand-charcoal/50 pb-2 focus-within:border-brand-burgundy"
              data-purpose="email-form"
            >
              <input
                type="email"
                required
                value={newsletterEmail}
                onChange={(e) => setNewsletterEmail(e.target.value)}
                placeholder="Nhập địa chỉ email của bạn"
                className="w-full border-none bg-transparent px-1 py-1.5 text-sm text-brand-charcoal placeholder:text-stone-400 focus:outline-none focus:ring-0"
              />
              <button
                type="submit"
                className="inline-flex shrink-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-brand-charcoal transition-colors hover:text-brand-burgundy cursor-pointer"
              >
                <span>Đăng ký</span>
                <i className="ph-bold ph-arrow-right text-xs" />
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
