import { MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { fetchGiphy, isGiphyConfigured, type GiphyResult } from "../utils/giphy";
import "../styles/gif-picker.css";

export { isGiphyConfigured } from "../utils/giphy";

export function GifPicker({ onPick, onClose, initialQuery = "" }: {
  onPick: (url: string) => void; onClose: () => void; initialQuery?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const search = useRef<HTMLInputElement>(null);
  const title = useId();
  const [query, setQuery] = useState(initialQuery);
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    query: string; retry: number; items: GiphyResult[]; failed: boolean;
  } | null>(null);
  const current = result?.query === query && result.retry === retry ? result : null;
  const [reduce, setReduce] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduce(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const previous = document.activeElement;
    dialog.showModal();
    search.current?.focus();
    return () => {
      dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    if (!isGiphyConfigured) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const items = await fetchGiphy(query.trim(), controller.signal);
        if (!controller.signal.aborted) setResult({ query, retry, items, failed: false });
      } catch {
        if (!controller.signal.aborted) setResult({ query, retry, items: [], failed: true });
      }
    }, query && !retry ? 320 : 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry]);

  return createPortal(
    <dialog ref={ref} className="gif-picker" aria-labelledby={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.nativeEvent.isComposing) {
          event.preventDefault();
          onClose();
        }
      }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div className="gif-picker__body">
        <div className="gif-picker__header">
          <h2 id={title}>Chọn ảnh GIF</h2>
          <button type="button" className="gif-picker__close" onClick={onClose} aria-label="Đóng trình chọn GIF">
            <XIcon size={20} weight="bold" aria-hidden />
          </button>
        </div>
        {isGiphyConfigured ? <>
          <label className="gif-picker__search">
            <MagnifyingGlassIcon size={18} aria-hidden />
            <input ref={search} type="search" value={query} maxLength={50}
              placeholder="Tìm meme, cảm xúc…" aria-label="Tìm GIF trên GIPHY"
              onChange={(event) => { setQuery(event.target.value); setRetry(0); }} />
          </label>
          <div className="gif-picker__results" aria-busy={!current}>
            {!current ? <p role="status">Đang tìm GIF…</p>
              : current.failed ? <p role="status">Không tải được GIF. <button type="button" className="gif-picker__retry" onClick={() => setRetry((n) => n + 1)}>Thử lại</button></p>
              : !current.items.length ? <p role="status">Không tìm thấy GIF.</p>
              : <ul className="gif-picker__grid">{current.items.map((item) => {
                  const preview = reduce ? item.still : item.url;
                  return <li key={item.id}>
                    <button type="button" className="gif-picker__tile" title={item.label}
                      aria-label={`Chọn GIF: ${item.label}`} onClick={() => onPick(item.url)}>
                      {preview ? <img src={preview} loading="lazy" decoding="async" referrerPolicy="no-referrer" alt="" /> : <span>{item.label}</span>}
                    </button>
                  </li>;
                })}</ul>}
          </div>
        </> : <p role="status">Tìm GIF chưa được bật trên bản này.</p>}
        <footer className="gif-picker__credit">
          <img src={`${import.meta.env.BASE_URL}powered-by-giphy.png`} alt="Powered by GIPHY" />
        </footer>
      </div>
    </dialog>,
    document.body,
  );
}
