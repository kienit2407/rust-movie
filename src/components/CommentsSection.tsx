import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import {
  CaretDownIcon, CaretUpIcon, ChatCircleIcon, FlagIcon, PaperPlaneTiltIcon, SmileyStickerIcon, ThumbsUpIcon, TrashIcon, XIcon,
} from "./Icon";
import { useReducedMotion } from "motion/react";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import {
  deleteComment, fetchCommentPage, isSupabaseConfigured, postComment, reportComment,
  subscribeMovieComments, setCommentLiked, type CommentPage, type ThreadComment,
} from "../services/supabaseService";
import { flattenCommentThread, type ThreadRow } from "../utils/commentThreads";
import { getTrustedCommentGifUrl } from "../utils/commentGif";
import { suggestCommentGif } from "../utils/commentGifSuggestion";
import { GifPicker } from "./GifPicker";
import { fetchGiphy, isGiphyConfigured, type GiphyResult } from "../utils/giphy";
import { EmptyState, ErrorState } from "./StateViews";
import "../styles/comment-threads.css";

const blank: CommentPage = { items: [], hasMore: false };
const ROOT = "";
type Target = { userId: string; commentId: string; name: string };
type ThreadState = { opened: boolean; page?: CommentPage; target?: Target };

const authorName = (comment: ThreadComment) => comment.author?.displayName?.trim() || comment.author?.username?.trim() || "Khách";
const asTarget = (comment: ThreadComment) => ({ userId: comment.userId, commentId: comment.id, name: authorName(comment) });

function withCommentLike(comment: ThreadComment, liked: boolean): ThreadComment {
  if (liked === Boolean(comment.viewerLiked)) return comment;
  return { ...comment, viewerLiked: liked, likeCount: Math.max(0, comment.likeCount + (liked ? 1 : -1)) };
}

function mergeComments(before: ThreadComment[], incoming: ThreadComment[], ascending: boolean) {
  const byId = new Map(before.map((comment) => [comment.id, comment]));
  for (const comment of incoming) byId.set(comment.id, comment);
  return [...byId.values()].sort((a, b) => (
    (Date.parse(a.createdAt) - Date.parse(b.createdAt) || a.id.localeCompare(b.id)) * (ascending ? 1 : -1)
  ));
}

type VisibleBranch = ThreadRow<ThreadComment> & { children: VisibleBranch[] };

function visibleBranches(rootId: string, rows: readonly ThreadComment[]): VisibleBranch[] {
  const result: VisibleBranch[] = [];
  const ancestors: VisibleBranch[] = [];
  for (const row of flattenCommentThread(rootId, rows)) {
    const branch: VisibleBranch = { ...row, children: [] };
    const parent = row.depth > 0 ? ancestors[row.depth - 1] : undefined;
    (parent?.children ?? result).push(branch);
    ancestors.length = row.depth;
    ancestors[row.depth] = branch;
  }
  return result;
}

function CommentAvatar({ name, src }: { name: string; src?: string | null }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const words = name.trim().split(/\s+/u).filter(Boolean);
  const initials = words.length > 1 ? words.slice(0, 2).map((word) => Array.from(word)[0]).join("") : Array.from(name).slice(0, 2).join("");
  return <span aria-hidden className="film-discussion-avatar">
    {src && src !== failedSrc ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />
      : initials.toLocaleUpperCase("vi")}
  </span>;
}

function CommentBody({ comment, missing }: { comment: ThreadComment; missing: boolean }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const textId = useId();
  const [expanded, setExpanded] = useState(false);
  const [truncated, setTruncated] = useState(false);
  useEffect(() => {
    const text = ref.current;
    if (!text || expanded) return;
    const measure = () => setTruncated(text.scrollHeight > text.clientHeight + 2);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    return () => observer.disconnect();
  }, [comment.content, expanded]);
  return <>
    {missing && <span className="film-discussion-target-note">Phản hồi cho bình luận không hiển thị trong phần đã tải</span>}
    <p id={textId} ref={ref} className="film-discussion-body" data-folded={!expanded} data-selectable="true">
      {comment.replyToAuthor?.displayName && <strong>@{comment.replyToAuthor.displayName} </strong>}
      {comment.content}
    </p>
    {(truncated || expanded) && <button type="button" className="film-discussion-action" aria-expanded={expanded} aria-controls={textId}
      onClick={() => setExpanded(!expanded)}>{expanded ? "Thu gọn nội dung" : "Đọc thêm"}</button>}
  </>;
}

