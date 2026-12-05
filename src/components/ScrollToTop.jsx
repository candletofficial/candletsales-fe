import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * Component tự động cuộn lên đầu trang mỗi khi chuyển route.
 */
export default function ScrollToTop() {
  const { pathname, search, hash } = useLocation();

  useEffect(() => {
    // Nếu URL có hash (ví dụ: #reviews, #details), cuộn mượt đến thẻ đó
    if (hash) {
      const targetId = hash.replace('#', '');
      const element = document.getElementById(targetId);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }

    // 1. Cuộn window & document lên đỉnh đầu trang ngay lập tức
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: 'instant',
    });

    if (document.documentElement) {
      document.documentElement.scrollTop = 0;
    }
    if (document.body) {
      document.body.scrollTop = 0;
    }

    // 2. Cuộn vùng chứa nội dung của trang Admin (.main-content) nếu có
    const adminMain = document.querySelector('.main-content');
    if (adminMain) {
      adminMain.scrollTop = 0;
    }

    // 3. Sử dụng requestAnimationFrame dự phòng trường hợp trang render bất đồng bộ
    const rafId = requestAnimationFrame(() => {
      window.scrollTo(0, 0);
      if (adminMain) adminMain.scrollTop = 0;
    });

    return () => cancelAnimationFrame(rafId);
  }, [pathname, search, hash]);

  return null;
}
