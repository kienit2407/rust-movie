import { useCallback, useEffect, useState } from "react";
import {
  ChatCircleIcon as MessageCircle,
  PaperPlaneTiltIcon as Send,
  TrashIcon as Trash2,
  FlagIcon as Flag,
  ThumbsUpIcon as ThumbsUp,
  ChatTeardropTextIcon as MessageSquare,
  CaretDownIcon as ChevronDown,
  CaretUpIcon as ChevronUp,
} from "@phosphor-icons/react";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import {
  fetchMovieComments,
  fetchCommentReplies,
  postComment,
  deleteComment,
  toggleCommentReaction,
  reportComment,
  subscribeMovieComments,
  isSupabaseConfigured,
} from "../services/supabaseService";
import type { MovieComment } from "../types/movie";
import { EmptyState, ErrorState } from "./StateViews";

interface CommentsSectionProps {
  movieSlug: string;
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

function authorNameOf(c: MovieComment): string {
  return c.author?.displayName ?? c.author?.username ?? "Khách";
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString("vi-VN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  } catch {
    return iso;
  }
}

function ThreadSkeleton({ count = 3, compact = false }: { count?: number; compact?: boolean }) {
  return (
    <div className="space-y-4" aria-busy="true">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex gap-3">
          <div className="flex flex-col items-center">
            <div
              className={`${compact ? "h-7 w-7" : "h-9 w-9"} skeleton-shimmer shrink-0 rounded-full`}
            />
            {i < count - 1 && (
              <div className="mt-2 w-[2px] flex-1 rounded-full bg-white/[0.08]" />
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-2 pb-2 pt-0.5">
            <div className="flex items-center gap-2">
              <div className="skeleton-shimmer h-3 w-28 rounded-full" />
              <div className="skeleton-shimmer h-2.5 w-16 rounded-full opacity-60" />
            </div>
            <div className="skeleton-shimmer h-3 w-[85%] rounded-full" />
            <div className="skeleton-shimmer h-3 w-[55%] rounded-full opacity-75" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function CommentsSection({ movieSlug }: CommentsSectionProps) {
  const { user, profile, setAuthModalOpen, showToast } = useApp();
  const { t } = useI18n();
  const tr = (key: string, fallback: string) => {
    const val = t(key);
    return val === key ? fallback : val;
  };

  const [comments, setComments] = useState<MovieComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [repliesMap, setRepliesMap] = useState<Record<string, MovieComment[]>>({});
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [loadingReplies, setLoadingReplies] = useState<Record<string, boolean>>({});
  const [replyTarget, setReplyTarget] = useState<
    Record<string, { userId: string; commentId: string; name: string } | null>
  >({});

  const loadComments = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchMovieComments(movieSlug);
      setComments(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi tải bình luận");
    } finally {
      setLoading(false);
    }
  }, [movieSlug]);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  // Realtime WebSocket: refresh comments / open reply thread immediately on DB change
  useEffect(() => {
    if (!isSupabaseConfigured || !movieSlug) return;
    return subscribeMovieComments(movieSlug, ({ parentId }) => {
      if (!parentId) {
        void loadComments();
      } else {
        void fetchCommentReplies(parentId).then((replies) => {
          setRepliesMap((prev) => ({ ...prev, [parentId]: replies }));
        });
      }
    });
  }, [movieSlug, loadComments]);

  if (!isSupabaseConfigured) {
    return (
      <section data-motion-item className="mt-10 rounded-2xl border border-white/5 bg-[#12141b]/70 px-6 py-8 text-center">
        <MessageCircle className="mx-auto mb-3 h-6 w-6 text-zinc-500" aria-hidden="true" />
        <p className="text-sm text-zinc-400">
          {tr("comments.disabledNotice", "Phần bình luận sẽ kích hoạt khi Supabase được cấu hình.")}
        </p>
      </section>
    );
  }

  const handleSubmit = async () => {
    const body = draft.trim();
    if (!body || posting || !user) return;
    setPosting(true);
    try {
      await postComment(movieSlug, user.id, body);
      setDraft("");
      await loadComments();
      showToast(tr("comments.posted", "Đã gửi bình luận"));
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Không gửi được bình luận");
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteComment(id);
      setComments((prev) => prev.filter((c) => c.id !== id));
      showToast(tr("comments.deleted", "Đã xoá bình luận"));
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Không xoá được bình luận");
    }
  };

  const handleReaction = async (id: string) => {
    if (!user) return;
    try {
      const added = await toggleCommentReaction(id, user.id);
      setComments((prev) =>
        prev.map((c) =>
          c.id === id ? { ...c, likeCount: Math.max(0, c.likeCount + (added ? 1 : -1)) } : c,
        ),
      );
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Lỗi phản ứng");
    }
  };

  const handleReport = async (id: string) => {
    if (!user) return;
    try {
      await reportComment(id, user.id, "report");
      showToast(tr("comments.reported", "Đã báo cáo bình luận"));
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Lỗi báo cáo");
    }
  };

  const handleToggleReplies = async (id: string) => {
    const next = !expandedReplies[id];
    setExpandedReplies((prev) => ({ ...prev, [id]: next }));
    if (next && !repliesMap[id]) {
      setLoadingReplies((prev) => ({ ...prev, [id]: true }));
      try {
        const replies = await fetchCommentReplies(id);
        setRepliesMap((prev) => ({ ...prev, [id]: replies }));
      } catch {
        setRepliesMap((prev) => ({ ...prev, [id]: [] }));
      } finally {
        setLoadingReplies((prev) => ({ ...prev, [id]: false }));
      }
    }
  };

  const handleReply = async (parentId: string, fallbackUserId: string) => {
    const body = (replyDrafts[parentId] ?? "").trim();
    if (!body || !user) return;
    const target = replyTarget[parentId];
    try {
      await postComment(
        movieSlug,
        user.id,
        body,
        parentId,
        target
          ? { userId: target.userId, commentId: target.commentId }
          : { userId: fallbackUserId, commentId: parentId },
      );
      setReplyDrafts((prev) => ({ ...prev, [parentId]: "" }));
      setReplyTarget((prev) => ({ ...prev, [parentId]: null }));
      const replies = await fetchCommentReplies(parentId);
      setRepliesMap((prev) => ({ ...prev, [parentId]: replies }));
      showToast(tr("comments.posted", "Đã gửi trả lời"));
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Không gửi được trả lời");
    }
  };

  return (
    <section data-motion-item className="mt-10 space-y-6">
      <header className="flex items-center gap-3">
        <MessageCircle className="h-5 w-5 text-[#c97b4a]" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-zinc-100">
          {tr("comments.title", "Bình luận")}
        </h2>
        <span className="rounded-full bg-white/5 px-2.5 py-0.5 text-xs tabular-nums text-zinc-400">
          {comments.length}
        </span>
      </header>

      {user ? (
        <div className="rounded-2xl border border-white/5 bg-[#12141b]/70 p-4">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            rows={3}
            name="movie-comment"
            aria-label={tr("comments.placeholder", "Viết bình luận...")}
            placeholder={tr("comments.placeholder", "Viết bình luận...")}
            className="w-full resize-none rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none transition focus:border-[var(--accent)]/60"
          />
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={posting || !draft.trim()}
              className="cta-copper inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-semibold transition hover:brightness-110 disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {posting ? "..." : tr("comments.send", "Gửi")}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/5 bg-[#12141b]/70 p-6 text-center">
          <button
            type="button"
            onClick={() => setAuthModalOpen(true)}
            className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#c97b4a] to-[#a05a32] px-6 py-2.5 text-sm font-medium text-white transition-opacity hover:opacity-90"
          >
            Đăng nhập Google để bình luận
          </button>
        </div>
      )}

      {loading ? (
        <div className="liquid-glass-card rounded-2xl p-5">
          <ThreadSkeleton count={3} />
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadComments()} />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="h-6 w-6" aria-hidden="true" />}
          title={tr("comments.empty", "Chưa có bình luận")}
          description="Hãy là người đầu tiên bình luận cho bộ phim này."
        />
      ) : (
        <ul data-motion-group className="divide-y divide-white/[0.07] rounded-2xl border border-white/[0.07] bg-white/[0.02] px-5">
          {comments.map((c) => {
            const replies = repliesMap[c.id] ?? [];
            const isExpanded = Boolean(expandedReplies[c.id]);
            const isLoadingReplies = Boolean(loadingReplies[c.id]);
            const showSpine = isExpanded && (isLoadingReplies || replies.length > 0 || Boolean(user));
            const myAvatar = profile?.avatarUrl ?? user?.avatarUrl ?? null;
            const myName = profile?.displayName ?? user?.displayName ?? "Bạn";

            return (
              <li key={c.id} className="py-5 first:pt-4 last:pb-4">
                {/* Root comment row */}
                <div className="flex gap-3">
                  {/* Avatar + continuous Threads vertical spine */}
                  <div className="flex flex-col items-center">
                    {c.author?.avatarUrl ? (
                      <img
                        src={c.author.avatarUrl}
                        alt={authorNameOf(c)}
                        referrerPolicy="no-referrer"
                        className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#c97b4a] to-[#6b3a1f] text-xs font-bold text-white">
                        {initialsOf(authorNameOf(c))}
                      </div>
                    )}
                    {showSpine && (
                      <div
                        className="mt-2 w-[2px] flex-1 rounded-full bg-gradient-to-b from-white/20 via-white/12 to-white/10"
                        aria-hidden="true"
                      />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 pb-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-sm font-semibold text-white">
                        {authorNameOf(c)}
                      </span>
                      <time className="text-xs text-white/40" dateTime={c.createdAt}>
                        {formatDate(c.createdAt)}
                      </time>
                    </div>
                    <p
                      data-selectable="true"
                      className="mt-1 whitespace-pre-wrap text-[14px] leading-relaxed text-white/88"
                    >
                      {c.content}
                    </p>

                    <div className="mt-2.5 flex items-center gap-4 text-xs text-white/45">
                      <button
                        type="button"
                        onClick={() => void handleReaction(c.id)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-[var(--accent-bright)]"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                        <span className="tabular-nums">{c.likeCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleReplies(c.id)}
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-white"
                      >
                        <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {isExpanded && replies.length > 0
                            ? `${replies.length} phản hồi`
                            : tr("comments.reply", "Trả lời")}
                        </span>
                        {isExpanded ? (
                          <ChevronUp className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="h-3 w-3" aria-hidden="true" />
                        )}
                      </button>
                      {user?.id === c.userId && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(c.id)}
                          className="inline-flex items-center gap-1 transition-colors hover:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          {tr("comments.delete", "Xoá")}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void handleReport(c.id)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
                      >
                        <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                        {tr("comments.report", "Báo cáo")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Meta Threads-style connected replies */}
                {isExpanded && (
                  <div className="mt-1">
                    {isLoadingReplies ? (
                      <div className="pl-1 pt-2">
                        <ThreadSkeleton count={2} compact />
                      </div>
                    ) : (
                      replies.map((r, idx) => {
                        const isLastItem = idx === replies.length - 1 && !user;
                        return (
                          <div key={r.id} className="relative flex gap-3">
                            {/* Curved branch connector + vertical continuation spine */}
                            <div className="relative flex w-9 shrink-0 flex-col items-center">
                              {/* Top line continuing from parent / previous reply */}
                              <div
                                className="h-3.5 w-[2px] bg-white/12"
                                aria-hidden="true"
                              />
                              {r.author?.avatarUrl ? (
                                <img
                                  src={r.author.avatarUrl}
                                  alt={authorNameOf(r)}
                                  referrerPolicy="no-referrer"
                                  className="relative z-10 h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                                />
                              ) : (
                                <div className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/12 text-[10px] font-bold text-white/85">
                                  {initialsOf(authorNameOf(r))}
                                </div>
                              )}
                              {!isLastItem && (
                                <div
                                  className="mt-1.5 w-[2px] flex-1 rounded-full bg-white/12"
                                  aria-hidden="true"
                                />
                              )}
                            </div>

                            <div className="min-w-0 flex-1 pb-4 pt-2.5">
                              <div className="flex items-baseline gap-2">
                                <span className="text-[13px] font-semibold text-white">
                                  {authorNameOf(r)}
                                </span>
                                <span className="text-[11px] text-white/40">
                                  {formatDate(r.createdAt)}
                                </span>
                              </div>
                              <p
                                data-selectable="true"
                                className="mt-0.5 whitespace-pre-wrap text-[13.5px] leading-relaxed text-white/85"
                              >
                                {r.replyToAuthor?.displayName && (
                                  <span className="mr-1.5 font-medium text-[var(--accent-bright)]">
                                    @{r.replyToAuthor.displayName}
                                  </span>
                                )}
                                {r.content}
                              </p>
                              <div className="mt-1.5 flex items-center gap-3.5 text-[11px] text-white/45">
                                <button
                                  type="button"
                                  onClick={() => void handleReaction(r.id)}
                                  className="inline-flex items-center gap-1 transition-colors hover:text-[var(--accent-bright)]"
                                >
                                  <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                                  <span>Thích</span>
                                </button>
                                {user && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setReplyTarget((prev) => ({
                                        ...prev,
                                        [c.id]: {
                                          userId: r.userId,
                                          commentId: r.id,
                                          name: authorNameOf(r),
                                        },
                                      }))
                                    }
                                    className="transition-colors hover:text-white"
                                  >
                                    Trả lời
                                  </button>
                                )}
                                {user?.id === r.userId && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteComment(r.id);
                                      setRepliesMap((prev) => ({
                                        ...prev,
                                        [c.id]: (prev[c.id] ?? []).filter((x) => x.id !== r.id),
                                      }));
                                      showToast(tr("comments.deleted", "Đã xoá bình luận"));
                                    }}
                                    className="transition-colors hover:text-red-400"
                                  >
                                    Xoá
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}

                    {/* Reply composer connected at the foot of the thread spine */}
                    {user && (
                      <div className="flex gap-3">
                        <div className="flex w-9 shrink-0 flex-col items-center">
                          <div className="h-3 w-[2px] bg-white/12" aria-hidden="true" />
                          {myAvatar ? (
                            <img
                              src={myAvatar}
                              alt={myName}
                              referrerPolicy="no-referrer"
                              className="h-7 w-7 shrink-0 rounded-full object-cover ring-1 ring-white/15"
                            />
                          ) : (
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/80 text-[10px] font-bold text-white">
                              {initialsOf(myName)}
                            </div>
                          )}
                        </div>
                        <div className="min-w-0 flex-1 pt-2">
                          {replyTarget[c.id] && (
                            <div className="mb-1.5 flex items-center gap-2 text-xs text-white/55">
                              <span>
                                Đang trả lời{" "}
                                <strong className="text-[var(--accent-bright)]">
                                  @{replyTarget[c.id]?.name}
                                </strong>
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setReplyTarget((prev) => ({ ...prev, [c.id]: null }))
                                }
                                className="text-white/45 hover:text-white"
                              >
                                Hủy
                              </button>
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                            <input
                              value={replyDrafts[c.id] ?? ""}
                              onChange={(e) =>
                                setReplyDrafts((prev) => ({
                                  ...prev,
                                  [c.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && !e.shiftKey) {
                                  e.preventDefault();
                                  void handleReply(c.id, c.userId);
                                }
                              }}
                              placeholder={
                                replyTarget[c.id]
                                  ? `Trả lời @${replyTarget[c.id]?.name}...`
                                  : `Trả lời ${authorNameOf(c)}...`
                              }
                              className="flex-1 rounded-full border border-white/10 bg-white/[0.04] px-4 py-2 text-xs text-white placeholder:text-white/40 outline-none transition focus:border-[var(--accent)]/60"
                            />
                            <button
                              type="button"
                              onClick={() => void handleReply(c.id, c.userId)}
                              disabled={!(replyDrafts[c.id] ?? "").trim()}
                              className="cta-copper flex h-8 w-8 shrink-0 items-center justify-center rounded-full disabled:opacity-40"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}