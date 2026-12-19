import { CaretLeftIcon, CaretRightIcon, ChartBarIcon, ChatCircleIcon, ChatCircleTextIcon, FlameIcon, HeartStraightIcon, PlayIcon } from "@phosphor-icons/react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
  COMMUNITY_COMMENT_DAYS,
  COMMUNITY_COMMENT_SAMPLE,
  emptyCommunityRankings,
  fetchCommunityRankings,
  type RankedFilm,
} from "../services/communityBoard";
import { isRecentCommentsConfigured } from "../services/recentComments";
import { CommunityAvatar } from "./CommunityAvatar";
import { RecentComments } from "./RecentComments";
import "../styles/community-board.css";

const countFormat = new Intl.NumberFormat("vi-VN");
const prettyCount = (count: number) => countFormat.format(count);

function BoardColumn({ title, subtitle, icon, loading, id, children }: {
  title: string;
  subtitle: string;
  icon: ReactNode;
  loading: boolean;
  id: string;
  children?: ReactNode;
}) {
  return <section className="community-board-column" aria-labelledby={id} data-motion-item>
    <h3 id={id}>{icon}{title}</h3>
    <p className="community-board-note">{subtitle}</p>
    {children ?? <BoardEmpty loading={loading} />}
  </section>;
}

function BoardEmpty({ loading }: { loading: boolean }) {
  return <p className="community-board-empty" role="status">{loading ? "Đang tải…" : "Chưa đủ dữ liệu."}</p>;
}

function RankedFilms({ films, unit }: { films: RankedFilm[]; unit: string }) {
  return <ol className="community-board-list" data-motion-group="compact">
    {films.map((film, i) => (
      <li key={film.slug}>
        <Link to={`/phim/${encodeURIComponent(film.slug)}`}>
          <span className="community-board-rank" aria-hidden>{i + 1}</span>
          <span className="community-board-row-label">{film.title}</span>
          <span className="community-board-count">{prettyCount(film.count)} <small>{unit}</small></span>
        </Link>
      </li>
    ))}
  </ol>;
}

