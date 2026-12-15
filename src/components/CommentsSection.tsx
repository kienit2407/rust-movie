import { useCallback, useEffect, useState } from "react";
import {
  MessageCircle,
  Send,
  Trash2,
  Flag,
  ThumbsUp,
  MessageSquare,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import {
  fetchMovieComments,
  fetchCommentReplies,
  postComment,
  deleteComment,
  toggleCommentReaction,
  reportComment,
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

export default function CommentsSection({ movieSlug }: CommentsSectionProps) {
  const { user, setAuthModalOpen, showToast } = useApp();
  const { t } = useI18n();

  const [comments, setComments] = useState<MovieComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [posting, setPosting] = useState(false);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [repliesMap, setRepliesMap] = useState<Record<string, MovieComment[]>>({});
  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [loadingReplies, setLoadingReplies] = useState<Record<string, boolean>>({});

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

  if (!isSupabaseConfigured) {
    return (
      <section className="mt-10 rounded-2xl border border-white/5 bg-[#12141b]/70 px-6 py-8 text-center">
        <MessageCircle className="mx-auto mb-3 h-6 w-6 text-zinc-500" aria-hidden="true" />
        <p className="text-sm text-zinc-400">
          {t("comments.disabledNotice") ??
            "Phần bình luận sẽ kích hoạt khi Supabase được cấu hình."}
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
      showToast(t("comments.posted") ?? "Đã gửi bình luận");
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
      showToast(t("comments.deleted") ?? "Đã xoá bình luận");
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
      showToast(t("comments.reported") ?? "Đã báo cáo bình luận");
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

  const handleReply = async (parentId: string) => {
    const body = (replyDrafts[parentId] ?? "").trim();
    if (!body) return;
    try {
      await postComment(movieSlug, body, parentId);
      setReplyDrafts((prev) => ({ ...prev, [parentId]: "" }));
      const replies = await fetchCommentReplies(parentId);
      setRepliesMap((prev) => ({ ...prev, [parentId]: replies }));
      showToast(t("comments.posted") ?? "Đã gửi trả lời");
    } catch (e) {
      showToast(e instanceof Error ? e.message : "Không gửi được trả lời");
    }
  };

  return (
    <section className="mt-10 space-y-6">
      <header className="flex items-center gap-3">
        <MessageCircle className="h-5 w-5 text-[#c97b4a]" aria-hidden="true" />
        <h2 className="text-lg font-semibold text-zinc-100">
          {t("comments.title") ?? "Bình luận"}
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
            placeholder={t("comments.placeholder") ?? "Viết bình luận..."}
            className="w-full resize-none rounded-xl bg-black/30 px-4 py-3 text-sm text-zinc-200 placeholder:text-zinc-500 outline-none focus:ring-1 focus:ring-[#c97b4a]/60"
          />
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={posting || !draft.trim()}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#c97b4a] to-[#a05a32] px-5 py-2 text-sm font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {posting ? "..." : (t("comments.send") ?? "Gửi")}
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
        <div className="space-y-4" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex gap-3 rounded-2xl border border-white/5 bg-[#12141b]/70 p-4"
            >
              <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-white/10" />
              <div className="flex-1 space-y-2">
                <div className="h-3 w-32 animate-pulse rounded bg-white/10" />
                <div className="h-3 w-full animate-pulse rounded bg-white/5" />
                <div className="h-3 w-2/3 animate-pulse rounded bg-white/5" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={() => void loadComments()} />
      ) : comments.length === 0 ? (
        <EmptyState
          icon={<MessageCircle className="h-6 w-6" aria-hidden="true" />}
          title={t("comments.empty") ?? "Chưa có bình luận"}
          description="Hãy là người đầu tiên bình luận cho bộ phim này."
        />
      ) : (
        <ul className="space-y-4">
          {comments.map((c) => (
            <li
              key={c.id}
              className="rounded-2xl border border-white/5 bg-[#12141b]/70 p-4"
            >
              <div className="flex gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#c97b4a] to-[#6b3a1f] text-xs font-bold text-white">
                  {initialsOf(authorNameOf(c))}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold text-zinc-100">
                      {authorNameOf(c)}
                    </span>
                    <time className="text-xs text-zinc-500" dateTime={c.createdAt}>
                      {formatDate(c.createdAt)}
                    </time>
                  </div>
                  <p data-selectable="true" className="mt-1 whitespace-pre-wrap text-sm text-zinc-300">
                    {c.content}
                  </p>

                  <div className="mt-2 flex items-center gap-4 text-xs text-zinc-500">
                    <button
                      type="button"
                      onClick={() => void handleReaction(c.id)}
                      className="inline-flex items-center gap-1 transition-colors hover:text-[#c97b4a]"
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="tabular-nums">{c.likeCount}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleReplies(c.id)}
                      className="inline-flex items-center gap-1 transition-colors hover:text-[#c97b4a]"
                    >
                      <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                      {expandedReplies[c.id] ? (
                        <ChevronUp className="h-3 w-3" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="h-3 w-3" aria-hidden="true" />
                      )}
                      {t("comments.reply") ?? "Trả lời"}
                    </button>
                    {user?.id === c.userId && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(c.id)}
                        className="inline-flex items-center gap-1 transition-colors hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        {t("comments.delete") ?? "Xoá"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleReport(c.id)}
                      className="inline-flex items-center gap-1 transition-colors hover:text-amber-400"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("comments.report") ?? "Báo cáo"}
                    </button>
                  </div>

                  {expandedReplies[c.id] && (
                    <div className="mt-3 space-y-3 border-l border-white/5 pl-4">
                      {loadingReplies[c.id] ? (
                        <div className="h-3 w-40 animate-pulse rounded bg-white/10" />
                      ) : (
                        (repliesMap[c.id] ?? []).map((r) => (
                          <div key={r.id} className="flex gap-2">
                            <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[10px] font-bold text-zinc-300">
                              {initialsOf(authorNameOf(r))}
                            </div>
                            <div>
                              <span className="text-xs font-semibold text-zinc-200">
                                {authorNameOf(r)}
                              </span>{" "}
                              <span className="text-[10px] text-zinc-500">
                                {formatDate(r.createdAt)}
                              </span>
                              <p data-selectable="true" className="text-sm text-zinc-300">
                                {r.content}
                              </p>
                            </div>
                          </div>
                        ))
                      )}
                      {user && (
                        <div className="flex gap-2">
                          <input
                            value={replyDrafts[c.id] ?? ""}
                            onChange={(e) =>
                              setReplyDrafts((prev) => ({
                                ...prev,
                                [c.id]: e.target.value,
                              }))
                            }
                            placeholder={t("comments.replyPlaceholder") ?? "Viết trả lời..."}
                            className="flex-1 rounded-lg bg-black/30 px-3 py-1.5 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none focus:ring-1 focus:ring-[#c97b4a]/60"
                          />
                          <button
                            type="button"
                            onClick={() => void handleReply(c.id)}
                            disabled={!(replyDrafts[c.id] ?? "").trim()}
                            className="rounded-lg bg-[#c97b4a] px-3 py-1.5 text-xs font-medium text-white disabled:opacity-40"
                          >
                            <Send className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}