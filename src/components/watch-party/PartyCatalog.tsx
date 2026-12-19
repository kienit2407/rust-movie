import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import CrabLoading from "../CrabLoading";
import { GlassSelect } from "../GlassSelect";
import { Button, Input } from "../reui/watch-primitives";
import { ArrowLeftIcon, FilmSlateIcon, MagnifyingGlassIcon, XIcon } from "@phosphor-icons/react";
import { getMovieDetail, searchMovies } from "../../services/tauriApi";
import type { MovieDetail, MovieSummary } from "../../types/movie";
import { validPartyMedia } from "./PartyScreen";

export type PartyMovieChoice = { source: number; episode: number; label: string; slug: string };

export function episodeKey(slug: string, idx: number) { return slug || `index-${idx}`; }

export function partyMovieChoices(movie: MovieDetail | null): PartyMovieChoice[] {
  return movie?.episodes.flatMap((server, source) => server.serverData.flatMap((episode, index) =>
    validPartyMedia(episode.linkM3u8)
      ? [{ source, episode: index, label: `${episode.name} · ${server.serverName.replace(/^\[|\]$/g, "")}`, slug: episodeKey(episode.slug, index) }]
      : [])) ?? [];
}

type CatalogFilm = { slug: string; name: string; posterUrl?: string; originName?: string; year?: number | null };

