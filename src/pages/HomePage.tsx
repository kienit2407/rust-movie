import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { getLatestMovies, getMoviesByFilter } from "../services/tauriApi";
import type { MovieListResponse, MovieSummary } from "../types/movie";
import { HeroSpotlight } from "../components/HeroSpotlight";
import { CommunityBoard } from "../components/CommunityBoard";
import {
  HorizontalRail,
  MovieCardPortrait,
  MovieCardTop10,
  ContinueWatchingCardPortrait,
} from "../components/MovieCards";
import {
  PortraitRailSkeleton,
  Top10RailSkeleton,
} from "../components/Skeletons";
import { ErrorState } from "../components/StateViews";

interface CategoryCard {
  to: string;
  label: string;
  subtitle: string;
  image: string;
}

// Quick-category cards: 3D pop-out character tiles (image + label + subtitle).
const CATEGORY_CARDS: CategoryCard[] = [
  { to: "/kham-pha/list/phim-le", label: "Phim Lẻ", subtitle: "Điện ảnh tuyển chọn", image: "/categories/phim_le.webp" },
  { to: "/kham-pha/list/phim-bo", label: "Phim Bộ", subtitle: "Cập nhật từng tập", image: "/categories/phim_bo.webp" },
  { to: "/kham-pha/list/hoat-hinh", label: "Hoạt Hình", subtitle: "Anime & 3D đặc sắc", image: "/categories/hoat_hinh.webp" },
  { to: "/kham-pha/list/tv-shows", label: "TV Shows", subtitle: "Giải trí & thực tế", image: "/categories/tv_show.webp" },
  { to: "/kham-pha/list/phim-bo?sort_lang=vietsub", label: "Vietsub", subtitle: "Phụ đề tiếng Việt", image: "/categories/vietsub.webp" },
  { to: "/kham-pha/list/phim-bo?sort_lang=thuyet-minh", label: "Thuyết Minh", subtitle: "Giọng đọc truyền cảm", image: "/categories/thuyet_minh.webp" },
  { to: "/kham-pha/list/phim-bo?sort_lang=long-tieng", label: "Lồng Tiếng", subtitle: "Âm thanh Việt hóa", image: "/categories/long_tieng.webp" },
];

interface RailData {
  latest: MovieSummary[];
  singleMovies: MovieSummary[];
  seriesMovies: MovieSummary[];
  animeMovies: MovieSummary[];
  koreaMovies: MovieSummary[];
  chinaMovies: MovieSummary[];
  usukMovies: MovieSummary[];
}

const EMPTY_RAIL: RailData = {
  latest: [],
  singleMovies: [],
  seriesMovies: [],
  animeMovies: [],
  koreaMovies: [],
  chinaMovies: [],
  usukMovies: [],
};

/** Dedupe by slug and drop anything already shown in an earlier rail. */
function dedupeAgainst(items: MovieSummary[], seen: Set<string>): MovieSummary[] {
  const out: MovieSummary[] = [];
  for (const m of items) {
    if (seen.has(m.slug)) continue;
    seen.add(m.slug);
    out.push(m);
  }
  return out;
}

