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
      className="liquid-glass-pill inline-flex size-11 shrink-0 md:[@media(pointer:fine)]:size-9 items-center justify-center rounded-full text-[var(--text-secondary)] transition hover:text-white"
    >
      <ChevronLeft className="size-4 md:size-5" />
    </button>
  );
}