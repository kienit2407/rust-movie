import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../context/AppContext";
import { useI18n } from "../i18n";
import { getLatestMovies, getMoviesByFilter } from "../services/tauriApi";
import type { MovieListResponse, MovieSummary } from "../types/movie";
import { HeroSpotlight } from "../components/HeroSpotlight";
import {
  HorizontalRail,
  MovieCardPortrait,
  MovieCardLandscape,
  MovieCardTop10,
  ContinueWatchingCard,
} from "../components/MovieCards";
import {
  PortraitRailSkeleton,
  LandscapeRailSkeleton,
  Top10RailSkeleton,
} from "../components/Skeletons";
import { ErrorState } from "../components/StateViews";

interface CategoryCard {
  to: string;
  label: string;
  subtitle: string;
  image: string;
}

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

  const top10 = rails.latest.slice(0, 10);

  return (
    <div className="pb-16">
      <HeroSpotlight movies={rails.latest.slice(0, 6)} loading={loading} />

      <div className="mx-auto max-w-[1680px] space-y-10 px-6 lg:px-10">
        {/* 3D Pop-Out Character Category Row */}
        <div
          aria-label="Categories"
          className="hide-scrollbar -mt-6 relative z-20 flex gap-4 overflow-x-auto pb-2 pt-7"
        >
          {CATEGORY_CARDS.map((cat) => (
            <Link
              key={cat.to}
              to={cat.to}
              className="liquid-glass-card group relative flex h-[112px] w-[228px] shrink-0 items-end justify-between rounded-2xl px-4 pb-4 pt-3 transition-all duration-250 hover:border-white/25 hover:bg-white/[0.09]"
            >
              <img
                src={cat.image}
                alt=""
                loading="lazy"
                className="pointer-events-none absolute -top-6 right-0.5 h-[134px] w-auto object-contain drop-shadow-[0_12px_20px_rgba(0,0,0,0.65)] transition-transform duration-300 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.06]"
              />
              <span className="relative z-10 max-w-[114px]">
                <span className="block text-sm font-semibold text-white">{cat.label}</span>
                <span className="mt-0.5 block truncate text-xs text-white/55">{cat.subtitle}</span>
              </span>
            </Link>
          ))}
        </div>

      {allFailed ? (
        <ErrorState
          message={t("home.loadError") ?? "Không tải được dữ liệu trang chủ"}
          onRetry={() => window.location.reload()}
        />
      ) : (
        <>
          {watchHistory.length > 0 && (
            <HorizontalRail
              title={t("home.continueWatching") ?? "Xem tiếp"}
              viewAllTo="/thu-vien"
            >
              {watchHistory.map((h) => (
                <ContinueWatchingCard
                  key={h.slug}
                  item={h}
                  onRemove={() => removeWatchHistory(h.slug)}
                />
              ))}
            </HorizontalRail>
          )}

          <section aria-label="Top 10">
            <h2 className="mb-4 text-xl font-bold text-zinc-100">
              {t("home.top10") ?? "Top 10 Phim Nổi Bật"}
            </h2>
            {loading ? (
              <Top10RailSkeleton />
            ) : (
              <HorizontalRail>
                {top10.map((m, i) => (
                  <MovieCardTop10 key={m.slug} movie={m} rank={i + 1} />
                ))}
              </HorizontalRail>
            )}
          </section>

          <section
            aria-label="Country spotlight"
            className="liquid-glass-card space-y-8 rounded-3xl p-6 lg:p-8"
          >
            <div>
              <h2 className="mb-4 text-xl font-bold text-zinc-100">
                {t("home.korea") ?? "Phim Hàn Quốc mới"}
              </h2>
              {loading ? (
                <LandscapeRailSkeleton />
              ) : (
                <HorizontalRail viewAllTo="/kham-pha/country/han-quoc">
                  {rails.koreaMovies.map((m) => (
                    <MovieCardLandscape key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
            <div>
              <h2 className="mb-4 text-xl font-bold text-zinc-100">
                {t("home.china") ?? "Phim Trung Quốc mới"}
              </h2>
              {loading ? (
                <LandscapeRailSkeleton />
              ) : (
                <HorizontalRail viewAllTo="/kham-pha/country/trung-quoc">
                  {rails.chinaMovies.map((m) => (
                    <MovieCardLandscape key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
            <div>
              <h2 className="mb-4 text-xl font-bold text-zinc-100">
                {t("home.usuk") ?? "Phim Âu Mỹ mới"}
              </h2>
              {loading ? (
                <LandscapeRailSkeleton />
              ) : (
                <HorizontalRail viewAllTo="/kham-pha/country/au-my">
                  {rails.usukMovies.map((m) => (
                    <MovieCardLandscape key={m.slug} movie={m} />
                  ))}
                </HorizontalRail>
              )}
            </div>
          </section>

          <section aria-label="Single movies">
            <h2 className="mb-4 text-xl font-bold text-zinc-100">
              {t("home.singleMovies") ?? "Phim Lẻ Mới"}
            </h2>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail viewAllTo="/kham-pha/list/phim-le">
                {rails.singleMovies.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>

          <section aria-label="Series movies">
            <h2 className="mb-4 text-xl font-bold text-zinc-100">
              {t("home.seriesMovies") ?? "Phim Bộ Đang Hot"}
            </h2>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail viewAllTo="/kham-pha/list/phim-bo">
                {rails.seriesMovies.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>

          <section aria-label="Anime">
            <h2 className="mb-4 text-xl font-bold text-zinc-100">
              {t("home.anime") ?? "Hoạt Hình & Anime"}
            </h2>
            {loading ? (
              <PortraitRailSkeleton />
            ) : (
              <HorizontalRail viewAllTo="/kham-pha/list/hoat-hinh">
                {rails.animeMovies.map((m) => (
                  <MovieCardPortrait key={m.slug} movie={m} />
                ))}
              </HorizontalRail>
            )}
          </section>
        </>
      )}
      </div>
    </div>
  );
}