export function PartyCatalog({ onDismiss, onChoose, confirmLabel = "Chọn phim này", browseReason, fixedMovie, current }: {
  onDismiss: () => void;
  onChoose?: (movie: MovieDetail, choice: PartyMovieChoice) => void | Promise<void>;
  confirmLabel?: string;
  browseReason?: string;
  fixedMovie?: CatalogFilm;
  current?: { sourceKey: string; episodeSlug: string };
}) {
  const [open, setOpen] = useState(true);
  const [layer, setLayer] = useState<HTMLDivElement | null>(null);
  const returnFocus = useRef<Element | null>(document.activeElement);
  const reduce = useReducedMotion();
  const field = useRef<HTMLInputElement>(null);
  const titlePart = useRef<HTMLHeadingElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieSummary[]>([]);
  const [lastQuery, setLastQuery] = useState("");
  const [searchError, setSearchError] = useState(false);
  const [target, setTarget] = useState<CatalogFilm | null>(fixedMovie ?? null);
  const [resolved, setResolved] = useState<MovieDetail | null>(null);
  const [selected, setSelected] = useState("");
  const [loadError, setLoadError] = useState("");
  const [pending, setPending] = useState(false);

  const keyword = query.trim();
  useEffect(() => {
    if (keyword.length < 2) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const { items } = await searchMovies(keyword, { page: 1, limit: 14 });
        if (active) { setResults(items.slice(0, 14)); setSearchError(false); }
      } catch { if (active) { setResults([]); setSearchError(true); } }
      finally { if (active) setLastQuery(keyword); }
    }, 230);
    return () => { active = false; window.clearTimeout(timer); };
  }, [keyword]);

  useEffect(() => {
    if (!target) return;
    let active = true;
    void getMovieDetail(target.slug).then((full) => {
      if (!active) return;
      setResolved(full);
      const options = partyMovieChoices(full);
      const first = options.find(({ source, slug }) => String(source) === current?.sourceKey && slug === current.episodeSlug) ?? options[0];
      setSelected(first ? `${first.source}:${first.episode}` : "");
    }).catch(() => { if (active) setLoadError("Không tải được thông tin phim. Anh thử chọn lại nhé."); });
    return () => { active = false; };
  }, [target, current?.episodeSlug, current?.sourceKey]);

  useEffect(() => { if (target) titlePart.current?.focus(); }, [target]);

  const entries = partyMovieChoices(resolved);
  const choice = entries.find(({ source, episode }) => `${source}:${episode}` === selected);
  const film = resolved ?? target;
  function back() {
    setTarget(null);
    setResolved(null);
    setLoadError("");
    window.requestAnimationFrame(() => field.current?.focus());
  }
  async function commit() {
    if (!resolved || !choice || pending || !onChoose) return;
    setPending(true);
    setLoadError("");
    try { await onChoose(resolved, choice); setOpen(false); }
    catch (error) { setLoadError(error instanceof Error ? error.message : "Không chọn được phim. Anh thử lại nhé."); }
    finally { setPending(false); }
  }

  return <Dialog.Root open={open} onOpenChange={(next) => { if (!pending) setOpen(next); }}>
    <Dialog.Portal forceMount>
      <AnimatePresence onExitComplete={onDismiss}>
        {open && <div className="party-catalog-layer">
          <Dialog.Overlay forceMount asChild>
            <motion.div className="party-catalog-dim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              transition={{ duration: reduce ? 0 : 0.2 }} />
          </Dialog.Overlay>
          <Dialog.Content className="party-catalog" forceMount
            onEscapeKeyDown={(event) => {
              if (pending || layer?.parentElement?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"]')) event.preventDefault();
            }}
            onOpenAutoFocus={(event) => {
              event.preventDefault();
              (field.current ?? titlePart.current)?.focus({ preventScroll: true });
            }}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (returnFocus.current instanceof HTMLElement && returnFocus.current.isConnected) returnFocus.current.focus({ preventScroll: true });
            }}>
            <motion.article className="party-catalog-panel"
              initial={reduce ? false : { opacity: 0, y: 12, scale: .97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 9, scale: .98 }}
              transition={{ duration: reduce ? 0 : .23, ease: [0.2, .78, .2, 1] }}>
              <header><div><span><FilmSlateIcon size={17} aria-hidden /> Kho RustMovie</span>
                <Dialog.Title>{fixedMovie ? "Cài đặt tập và nguồn phát" : "Tìm phim trong kho RustMovie"}</Dialog.Title></div>
                <Dialog.Close asChild><Button variant="secondary" size="icon" className="party-catalog-icon" aria-label="Đóng tìm phim" disabled={pending}><XIcon size={21} aria-hidden /></Button></Dialog.Close>
              </header>
              <Dialog.Description className="sr-only">Chọn phim, tập và nguồn phát từ danh mục RustMovie.</Dialog.Description>
              {!target ? <div className="party-catalog-content">
                <label className="party-catalog-field"><MagnifyingGlassIcon size={20} aria-hidden />
                  <Input ref={field} type="search" aria-label="Tên phim hoặc tên gốc" value={query} autoComplete="off" maxLength={100}
                    placeholder="Nhập tên phim hoặc tên gốc…" onChange={(event) => setQuery(event.target.value)} />
                  {query && <Button variant="ghost" size="icon" className="party-catalog-clear" aria-label="Xóa từ khóa"
                    onClick={() => { setQuery(""); field.current?.focus(); }}><XIcon size={15} aria-hidden /></Button>}
                </label>
                {keyword.length < 2 ? <div className="party-catalog-state"><MagnifyingGlassIcon size={22} aria-hidden /><p>Gõ ít nhất hai ký tự để tìm trong kho phim.</p></div>
                  : lastQuery !== keyword ? <div className="party-catalog-state"><CrabLoading label="Đang tìm phim…" /></div>
                    : searchError ? <div role="alert" className="party-catalog-state"><FilmSlateIcon size={24} aria-hidden /><p>Không tải được danh mục phim. Anh thử lại nhé.</p></div>
                      : results.length === 0 ? <div className="party-catalog-state" role="status"><FilmSlateIcon size={24} aria-hidden /><p>Không tìm thấy phim “{keyword}”.</p></div>
                        : <motion.ul className="party-catalog-results" key={lastQuery}
                            initial={reduce ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }}>
                            {results.map((item) => <li key={item.slug}>
                              <Button variant="secondary" onClick={() => { setResolved(null); setLoadError(""); setTarget(item); }}>
                                {validPartyMedia(item.posterUrl) ? <img src={item.posterUrl} alt="" loading="lazy" /> : <FilmSlateIcon size={28} aria-hidden />}
                                <span><strong>{item.name}</strong><small>{[item.originName, item.year].filter(Boolean).join(" · ")}</small></span>
                              </Button>
                            </li>)}
                          </motion.ul>}
              </div> : <div className="party-catalog-content">
                {!fixedMovie && <Button variant="secondary" className="party-catalog-back" disabled={pending} onClick={back}><ArrowLeftIcon size={17} aria-hidden /> Kết quả tìm kiếm</Button>}
                <div className="party-catalog-selection">
                  {validPartyMedia(film?.posterUrl) && <img src={film?.posterUrl} alt="" />}
                  <div><h3 ref={titlePart} tabIndex={-1}>{film?.name}</h3><p>{[film?.originName, film?.year].filter(Boolean).join(" · ")}</p></div>
                </div>
                {loadError && <p role="alert" className="party-error">{loadError}</p>}
                {!resolved && !loadError ? <div className="party-catalog-state"><CrabLoading label="Đang tìm nguồn phim…" /></div>
                  : entries.length > 0 ? <>
                    <div className="party-catalog-choice">Tập và nguồn phát
                      <GlassSelect value={selected} onChange={setSelected} ariaLabel="Tập và nguồn phát" disabled={pending}
                        options={entries.map(({ source, episode, label }) => ({ value: `${source}:${episode}`, label }))}
                        className="party-library-select" portalContainer={layer} />
                    </div>
                    {onChoose ? <Button variant="default" className="party-catalog-confirm" disabled={!choice || pending} onClick={() => void commit()}>
                      {pending ? "Đang chọn…" : confirmLabel}
                    </Button> : <p className="party-catalog-hint">{browseReason}</p>}
                  </> : resolved && <div className="party-catalog-state"><FilmSlateIcon size={24} aria-hidden /><p>Phim này chưa có nguồn phát trực tiếp hỗ trợ xem chung.</p></div>}
              </div>}
            </motion.article>
            <div ref={setLayer} />
          </Dialog.Content>
        </div>}
      </AnimatePresence>
    </Dialog.Portal>
  </Dialog.Root>;
}
