import { ChevronLeft } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

/**
 * Nút "Quay lại" chỉ hiện trên mobile (md:hidden) cho các trang không có
 * navbar desktop — giúp người dùng điều hướng quay lại mà không cần phím
 * back của trình duyệt. Nếu không có lịch sử (mở thẳng link), không hiện.
 */
export function MobileBackButton() {
  const navigate = useNavigate();
  if (typeof window !== 'undefined' && window.history.length <= 1) return null;
  return (
    <button
      type="button"
      onClick={() => navigate(-1)}
      aria-label="Quay lại"
      title="Quay lại"
      className="liquid-glass-pill inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:text-white"
    >
      <ChevronLeft className="h-5 w-5" />
    </button>
  );
}