function CommentGif({ url, preview = false }: { url: string; preview?: boolean }) {
  const reduceMotion = useReducedMotion();
  const [play, setPlay] = useState(false);
  const [failed, setFailed] = useState(false);
  if (failed) return <p className="film-discussion-gif-status">Không tải được GIF.</p>;
  if (reduceMotion && !play) return (
    <button className="film-discussion-action film-discussion-gif-toggle" type="button" onClick={() => setPlay(true)}>
      {preview ? "Xem trước GIF" : "Xem GIF"}
    </button>
  );
  return <img className="film-discussion-gif" src={url} loading={preview ? "eager" : "lazy"} decoding="async"
    referrerPolicy="no-referrer" alt={preview ? "GIF đã chọn" : "GIF đính kèm"} onError={() => setFailed(true)} />;
}

function InlineGifSuggestions({ label, query, onPick }: {
  label: string; query: string; onPick: (url: string) => void;
}) {
  const reduceMotion = useReducedMotion();
  const [items, setItems] = useState<GiphyResult[]>([]);
  useEffect(() => {
    const request = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchGiphy(query, request.signal, 4).then((results) => {
        if (!request.signal.aborted) setItems(results);
      }).catch(() => { /* Manual search stays available when suggestions fail. */ });
    }, 420);
    return () => {
      window.clearTimeout(timer);
      request.abort();
    };
  }, [query]);
  if (!items.length) return null;
  return <section className="film-discussion-inline-gifs" aria-label={`GIF gợi ý: ${label}`}>
    <div className="film-discussion-gif-strip">
      {items.map((item) => {
        const preview = reduceMotion ? item.still : item.url;
        return <button key={item.id} className="film-discussion-gif-thumb" type="button"
          aria-label={`Đính kèm GIF: ${item.label}`} title={item.label}
          onClick={() => onPick(item.url)}>
          {preview ? <img src={preview} alt="" decoding="async" referrerPolicy="no-referrer" /> : <span>{item.label}</span>}
        </button>;
      })}
    </div>
    <img className="film-discussion-inline-credit"
      src={`${import.meta.env.BASE_URL}powered-by-giphy.png`} alt="Powered by GIPHY" />
  </section>;
}