export default function HomePage() {
  const { watchHistory, removeWatchHistory } = useApp();
  const { t } = useI18n();

  const [rails, setRails] = useState<RailData>(EMPTY_RAIL);
  const [loading, setLoading] = useState(true);
  const [allFailed, setAllFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setAllFailed(false);
      const [latest, singleMovies, seriesMovies, animeMovies, koreaMovies, chinaMovies, usukMovies] =
        await Promise.allSettled([
          getLatestMovies(1, 18),
          getMoviesByFilter("list", "phim-le", "page=1&limit=16"),
          getMoviesByFilter("list", "phim-bo", "page=1&limit=16"),
          getMoviesByFilter("list", "hoat-hinh", "page=1&limit=16"),
          getMoviesByFilter("country", "han-quoc", "page=1&limit=12"),
          getMoviesByFilter("country", "trung-quoc", "page=1&limit=12"),
          getMoviesByFilter("country", "au-my", "page=1&limit=12"),
        ]);
      if (cancelled) return;
      const unwrap = (r: PromiseSettledResult<MovieListResponse>): MovieSummary[] =>
        r.status === "fulfilled" ? r.value.items : [];
      const next: RailData = {
        latest: unwrap(latest),
        singleMovies: unwrap(singleMovies),
        seriesMovies: unwrap(seriesMovies),
        animeMovies: unwrap(animeMovies),
        koreaMovies: unwrap(koreaMovies),
        chinaMovies: unwrap(chinaMovies),
        usukMovies: unwrap(usukMovies),
      };
      const failed = [latest, singleMovies, seriesMovies, animeMovies, koreaMovies, chinaMovies, usukMovies]
        .every((r) => r.status === "rejected");
      setRails(next);
      setAllFailed(failed);
      setLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  // Top 10 comes from the latest feed; every rail below is deduped against it
  // (and against earlier rails) so the home page never repeats a poster twice.
  const { top10, korea, china, usuk, singles, series, anime } = useMemo(() => {
    const seen = new Set<string>();
    const top10 = rails.latest.slice(0, 10);
    top10.forEach((m) => seen.add(m.slug));
    return {
      top10,
      korea: dedupeAgainst(rails.koreaMovies, seen),
      china: dedupeAgainst(rails.chinaMovies, seen),
      usuk: dedupeAgainst(rails.usukMovies, seen),
      singles: dedupeAgainst(rails.singleMovies, seen),
      series: dedupeAgainst(rails.seriesMovies, seen),
      anime: dedupeAgainst(rails.animeMovies, seen),
    };
  }, [rails]);

  return (
    <div className="pb-16">
      <HeroSpotlight movies={rails.latest.slice(0, 10)} loading={loading} />

      <div className="relative z-10 mx-auto max-w-[1680px] space-y-10 mobile-page-gutter sm:space-y-12 sm:px-6 lg:px-10">
        {/* 3D Pop-Out Character Category Row */}
        <nav
          data-motion-group aria-label="Danh mục nhanh"
          className="hide-scrollbar relative z-20 -mt-6 flex gap-3 overflow-x-auto pb-2 pt-7 sm:gap-4"
        >
          {CATEGORY_CARDS.map((cat) => (
            <Link
              key={cat.to}
              to={cat.to}
              data-christmas-card="category"
              className="liquid-glass-card group relative flex h-[92px] w-[168px] shrink-0 items-end justify-between rounded-2xl px-3.5 pb-3.5 pt-3 transition-all duration-250 hover:border-white/25 hover:bg-white/[0.09] sm:h-[112px] sm:w-[228px] sm:px-4 sm:pb-4"
            >
              <img
                src={cat.image}
                alt=""
                loading="lazy"
                className="pointer-events-none absolute -top-5 right-0.5 h-[108px] w-auto object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.06] sm:-top-6 sm:h-[134px]"
              />
              <span className="relative z-10 max-w-[96px] sm:max-w-[114px]">
                <span className="block text-xs font-semibold text-white sm:text-sm">{cat.label}</span>
                <span className="mt-0.5 block truncate text-[11px] text-white/55 sm:text-xs">{cat.subtitle}</span>
              </span>
            </Link>
          ))}
        </nav>

      <Link to="/xem-chung" className="liquid-glass-card flex w-full items-center justify-between gap-3 rounded-2xl border border-white/10 px-4 py-3 text-sm text-white sm:px-6">
        <span><strong className="mr-2">Xem chung</strong><small className="text-white/65">Đặt suất chiếu riêng cùng bạn bè</small></span>
        <span aria-hidden>›</span>
      </Link>

      {allFailed ? (
        <ErrorState
          message={t("home.loadError") ?? "Không tải được dữ liệu trang chủ"}
          onRetry={() => window.location.reload()}
        />
      ) : (
        <>
          {watchHistory.length > 0 && (
            <div data-motion-item>
              <HorizontalRail
                title={t("home.continueWatching") ?? "Xem tiếp"}
                viewAllTo="/thu-vien"
              >
                {watchHistory.map((h) => (
                  <ContinueWatchingCardPortrait
                    key={h.slug}
                    item={h}
                    onRemove={() => removeWatchHistory(h.slug)}
                  />
                ))}
              </HorizontalRail>
            </div>
          )}

          <section aria-label="Top 10" data-motion-item>
            <HorizontalRail title={t("home.top10") ?? "Top 10 Phim Nổi Bật"}>
              {loading ? (
                <Top10RailSkeleton />
              ) : top10.map((m, i) => (
                <MovieCardTop10 key={m.slug} movie={m} rank={i + 1} />
              ))}
            </HorizontalRail>
          </section>

          {/* Country rails sit directly on the seamless dark canvas — no box. */}
          <section aria-label="Country spotlight" className="space-y-10 sm:space-y-12">
            <div>
              {loading ? (
                <PortraitRailSkeleton />
              ) : (
                <HorizontalRail
                  title={t("home.korea") ?? "Phim Hàn Quốc mới"}
                  viewAllTo="/kham-pha/country/han-quoc"
                >
                  {korea.map((m) => (
                    <MovieCardPortrait key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
            <div>
              {loading ? (
                <PortraitRailSkeleton />
              ) : (
                <HorizontalRail
                  title={t("home.china") ?? "Phim Trung Quốc mới"}
                  viewAllTo="/kham-pha/country/trung-quoc"
                >
                  {china.map((m) => (
                    <MovieCardPortrait key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
            <div>
              {loading ? (
                <PortraitRailSkeleton />
              ) : (
                <HorizontalRail
                  title={t("home.usuk") ?? "Phim Âu Mỹ mới"}
                  viewAllTo="/kham-pha/country/au-my"
                >
                  {usuk.map((m) => (
                    <MovieCardPortrait key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
          </section>

          <section aria-label="Single movies" data-motion-item>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail
                title={t("home.singleMovies") ?? "Phim Lẻ Mới"}
                viewAllTo="/kham-pha/list/phim-le"
              >
                {singles.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>

          <section aria-label="Series movies" data-motion-item>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail
                title={t("home.seriesMovies") ?? "Phim Bộ Đang Hot"}
                viewAllTo="/kham-pha/list/phim-bo"
              >
                {series.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>

          <section aria-label="Anime" data-motion-item>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail
                title={t("home.anime") ?? "Hoạt Hình & Anime"}
                viewAllTo="/kham-pha/list/hoat-hinh"
              >
                {anime.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>
        </>
      )}
        <CommunityBoard />
      </div>
    </div>
  );
}