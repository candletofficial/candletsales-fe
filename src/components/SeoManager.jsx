import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { applySeo, DEFAULT_SOCIAL_IMAGE, SITE_ORIGIN } from '../utils/seo';

const DEFAULT_DESCRIPTION = 'Candlet mang đến nến thơm thủ công từ sáp thực vật và tinh dầu tuyển chọn, giúp không gian sống trở nên ấm áp và thư thái.';

const PUBLIC_ROUTES = {
  '/': {
    title: 'Nến Thơm Thủ Công Cao Cấp | Candlet Shop',
    description: 'Khám phá nến thơm thủ công Candlet từ sáp thực vật, tinh dầu tuyển chọn và những bộ sưu tập mùi hương dành cho không gian sống.',
    structuredData: [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${SITE_ORIGIN}/#organization`,
        name: 'Candlet',
        url: SITE_ORIGIN,
        logo: `${SITE_ORIGIN}/brand-logo.png`,
        email: 'candlet.official@gmail.com',
        telephone: '+84328624761',
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        '@id': `${SITE_ORIGIN}/#website`,
        name: 'Candlet Shop',
        url: SITE_ORIGIN,
        inLanguage: 'vi-VN',
        publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      },
    ],
  },
  '/shop': {
    title: 'Cửa Hàng Nến Thơm Thủ Công | Candlet Shop',
    description: 'Mua nến thơm thủ công Candlet với nhiều mùi hương, kiểu cốc và lựa chọn quà tặng. Giao hàng toàn quốc, tư vấn mùi hương tận tâm.',
  },
  '/guide': {
    title: 'Cẩm Nang Sử Dụng và Chăm Sóc Nến Thơm | Candlet',
    description: 'Hướng dẫn đốt nến thơm đúng cách, cắt bấc, xử lý sáp và bảo quản nến để hương thơm lan tỏa tốt và an toàn hơn.',
  },
  '/cam-nang': {
    title: 'Cẩm Nang Sử Dụng và Chăm Sóc Nến Thơm | Candlet',
    description: 'Hướng dẫn đốt nến thơm đúng cách, cắt bấc, xử lý sáp và bảo quản nến để hương thơm lan tỏa tốt và an toàn hơn.',
    canonicalPath: '/guide',
  },
  '/stories': {
    title: 'Câu Chuyện Mùi Hương và Nghệ Thuật Nến | Candlet',
    description: 'Đọc những câu chuyện về mùi hương, cảm xúc, không gian sống và hành trình làm nến thủ công tại Candlet.',
  },
  '/about': {
    title: 'Câu Chuyện Mùi Hương và Nghệ Thuật Nến | Candlet',
    description: 'Đọc những câu chuyện về mùi hương, cảm xúc, không gian sống và hành trình làm nến thủ công tại Candlet.',
    canonicalPath: '/stories',
  },
  '/custom-candles': {
    title: 'Nến Custom và Quà Tặng Doanh Nghiệp | Candlet',
    description: 'Đặt nến thơm custom, quà tặng doanh nghiệp và quà sự kiện theo mùi hương, cốc, nắp, nhãn và bao bì riêng tại Candlet.',
  },
  '/sunflower-wax': {
    title: 'Báo Giá Sỉ Sáp Thơm Treo Phòng Sunflower | Candlet',
    description: 'Bảng giá sỉ sáp thơm treo phòng Sunflower từ 15.000đ/chiếc, quy cách đóng gói và đặt hàng cá nhân hóa theo yêu cầu tại Candlet.',
  },
  '/flower-candles': {
    title: 'Báo Giá Nến Thơm Tạo Hình Hoa | Candlet',
    description: 'Danh mục 5 mẫu nến thơm tạo hình hoa (Mẫu đơn, Tulip, Hoa cúc, Hoa hồng) kèm bảng giá bán lẻ và bán sỉ từ 10 bông tại Candlet.',
  },
  '/privacy-policy': {
    title: 'Chính Sách Quyền Riêng Tư | Candlet Shop',
    description: 'Chính sách thu thập, sử dụng, lưu trữ và bảo vệ thông tin cá nhân của khách hàng tại Candlet Shop.',
  },
  '/copyright-ownership': {
    title: 'Tuyên Bố Quyền Sở Hữu và Quyền Tác Giả | Candlet',
    description: 'Thông tin về quyền sở hữu thương hiệu, hình ảnh, nội dung và tài sản trí tuệ được công bố trên Candlet Shop.',
  },
};

const NOINDEX_PREFIXES = [
  '/admin', '/cart', '/checkout', '/payment/', '/order-success/', '/orders', '/order-lookup',
  '/s/', '/theo-doi-don/', '/profile', '/wishlist', '/login', '/register', '/mockup/',
];

const breadcrumbData = (name, path) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Trang chủ', item: SITE_ORIGIN },
    { '@type': 'ListItem', position: 2, name, item: `${SITE_ORIGIN}${path}` },
  ],
});

export default function SeoManager() {
  const { pathname } = useLocation();

  useEffect(() => {
    if (NOINDEX_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))) {
      applySeo({
        title: 'Candlet Shop',
        description: DEFAULT_DESCRIPTION,
        path: pathname,
        robots: 'noindex, nofollow, noarchive',
      });
      return;
    }

    if (pathname.startsWith('/product/')) {
      applySeo({
        title: 'Chi Tiết Nến Thơm | Candlet Shop',
        description: DEFAULT_DESCRIPTION,
        path: pathname,
        type: 'product',
      });
      return;
    }

    if (pathname.startsWith('/stories/')) {
      applySeo({
        title: 'Câu Chuyện Mùi Hương | Candlet',
        description: 'Khám phá câu chuyện về nến thơm, mùi hương và những khoảnh khắc sống chậm cùng Candlet.',
        path: pathname,
        type: 'article',
      });
      return;
    }

    const route = PUBLIC_ROUTES[pathname];
    if (!route) {
      applySeo({
        title: 'Không Tìm Thấy Trang | Candlet Shop',
        description: DEFAULT_DESCRIPTION,
        path: pathname,
        canonicalPath: '/',
        robots: 'noindex, follow',
      });
      return;
    }
    const canonicalPath = route.canonicalPath || pathname;
    const structuredData = route.structuredData || (pathname === '/'
      ? []
      : [breadcrumbData(route.title.split('|')[0].trim(), canonicalPath)]);
    applySeo({
      ...route,
      path: pathname,
      canonicalPath,
      image: DEFAULT_SOCIAL_IMAGE,
      structuredData,
    });
  }, [pathname]);

  return null;
}