function Composer({ name, avatar, target, onCancel, onSubmit, label }: {
  name: string; avatar?: string | null; target?: Target; onCancel?: () => void;
  onSubmit: (text: string, gifUrl?: string) => Promise<boolean>; label: string;
}) {
  const [draft, setDraft] = useState("");
  const [attachment, setAttachment] = useState<string>();
  const [pickingGif, setPickingGif] = useState(false);
  const [posting, setPosting] = useState(false);
  const [submitError, setSubmitError] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const gifTrigger = useRef<HTMLButtonElement>(null);
  const inputId = useId();
  const hasDraft = Boolean(draft.trim() || attachment);
  const suggestion = isGiphyConfigured && !attachment && !posting ? suggestCommentGif(draft) : null;
  useEffect(() => { if (target) input.current?.focus(); }, [target]);
  const closePicker = () => {
    setPickingGif(false);
    requestAnimationFrame(() => gifTrigger.current?.focus({ preventScroll: true }));
  };
  async function send(event: FormEvent) {
    event.preventDefault();
    if (posting || pickingGif || !hasDraft) return;
    setPosting(true);
    setSubmitError(undefined);
    try {
      if (await onSubmit(draft.trim(), attachment)) {
        setDraft("");
        setAttachment(undefined);
      }
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Không gửi được bình luận. Anh thử lại nhé.");
    } finally { setPosting(false); }
  }
  return <>
    <form className="film-discussion-composer" data-reply={target ? "" : undefined}
      data-has-draft={hasDraft ? "" : undefined} onSubmit={(event) => void send(event)}>
      <CommentAvatar name={name} src={avatar} />
      <div>
        {target && <label htmlFor={inputId} className="film-discussion-reply-to">Đang trả lời <strong>@{target.name}</strong></label>}
        <div className="film-discussion-gif-row" data-christmas-input="line">
          <input ref={input} id={inputId} type="text" name={target ? "movie-reply" : "movie-comment"}
            autoComplete="off" enterKeyHint="send" aria-label={label} placeholder={label}
            value={draft} aria-describedby={submitError ? `${inputId}-error` : undefined}
            onChange={(event) => { setDraft(event.target.value); setSubmitError(undefined); }}
            onKeyDown={(event) => { if (event.key === "Enter" && event.nativeEvent.isComposing) event.preventDefault(); }} />
          <button ref={gifTrigger} className="film-discussion-action film-discussion-gif-trigger" type="button"
            aria-label={attachment ? "Đổi GIF" : "Thêm GIF"} title={attachment ? "Đổi GIF" : "Tìm GIF"}
            aria-haspopup="dialog" aria-expanded={pickingGif} onClick={() => setPickingGif(true)} disabled={posting}>
            <SmileyStickerIcon size={22} weight="duotone" aria-hidden />
          </button>
        </div>
        {suggestion && <InlineGifSuggestions key={suggestion.query} label={suggestion.label} query={suggestion.query}
          onPick={(url) => {
            setAttachment(url);
            setSubmitError(undefined);
            input.current?.focus({ preventScroll: true });
          }} />}
        {attachment && <div className="film-discussion-gif-preview">
          <CommentGif key={attachment} url={attachment} preview />
          <button className="film-discussion-action" type="button" onClick={() => { setAttachment(undefined); setSubmitError(undefined); }} disabled={posting}>Bỏ GIF</button>
        </div>}
        {submitError && <p className="film-discussion-submit-error" id={`${inputId}-error`} role="alert">{submitError}</p>}
        <div className="film-discussion-composer-actions">
          {target && <button type="button" className="film-discussion-action" onClick={onCancel}>Hủy</button>}
          <button type="submit" className="film-discussion-action film-discussion-submit" disabled={posting || !hasDraft}>
            <PaperPlaneTiltIcon size={15} aria-hidden />{posting ? "Đang gửi…" : target ? "Trả lời" : "Bình luận"}
          </button>
        </div>
      </div>
    </form>
    {pickingGif && <GifPicker onClose={closePicker} onPick={(url) => {
      const trusted = getTrustedCommentGifUrl(url);
      if (trusted) { setAttachment(trusted); setSubmitError(undefined); }
      closePicker();
    }} />}
  </>;
}

function CommentEntry({ comment, missing = false, own, savingLike, react, reply, remove, report }: {
  comment: ThreadComment; missing?: boolean; own: boolean; savingLike: boolean; react: () => void; reply: () => void;
  remove: () => void; report: () => void;
}) {
  const name = authorName(comment);
  const stamp = new Date(comment.createdAt);
  const gifUrl = getTrustedCommentGifUrl(comment.gifUrl);
  const validDate = !Number.isNaN(stamp.getTime());
  return <article className="film-discussion-entry" data-comment-id={comment.id}>
    <CommentAvatar name={name} src={comment.author?.avatarUrl} />
    <div className="film-discussion-copy">
      <header className="film-discussion-meta">
        <strong>{name}</strong>
        {validDate && <><span className="film-discussion-meta-dot" aria-hidden="true" />
          <time dateTime={comment.createdAt} title={stamp.toLocaleString("vi-VN")}>
            {stamp.toLocaleDateString("vi-VN", { day: "numeric", month: "short", ...(stamp.getFullYear() === new Date().getFullYear() ? {} : { year: "numeric" }) })}
          </time></>}
      </header>
      {(comment.content || comment.replyToAuthor || missing) && <CommentBody comment={comment} missing={missing} />}
      {gifUrl && <CommentGif key={gifUrl} url={gifUrl} />}
      <div className="film-discussion-actions">
        <button type="button" className="film-discussion-action" aria-label={comment.viewerLiked ? "Bỏ thích bình luận" : "Thích bình luận"}
          aria-pressed={!!comment.viewerLiked} aria-busy={savingLike || undefined} onClick={react}>
          <ThumbsUpIcon size={17} weight={comment.viewerLiked ? "fill" : "regular"} aria-hidden />
          {comment.likeCount > 0 && <span>{comment.likeCount}</span>}
        </button>
        <button type="button" className="film-discussion-action" onClick={reply}>Trả lời</button>
        <button type="button" className="film-discussion-action" aria-label={own ? "Xóa bình luận" : "Báo cáo bình luận"} onClick={own ? remove : report}>
          {own ? <TrashIcon size={16} aria-hidden /> : <FlagIcon size={16} aria-hidden />}
        </button>
      </div>
    </div>
  </article>;
}

