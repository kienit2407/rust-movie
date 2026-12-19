import { useEffect, useState } from "react";
import { ChatCircleIcon, PlayIcon } from "@phosphor-icons/react";
import { Link } from "react-router-dom";
import { CommunityAvatar } from "./CommunityAvatar";
import {
  fetchRecentComments,
  isRecentCommentsConfigured,
  subscribeRecentComments,
  type RecentComment,
} from "../services/recentComments";
import "../styles/recent-comments.css";

export function RecentComments({ showEmpty = false }: { showEmpty?: boolean }) {
  const [ready, setReady] = useState(!isRecentCommentsConfigured);
  const [comments, setComments] = useState<RecentComment[]>([]);

  useEffect(() => {
    if (!isRecentCommentsConfigured) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let refreshing = false;
    let queued = false;
    const load = async () => {
      if (controller.signal.aborted || document.hidden) return;
      if (refreshing) { queued = true; return; }
      refreshing = true;
      try {
        const rows = await fetchRecentComments(controller.signal);
        if (!controller.signal.aborted) setComments(rows);
      } catch {
        if (!controller.signal.aborted) setComments([]);
      } finally {
        refreshing = false;
        if (!controller.signal.aborted) setReady(true);
        if (queued) { queued = false; schedule(); }
      }
    };
    const schedule = () => {
      clearTimeout(timer);
      if (!controller.signal.aborted) timer = setTimeout(() => { void load(); }, 160);
    };
    const unsubscribe = subscribeRecentComments(schedule);
    // RLS can suppress deletion broadcasts. Reconcile periodically and when returning.
    const interval = setInterval(schedule, 30_000);
    document.addEventListener("visibilitychange", schedule);
    void load();
    return () => {
      controller.abort();
      clearTimeout(timer);
      clearInterval(interval);
      document.removeEventListener("visibilitychange", schedule);
      unsubscribe();
    };
  }, []);

  // Hide unconfigured/error/empty states rather than displaying invented activity.
  if (!comments.length && !showEmpty) return null;
  const Heading = showEmpty ? "h3" : "h2";

  return (
    <section className="recent-comments" aria-labelledby="recent-comments-title" data-motion-item>
      <Heading id="recent-comments-title" className="recent-comments__heading">
        <ChatCircleIcon size={21} weight="duotone" aria-hidden />
        Bình luận mới
      </Heading>
      {comments.length === 0 ? <p className="community-board-empty" role="status">{ready ? "Chưa có bình luận công khai." : "Đang tải bình luận…"}</p> : <ul className="recent-comments__list" data-motion-group aria-live="polite">
        {comments.map((comment) => (
          <li key={comment.id} data-motion-item>
            <Link to={`/phim/${encodeURIComponent(comment.slug)}?tab=comments#binh-luan`} className="recent-comments__link">
              <CommunityAvatar name={comment.author} src={comment.avatarUrl} />
              <div className="recent-comments__body">
                <strong className="recent-comments__author">{comment.author}</strong>
                <span className="recent-comments__excerpt">{comment.excerpt}</span>
                <span className="recent-comments__film">
                  <PlayIcon weight="fill" aria-hidden />
                  <span>{comment.film}</span>
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>}
    </section>
  );
}