export function CommunityBoard() {
  const host = useRef<HTMLElement>(null);
  const strip = useRef<HTMLOListElement>(null);
  const [pages, setPages] = useState({ previous: false, next: false });
  const measureStrip = useCallback(() => {
    const element = strip.current;
    if (!element) return;
    const previous = element.scrollLeft > 5;
    const next = element.scrollLeft + element.clientWidth < element.scrollWidth - 5;
    setPages((value) => value.previous === previous && value.next === next ? value : { previous, next });
  }, []);
  const scrollStrip = (direction: number) => {
    const element = strip.current;
    if (!element) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    element.scrollBy({ left: direction * element.clientWidth * .72, behavior: reduced ? "instant" : "smooth" });
  };
  const [opened, setOpened] = useState(false);
  const [loading, setLoading] = useState(isRecentCommentsConfigured);
  const [rankings, setRankings] = useState(emptyCommunityRankings);

  useEffect(() => {
    if (!host.current) return;
    if (!("IntersectionObserver" in window)) { setOpened(true); return; }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { setOpened(true); observer.disconnect(); }
    }, { rootMargin: "240px 0px" });
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!opened || !isRecentCommentsConfigured) return;
    const controller = new AbortController();
    void fetchCommunityRankings(controller.signal)
      .then((next) => { if (!controller.signal.aborted) setRankings(next); })
      .catch(() => { /* Keep an honest empty state if the public data isn't reachable. */ })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [opened]);

  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    measureStrip();
    const resize = new ResizeObserver(measureStrip);
    resize.observe(element);
    return () => resize.disconnect();
  }, [measureStrip, rankings.discussed.length]);

  return (
    <section className="community-board" ref={host} aria-labelledby="community-board-title">
      <div className="community-board-head" data-motion-item>
        <h2 id="community-board-title">Cộng đồng</h2>
        <p>Xem phim đang được bàn luận, yêu thích và khám phá thêm thể loại.</p>
      </div>

      <section className="community-board-highlight" aria-labelledby="community-discussed">
        <div className="community-board-strip-head">
          <div>
            <h3 id="community-discussed"><ChatCircleTextIcon weight="duotone" aria-hidden />Top bình luận</h3>
            <p className="community-board-note">Theo phản hồi công khai của tối đa {COMMUNITY_COMMENT_SAMPLE} bình luận mới trong {COMMUNITY_COMMENT_DAYS} ngày.</p>
          </div>
          {(pages.previous || pages.next) && <div className="community-board-strip-controls">
            <button type="button" aria-label="Xem bình luận phía trước" aria-controls="community-comment-strip" disabled={!pages.previous} onClick={() => scrollStrip(-1)}><CaretLeftIcon aria-hidden /></button>
            <button type="button" aria-label="Xem thêm bình luận" aria-controls="community-comment-strip" disabled={!pages.next} onClick={() => scrollStrip(1)}><CaretRightIcon aria-hidden /></button>
          </div>}
        </div>
        {!rankings.discussed.length ? <BoardEmpty loading={loading} /> :
          <ol id="community-comment-strip" ref={strip} onScroll={measureStrip} className="community-board-strip" data-motion-group>
            {rankings.discussed.map((film, i) => (
              <li className="community-board-tile" key={film.id}>
                <Link data-christmas-card="community" to={`/phim/${encodeURIComponent(film.slug)}?tab=comments#binh-luan`}>
                  {film.poster && <>
                    <img className="community-board-tile-background" src={film.poster} alt="" loading="lazy" />
                    <img className="community-board-tile-poster" src={film.poster} alt="" loading="lazy" />
                  </>}
                  <span className="community-board-tile-rank" aria-hidden>{String(i + 1).padStart(2, "0")}</span>
                  <span className="community-board-tile-copy">
                    <span className="community-board-tile-author">
                      <CommunityAvatar name={film.author} src={film.avatarUrl} />
                      <strong>{film.author}</strong>
                    </span>
                    <span className="community-board-tile-excerpt">{film.excerpt}</span>
                    <span className="community-board-tile-film">
                      <PlayIcon weight="fill" aria-hidden />
                      <span>{film.title}</span>
                    </span>
                    {film.count > 0 && <span className="community-board-tile-replies"><ChatCircleTextIcon aria-hidden /> {prettyCount(film.count)} phản hồi</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        }
        {rankings.discussed.length > 0 && !rankings.discussed.some(({ count }) => count > 0) &&
          <p className="community-board-note community-board-note--after">Chưa đủ phản hồi để xếp hạng; đang hiển thị bình luận gần đây.</p>}
      </section>

      <div className="community-board-grid">
        <BoardColumn id="community-active" title="Sôi nổi nhất" subtitle="Phim có nhiều lượt xem đã ghi nhận." icon={<FlameIcon weight="duotone" aria-hidden />} loading={loading}>
          {rankings.popular.length ? <RankedFilms films={rankings.popular} unit="lượt xem" /> : null}
        </BoardColumn>
        <BoardColumn id="community-favorites" title="Yêu thích nhất" subtitle="Theo lượt thích phim được ghi nhận." icon={<HeartStraightIcon weight="fill" aria-hidden />} loading={loading}>
          {rankings.liked.length ? <RankedFilms films={rankings.liked} unit="lượt thích" /> : null}
        </BoardColumn>
        <BoardColumn id="community-genres" title="Thể loại hot" subtitle="Tổng lượt xem theo thể loại trong nhóm phim đứng đầu." icon={<ChartBarIcon weight="duotone" aria-hidden />} loading={loading}>
          {rankings.genres.length ? <ol className="community-board-list" data-motion-group="compact">
            {rankings.genres.map((genre, i) => (
              <li key={genre.slug}>
                <Link to={`/kham-pha/genre/${encodeURIComponent(genre.slug)}`}>
                  <span className="community-board-rank" aria-hidden>{i + 1}</span>
                  <span className="community-board-row-label">{genre.name}</span>
                  <span className="community-board-count">{prettyCount(genre.visits)} <small>lượt xem</small></span>
                </Link>
              </li>
            ))}
          </ol> : null}
        </BoardColumn>
        {opened ? <RecentComments showEmpty /> : <BoardColumn id="community-new-comments" title="Bình luận mới" subtitle="Bình luận công khai gần đây." icon={<ChatCircleIcon weight="duotone" aria-hidden />} loading={loading} />}
      </div>
    </section>
  );
}