function MovieThreads({ movieSlug, watchMobile = false, watchInactive = false }: { movieSlug: string; watchMobile?: boolean; watchInactive?: boolean }) {
  const { user, profile, setAuthModalOpen, showToast } = useApp();
  const { t } = useI18n();
  const [roots, setRoots] = useState<CommentPage>();
  const [threads, setThreads] = useState<Record<string, ThreadState>>({});
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, boolean>>({});
  const inFlight = useRef(new Set<string>());
  const reactions = useRef(new Set<string>());
  const [pendingLikes, setPendingLikes] = useState<Record<string, boolean>>({});
  const reactionRevision = useRef(0);
  const confirmedLikes = useRef(new Map<string, { liked: boolean; revision: number }>());
  const rootId = useId();
  const previewId = useId();
  const previewRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetBounds, setSheetBounds] = useState({ top: 0, height: 0 });
  const [sheetAccent, setSheetAccent] = useState<string>();
  const restoreScroll = useRef<{ layer: HTMLElement; top: number } | null>(null);
  const mobileContainerRef = useCallback((element: HTMLElement | null) => {
    setPortalTarget(element?.closest<HTMLElement>("[data-watch-layer]") ?? null);
  }, []);
  const alignAndOpen = () => {
    const layer = portalTarget;
    const player = layer?.querySelector<HTMLElement>(".watch-film-video");
    if (!layer || !player) return;
    restoreScroll.current = { layer, top: layer.scrollTop };
    const playerRect = player.getBoundingClientRect();
    const visibleTop = Math.max(layer.getBoundingClientRect().top, window.visualViewport?.offsetTop ?? 0);
    if (playerRect.top < visibleTop - 1) {
      layer.scrollTo({ top: Math.max(0, layer.scrollTop + playerRect.top - visibleTop), behavior: "instant" });
    }
    const theme = previewRef.current?.closest<HTMLElement>(".watch-film-theme");
    setSheetAccent(theme ? getComputedStyle(theme).getPropertyValue("--watch-film-accent").trim() : undefined);
    setSheetOpen(true);
  };
  const closeSheet = () => {
    const restore = restoreScroll.current;
    restoreScroll.current = null;
    setSheetOpen(false);
    if (restore?.layer.isConnected) restore.layer.scrollTo({ top: restore.top, behavior: "instant" });
    requestAnimationFrame(() => previewRef.current?.focus({ preventScroll: true }));
  };
  useEffect(() => {
    if (!watchMobile || watchInactive) { setSheetOpen(false); restoreScroll.current = null; }
  }, [watchMobile, watchInactive]);
  useLayoutEffect(() => {
    if (!watchMobile || watchInactive || !sheetOpen || !portalTarget) return;
    const player = portalTarget.querySelector<HTMLElement>(".watch-film-video");
    if (!player) return;
    const measure = () => {
      const viewport = window.visualViewport;
      const top = Math.max(0, player.getBoundingClientRect().bottom);
      const bottom = Math.min(window.innerHeight, (viewport?.offsetTop ?? 0) + (viewport?.height ?? window.innerHeight));
      setSheetBounds((before) => before.top === top && before.height === Math.max(0, bottom - top) ? before : { top, height: Math.max(0, bottom - top) });
    };
    const previousOverflow = portalTarget.style.overflowY;
    portalTarget.style.overflowY = "hidden";
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(player);
    observer.observe(portalTarget);
    portalTarget.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure, { passive: true });
    window.visualViewport?.addEventListener("resize", measure, { passive: true });
    window.visualViewport?.addEventListener("scroll", measure, { passive: true });
    const frame = requestAnimationFrame(() => { measure(); closeRef.current?.focus({ preventScroll: true }); });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      portalTarget.style.overflowY = previousOverflow;
      portalTarget.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("resize", measure);
      window.visualViewport?.removeEventListener("scroll", measure);
    };
  }, [watchMobile, watchInactive, sheetOpen, portalTarget]);
  const name = profile?.displayName || user?.displayName || "Bạn";
  const avatar = profile?.avatarUrl || user?.avatarUrl;

  const load = useCallback(async (id: string, cursor?: ThreadComment, background = false) => {
    if (inFlight.current.has(id)) return;
    inFlight.current.add(id);
    const started = reactionRevision.current;
    if (!background) { setPending((prev) => ({ ...prev, [id]: true })); setErrors((prev) => ({ ...prev, [id]: false })); }
    try {
      const page = await fetchCommentPage(movieSlug, { rootId: id || undefined, cursor, viewerId: user?.id });
      // A refresh already in flight when a like was saved can still return old counts.
      const next = { ...page, items: page.items.map((row) => {
        const saved = confirmedLikes.current.get(row.id);
        return saved && saved.revision > started ? withCommentLike(row, saved.liked) : row;
      }) };
      if (!id) {
        setRoots((prev) => prev && (cursor || background)
          ? { items: mergeComments(prev.items, next.items, false), hasMore: background ? prev.hasMore : next.hasMore, cursor: background ? prev.cursor : next.cursor, total: next.total ?? prev.total }
          : next);
      } else {
        setThreads((prev) => {
          const state = prev[id] ?? { opened: false };
          return { ...prev, [id]: { ...state, page: state.page && (cursor || background)
            ? { items: mergeComments(state.page.items, next.items, true), hasMore: background && !cursor ? state.page.hasMore : next.hasMore, cursor: background && !cursor ? state.page.cursor : next.cursor ?? state.page.cursor }
            : next } };
        });
      }
    } catch { if (!background) setErrors((prev) => ({ ...prev, [id]: true })); }
    finally { inFlight.current.delete(id); if (!background) setPending((prev) => ({ ...prev, [id]: false })); }
  }, [movieSlug, user?.id]);

  useEffect(() => { if (isSupabaseConfigured) void load(ROOT); }, [load]);

  const threadRef = useRef(threads);
  threadRef.current = threads;
  const updateRows = useCallback((update: (items: ThreadComment[]) => ThreadComment[]) => {
    setRoots((value) => value && { ...value, items: update(value.items) });
    setThreads((value) => Object.fromEntries(Object.entries(value).map(([id, thread]) => [id, { ...thread,
      page: thread.page && { ...thread.page, items: update(thread.page.items) },
    }])));
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return;
    const refreshing = new Set<string>();
    let timer: ReturnType<typeof setTimeout>;
    const unsubscribe = subscribeMovieComments(movieSlug, ({ parentId, id, deleted, eventType }) => {
      if (deleted && id) updateRows((rows) => rows.filter((row) => row.id !== id));
      if (parentId && threadRef.current[parentId]?.opened) refreshing.add(parentId);
      refreshing.add(ROOT);
      clearTimeout(timer);
      timer = setTimeout(() => {
        for (const id of refreshing) {
          if (!id) { void load(id, undefined, true); continue; }
          const page = threadRef.current[id]?.page;
          void load(id, eventType === "INSERT" && page && !page.hasMore ? page.cursor : undefined, true);
        }
        refreshing.clear();
      }, 180);
    });
    return () => { clearTimeout(timer); unsubscribe(); };
  }, [movieSlug, load, updateRows]);

  if (!isSupabaseConfigured && !watchMobile) return (
    <section className="film-discussion film-discussion-offline">
      <ChatCircleIcon size={24} aria-hidden />
      <p>{t("comments.disabledNotice")}</p>
    </section>
  );

  const open = (comment: ThreadComment, target?: Target) => {
    const id = comment.id;
    const state = threads[id];
    const opened = target ? true : !state?.opened;
    setThreads((prev) => ({ ...prev, [id]: { ...prev[id], opened, target: opened ? (target ?? state?.target) : undefined } }));
    if (opened && !state?.page && comment.replyCount > 0) void load(id);
  };
  const reply = (root: ThreadComment, target: ThreadComment) => {
    if (!user) { setAuthModalOpen(true); return; }
    open(root, asTarget(target));
  };
  const act = async (kind: "like" | "delete" | "report", comment: ThreadComment) => {
    if (!user) { setAuthModalOpen(true); return; }
    if (kind === "like" && reactions.current.has(comment.id)) return;
    try {
      if (kind === "like") {
        const liked = !comment.viewerLiked;
        reactions.current.add(comment.id);
        setPendingLikes((prev) => ({ ...prev, [comment.id]: liked }));
        await setCommentLiked(comment.id, user.id, liked);
        confirmedLikes.current.set(comment.id, { liked, revision: ++reactionRevision.current });
        updateRows((rows) => rows.map((row) => row.id === comment.id ? withCommentLike(row, liked) : row));
      } else if (kind === "delete") {
        if (!await deleteComment(comment.id)) throw new Error("Không xoá được bình luận.");
        if (!comment.parentCommentId) {
          setRoots((prev) => prev && { ...prev, items: prev.items.filter((row) => row.id !== comment.id),
            total: prev.total === undefined ? undefined : Math.max(0, prev.total - (prev.items.some((row) => row.id === comment.id) ? 1 : 0)) });
          setThreads((prev) => { const next = { ...prev }; delete next[comment.id]; return next; });
        } else {
          updateRows((rows) => rows.filter((row) => row.id !== comment.id));
          setRoots((prev) => prev && { ...prev, items: prev.items.map((row) => row.id === comment.parentCommentId
          ? { ...row, replyCount: Math.max(0, row.replyCount - 1) } : row) });
        }
        showToast("Đã xoá bình luận.");
      } else {
        if (!await reportComment(comment.id, user.id, "report")) throw new Error("Không gửi được báo cáo.");
        showToast("Đã báo cáo bình luận.");
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Không thể thực hiện thao tác.", "error");
    } finally {
      if (kind === "like") {
        reactions.current.delete(comment.id);
        setPendingLikes((prev) => {
          const next = { ...prev };
          delete next[comment.id];
          return next;
        });
      }
    }
  };
  const publish = async (text: string, id?: string, target?: Target, gifUrl?: string) => {
    if (!user) throw new Error("Phiên đăng nhập đã hết. Vui lòng đăng nhập lại.");
    const added = await postComment(movieSlug, user.id, text, id ?? null, target, gifUrl);
    if (!added) throw new Error("Không gửi được bình luận. Vui lòng thử lại.");
    const row = { ...added, author: added.author ?? { id: user.id, displayName: name, username: null, avatarUrl: avatar ?? null } };
    if (id) {
      setThreads((prev) => {
        const state = prev[id] ?? { opened: true };
        const current = state.page ?? blank;
        return { ...prev, [id]: { ...state, target: undefined, page: { ...current, items: mergeComments(current.items, [row], true) } } };
      });
      setRoots((prev) => prev && { ...prev, items: prev.items.map((item) => item.id === id ? { ...item, replyCount: item.replyCount + 1 } : item) });
    } else {
      setRoots((prev) => ({ ...(prev ?? blank), items: mergeComments(prev?.items ?? [], [row], false),
        total: prev?.total === undefined ? undefined : prev.total + (prev.items.some((item) => item.id === row.id) ? 0 : 1) }));
    }
    showToast(id ? "Đã gửi trả lời." : "Đã gửi bình luận.");
    return true;
  };

  const entry = (comment: ThreadComment, root: ThreadComment, missing = false) => <CommentEntry
    comment={pendingLikes[comment.id] === undefined ? comment : withCommentLike(comment, pendingLikes[comment.id])}
    missing={missing} own={user?.id === comment.userId} savingLike={pendingLikes[comment.id] !== undefined}
    react={() => void act("like", comment)} reply={() => reply(root, comment)}
    remove={() => void act("delete", comment)} report={() => void act("report", comment)} />;

  const renderBranches = (branches: VisibleBranch[], root: ThreadComment) => (
    <ol className="film-discussion-replies">
      {branches.map(({ comment, depth, missingTarget, children }) => (
        <li key={comment.id} data-depth={depth} data-has-children={children.length > 0 || undefined}>
          {entry(comment, root, missingTarget)}
          {children.length > 0 && renderBranches(children, root)}
        </li>
      ))}
    </ol>
  );

  const countLabel = roots ? (roots.total ?? roots.items.length).toLocaleString("vi-VN") + (roots.total === undefined && roots.hasMore ? "+" : "") : "";
  const title = <>Bình luận{countLabel && <span className="film-discussion-count"> {countLabel}</span>}</>;
  const latest = roots?.items[0];
  const previewText = latest ? latest.content.trim() || "GIF đính kèm"
    : !isSupabaseConfigured ? t("comments.disabledNotice") : errors[ROOT] ? "Không tải được bình luận" : roots ? "Chưa có bình luận" : "Đang tải bình luận…";
  const heading = <div className="film-discussion-heading">
      <h2 id={rootId}><span className="film-discussion-heading-icon" aria-hidden="true"><ChatCircleIcon size={19} /></span> {watchMobile ? title : "Bình luận"}</h2>
      {watchMobile && <button ref={closeRef} type="button" className="film-discussion-action film-discussion-sheet-close" aria-label="Đóng bình luận" onClick={closeSheet}><XIcon size={20} weight="bold" aria-hidden /></button>}
      {!user && isSupabaseConfigured && <button type="button" className="film-discussion-action film-discussion-signin" onClick={() => setAuthModalOpen(true)}>Đăng nhập để bình luận</button>}
    </div>;
  const discussionContent = !isSupabaseConfigured ? <p className="film-discussion-status">{t("comments.disabledNotice")}</p> : <>
    {user && <Composer name={name} avatar={avatar} label="Viết bình luận…" onSubmit={(text, gifUrl) => publish(text, undefined, undefined, gifUrl)} />}
    {(!roots && !errors[ROOT]) ? <p className="film-discussion-status" role="status">Đang tải bình luận…</p> :
     (!roots && errors[ROOT]) ? <ErrorState message="Không tải được bình luận." onRetry={() => void load(ROOT)} /> :
     (!roots?.items.length) ? <EmptyState icon={<ChatCircleIcon size={23} aria-hidden />} title="Chưa có bình luận"
      description="Hãy là người đầu tiên bình luận cho bộ phim này." /> :
      <ul className="film-discussion-roots" data-motion-group>
        {roots.items.map((root) => {
          const thread = threads[root.id];
          const rows = thread?.page?.items ?? [];
          const count = Math.max(rows.length, root.replyCount);
          const id = `${rootId}-${root.id}`;
          const expanded = !!thread?.opened;
          const showBranches = expanded && rows.length > 0;
          return <li key={root.id} className="film-discussion-root" data-thread-line={showBranches || undefined}>
            {entry(root, root)}
            {(count > 0 || thread?.target) && <div className="film-discussion-thread" data-replies-visible={showBranches || undefined}>
              {count > 0 && <button type="button" className="film-discussion-action film-discussion-toggle film-discussion-disclosure" aria-expanded={expanded}
                aria-controls={expanded ? id : undefined} onClick={() => open(root)}>
                <span className="film-discussion-disclosure-icon" aria-hidden="true">
                  {expanded ? <CaretUpIcon size={13} /> : <CaretDownIcon size={13} />}
                </span>
                {`${expanded ? "Ẩn" : "Xem"} ${count} phản hồi`}
              </button>}
              {expanded && <div id={id} className="film-discussion-open">
                {rows.length > 0 && renderBranches(visibleBranches(root.id, rows), root)}
                {pending[root.id] && <p className="film-discussion-status" role="status">Đang tải phản hồi…</p>}
                {errors[root.id] && <button type="button" className="film-discussion-action film-discussion-toggle"
                  onClick={() => void load(root.id, thread?.page?.cursor)}>Lỗi tải phản hồi · Thử lại</button>}
                {!errors[root.id] && thread?.page?.hasMore && <button type="button" disabled={pending[root.id]} className="film-discussion-action film-discussion-toggle"
                  onClick={() => void load(root.id, thread?.page?.cursor)}>Xem thêm phản hồi</button>}
                {user && thread?.target && <Composer name={name} avatar={avatar} target={thread.target} label={`Trả lời @${thread.target.name}…`}
                  onSubmit={(text, gifUrl) => publish(text, root.id, thread.target, gifUrl)} onCancel={() => setThreads((prev) => ({
                    ...prev, [root.id]: { ...prev[root.id], target: undefined },
                  }))} />}
              </div>}
            </div>}
          </li>;
        })}
      </ul>}
    {roots?.hasMore && <button type="button" className="film-discussion-action film-discussion-toggle" disabled={pending[ROOT]}
      onClick={() => void load(ROOT, roots.cursor)}>
      {pending[ROOT] ? "Đang tải…" : errors[ROOT] ? "Lỗi tải · Thử lại" : "Xem thêm bình luận"}
    </button>}
  </>;

  if (!watchMobile) return <section className="film-discussion" aria-labelledby={rootId} data-motion-item>{heading}{discussionContent}</section>;

  return <section ref={mobileContainerRef} className="film-discussion film-discussion-mobile" aria-labelledby={previewId} data-motion-item>
    <button ref={previewRef} type="button" className="film-discussion-preview" aria-haspopup="dialog" aria-expanded={sheetOpen}
      aria-controls={sheetOpen ? `${rootId}-sheet` : undefined} onClick={alignAndOpen}>
      <span id={previewId} className="film-discussion-preview-title">{title}</span>
      <span className="film-discussion-preview-row">
        {latest ? <CommentAvatar name={authorName(latest)} src={latest.author?.avatarUrl} /> : <span className="film-discussion-preview-empty"><ChatCircleIcon size={15} aria-hidden /></span>}
        <span className="film-discussion-preview-text">{previewText}</span>
      </span>
    </button>
    {portalTarget && createPortal(
      <section id={`${rootId}-sheet`} role="dialog" aria-modal="false" aria-labelledby={rootId}
        className="film-discussion film-discussion-sheet" hidden={!sheetOpen || watchInactive}
        style={{ "--discussion-sheet-top": `${sheetBounds.top}px`, "--discussion-sheet-height": `${sheetBounds.height}px`, "--thread-accent": sheetAccent || undefined } as CSSProperties}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !event.defaultPrevented && event.currentTarget.contains(event.target as Node)) { event.preventDefault(); closeSheet(); }
        }}>
        {heading}
        <div className="film-discussion-sheet-scroll">{discussionContent}</div>
      </section>, portalTarget,
    )}
  </section>;
}

export default function CommentsSection({ movieSlug, watchMobile, watchInactive }: { movieSlug: string; watchMobile?: boolean; watchInactive?: boolean }) {
  const { user } = useApp();
  return <MovieThreads key={`${movieSlug}:${user?.id ?? ""}`} movieSlug={movieSlug} watchMobile={watchMobile} watchInactive={watchInactive} />;
}
