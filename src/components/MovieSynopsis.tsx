import * as Dialog from "@radix-ui/react-dialog";
import { useLayoutEffect, useRef, useState } from "react";
import { Button } from "./reui/watch-primitives";
import "../styles/movie-synopsis.css";

export function MovieSynopsis({ content, title }: { content: string; title: string }) {
  const previewRef = useRef<HTMLParagraphElement>(null);
  const [truncated, setTruncated] = useState(false);

  useLayoutEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    let active = true;
    const measure = () => {
      if (!active) return;
      const overflow = preview.scrollHeight - preview.clientHeight > 1;
      setTruncated((current) => current === overflow ? current : overflow);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(preview);
    void document.fonts?.ready.then(measure);
    return () => { active = false; observer.disconnect(); };
  }, [content]);

  return (
    <Dialog.Root>
      <div className="mt-6 min-w-0 max-w-2xl">
        <p ref={previewRef} data-selectable="true" data-movie-synopsis
          className="line-clamp-4 whitespace-pre-line break-words text-sm leading-relaxed text-[var(--text-secondary)]">
          {content}
        </p>
        {truncated && (
          <Dialog.Trigger asChild>
            <Button className="movie-synopsis-trigger mt-1 px-3 text-sm font-semibold">Xem thêm</Button>
          </Dialog.Trigger>
        )}
      </div>
      <Dialog.Portal>
        <Dialog.Overlay className="movie-synopsis-overlay fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm" />
        <Dialog.Content data-christmas-card="synopsis" aria-describedby={undefined}
          className="movie-synopsis-popup fixed left-1/2 top-1/2 z-[71] flex w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border border-white/15 bg-[#19171b] p-4 text-white shadow-2xl sm:p-6">
          <div className="flex shrink-0 items-start justify-between gap-3">
            <div className="min-w-0">
              <Dialog.Title className="text-base font-bold sm:text-lg">Nội dung phim</Dialog.Title>
              <p className="mt-1 truncate text-sm text-white/70" title={title}>{title}</p>
            </div>
            <Dialog.Close asChild>
              <Button variant="secondary" className="px-3">Đóng</Button>
            </Dialog.Close>
          </div>
          <div role="region" aria-label="Mô tả đầy đủ" tabIndex={0} data-selectable="true"
            className="mt-3 min-h-0 overflow-y-auto overscroll-contain whitespace-pre-line break-words rounded-sm pr-2 text-sm leading-relaxed text-white/85 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:mt-4">
            {content}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
