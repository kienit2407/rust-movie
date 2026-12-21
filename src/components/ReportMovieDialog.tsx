import * as Dialog from "@radix-ui/react-dialog";
import type { ReactElement } from "react";
import { useApp } from "../context/AppContext";
import { buildFeedbackMailto, FEEDBACK_EMAIL, openExternalUrl, openFeedbackGmail } from "../services/tauriApi";
import { Button } from "./reui/watch-primitives";

export function ReportMovieDialog({ movieName, movieSlug, children }: {
  movieName: string;
  movieSlug: string;
  children: ReactElement;
}) {
  const { showToast } = useApp();
  const report = { movieName, movieSlug };
  const openDraft = async (gmail: boolean) => {
    try {
      if (gmail) await openFeedbackGmail(report);
      else await openExternalUrl(buildFeedbackMailto(report));
    } catch {
      showToast("Không mở được email. Bạn có thể sao chép địa chỉ để gửi thủ công.", "error");
    }
  };

  return <Dialog.Root>
    <Dialog.Trigger asChild>{children}</Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-[110] bg-black/65" />
      <Dialog.Content className="fixed left-1/2 top-1/2 z-[111] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-white/15 bg-[var(--bg-elevated)] p-4 text-white shadow-2xl sm:p-6">
        <div className="flex items-center justify-between gap-3">
          <Dialog.Title className="text-base font-bold">Báo lỗi phim</Dialog.Title>
          <Dialog.Close asChild><Button variant="secondary" className="px-3">Đóng</Button></Dialog.Close>
        </div>
        <Dialog.Description className="mt-2 text-sm text-white/80">
          Chọn cách gửi báo lỗi cho {movieName}. Gmail sẽ mở ở tab hoặc trình duyệt khác. Chưa có email nào được gửi.
        </Dialog.Description>
        <p className="mt-2 break-all text-sm text-white" data-selectable="true">{FEEDBACK_EMAIL}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="default" className="px-3" onClick={() => void openDraft(true)}>Mở Gmail</Button>
          <Button variant="secondary" className="px-3" onClick={() => void openDraft(false)}>Mở ứng dụng Mail</Button>
          <Button variant="secondary" className="px-3" onClick={async () => {
            try {
              await navigator.clipboard.writeText(FEEDBACK_EMAIL);
              showToast("Đã sao chép địa chỉ email.");
            } catch {
              showToast("Không sao chép được. Hãy chọn và sao chép địa chỉ ở trên.", "error");
            }
          }}>Sao chép email</Button>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}
