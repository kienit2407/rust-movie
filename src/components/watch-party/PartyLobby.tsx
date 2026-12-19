import { useEffect, useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, FilmSlateIcon, MagnifyingGlassIcon, TicketIcon } from "@phosphor-icons/react";
import { useApp } from "../../context/AppContext";
import { getMovieDetail, searchMovies } from "../../services/tauriApi";
import { createParty, isPartyCode, parsePartyInvite, type PartyCapacity } from "../../services/watchParty";
import type { MovieDetail, MovieSummary } from "../../types/movie";
import { validPartyMedia } from "./PartyScreen";

export const partyReturnKey = "rustmovie:watch-party-return";
export const partyUrl = (code: string) => `/xem-chung/${code}`;
export const errorText = (error: unknown) => error instanceof Error ? error.message : "Không thực hiện được. Anh thử lại nhé.";

export function rememberPartyLogin(path: string) {
  try { sessionStorage.setItem(partyReturnKey, JSON.stringify({ path, time: Date.now() })); } catch { /* Authentication remains usable without storage. */ }
}

type Choice = { source: number; episode: number; label: string; slug: string };
export function episodeKey(slug: string, idx: number) { return slug || `index-${idx}`; }

const choicesFor = (movie: MovieDetail | null): Choice[] => movie?.episodes.flatMap((server, source) =>
  server.serverData.flatMap((episode, index) => validPartyMedia(episode.linkM3u8)
    ? [{ source, episode: index, label: `${episode.name} · ${server.serverName.replace(/^\[|\]$/g, "")}`, slug: episodeKey(episode.slug, index) }]
    : [])) ?? [];

const capacities = [2, 3, 10] as const;
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
function localDateInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

export function PartyLobby() {
  const { user, authLoading, setAuthModalOpen } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initialSlug = params.get("phim") ?? "";
  const requestedSource = params.get("nguon") ?? "";
  const requestedEpisode = params.get("tap") ?? "";
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MovieSummary[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchedTerm, setSearchedTerm] = useState("");
  const [searchError, setSearchError] = useState(false);
  const [slug, setSlug] = useState(initialSlug);
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [filmError, setFilmError] = useState("");
  const [loadingMovie, setLoadingMovie] = useState(false);
  const [selection, setSelection] = useState("");
  const [capacity, setCapacity] = useState<PartyCapacity>(3);
  const [starts, setStarts] = useState(() => localDateInput(new Date(Date.now() + 5 * 60_000)));
  const [invite, setInvite] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const q = query.trim();
    setSearchError(false);
    if (q.length < 2) { setResults([]); setSearching(false); setSearchedTerm(""); return; }
    setSearching(true);
    const timer = window.setTimeout(() => {
      void searchMovies(q, { page: 1, limit: 8 }).then(({ items }) => {
        if (active) { setResults(items.slice(0, 8)); setSearchedTerm(q); }
      }).catch(() => { if (active) { setResults([]); setSearchError(true); } })
        .finally(() => { if (active) setSearching(false); });
    }, 300);
    return () => { active = false; window.clearTimeout(timer); };
  }, [query]);

  useEffect(() => {
    let active = true;
    setMovie(null);
    setSelection("");
    setFilmError("");
    if (!slug) { setLoadingMovie(false); return; }
    setLoadingMovie(true);
    void getMovieDetail(slug).then((selectedMovie) => {
      if (!active) return;
      const options = choicesFor(selectedMovie);
      const first = options.find((option) => slug === initialSlug && String(option.source) === requestedSource &&
        (option.slug === requestedEpisode || String(option.episode) === requestedEpisode)) ?? options[0];
      setSelection(first ? `${first.source}:${first.episode}` : "");
      setMovie(selectedMovie);
      if (!first) setFilmError("Phim này không có nguồn phát trực tiếp hỗ trợ đồng bộ.");
    }).catch(() => { if (active) setFilmError("Không tải được dữ liệu phim. Thử chọn phim khác nhé."); })
      .finally(() => { if (active) setLoadingMovie(false); });
    return () => { active = false; };
  }, [slug, initialSlug, requestedSource, requestedEpisode]);

  const options = choicesFor(movie);
  const chosen = options.find(({ source, episode }) => `${source}:${episode}` === selection);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem("");
    if (!user) {
      rememberPartyLogin(`/xem-chung${params.size ? `?${params}` : ""}`);
      setAuthModalOpen(true);
      return;
    }
    if (!movie || !chosen || busy) return;
    const time = new Date(starts);
    if (!Number.isFinite(time.getTime()) || time.getTime() <= Date.now()) { setProblem("Chọn giờ chiếu trong tương lai nhé."); return; }
    setBusy(true);
    try {
      const code = await createParty({
        movieSlug: movie.slug, movieTitle: movie.name, episodeSlug: chosen.slug,
        sourceKey: String(chosen.source), startsAt: time.toISOString(), capacity,
      });
      if (!isPartyCode(code)) throw new Error("Máy chủ chưa trả về mã phòng hợp lệ.");
      navigate(partyUrl(code));
    } catch (error) { setProblem(errorText(error)); }
    finally { setBusy(false); }
  }

  return <div className="party-lobby">
    <header className="party-lobby-hero">
      <div>
        <span className="party-kicker"><FilmSlateIcon size={19} aria-hidden /> RustMovie · Xem chung</span>
        <h1>Một suất chiếu.<br />Nhiều người cùng xem.</h1>
        <p>Đặt giờ, gửi vé cho bạn bè rồi chọn chỗ trong rạp. Phim chạy cùng một mốc thời gian cho cả phòng.</p>
      </div>
      <form className="party-invite" aria-label="Vào phòng bằng vé mời" onSubmit={(event) => {
        event.preventDefault();
        const code = parsePartyInvite(invite);
        if (code) navigate(partyUrl(code));
        else setInviteError("Link hoặc mã phòng chưa đúng.");
      }}>
        <TicketIcon weight="duotone" size={25} aria-hidden />
        <label htmlFor="party-invite">Đã có vé mời?</label>
        <div><input id="party-invite" value={invite} onChange={(event) => { setInvite(event.target.value); setInviteError(""); }}
          maxLength={300} placeholder="Dán link hoặc mã phòng" autoComplete="off" spellCheck={false} />
          <button type="submit" aria-label="Mở phòng từ vé mời"><ArrowRightIcon size={20} aria-hidden /></button>
        </div>
        {inviteError && <small role="alert">{inviteError}</small>}
      </form>
    </header>

    <form className="party-create" onSubmit={(event) => void submit(event)}>
      <div className="party-create-info"><span className="party-kicker">Suất chiếu riêng</span><h2>Tạo phòng</h2>
        <p>Phòng chỉ vào được bằng vé mời. Khách cần đăng nhập để giữ ghế và trò chuyện.</p></div>
      <div className="party-create-fields">
        <label htmlFor="party-search">Chọn phim</label>
        {movie ? <div className="party-selected">
          {validPartyMedia(movie.posterUrl) && <img alt="" src={movie.posterUrl} />}
          <div><strong>{movie.name}</strong><small>{movie.year ?? movie.originName}</small></div>
          <button type="button" onClick={() => { setSlug(""); setQuery(""); setProblem(""); }}>Đổi phim</button>
        </div> : <>
          <div className="party-catalog-query"><MagnifyingGlassIcon size={19} aria-hidden />
            <input id="party-search" value={query} placeholder="Tìm tên phim…" autoComplete="off" maxLength={100}
              onChange={(event) => setQuery(event.target.value)} />
          </div>
          {searching || loadingMovie ? <p role="status">Đang tìm phim…</p>
            : query.trim().length >= 2 && searchError ? <p role="alert">Chưa tải được danh mục phim.</p>
              : searchedTerm === query.trim() && results.length === 0 && searchedTerm && <p>Không tìm thấy phim.</p>}
          {!searching && !loadingMovie && results.length > 0 && searchedTerm === query.trim() &&
            <ul className="party-search-results">{results.map((item) => <li key={item.slug}>
              <button type="button" onClick={() => { setSlug(item.slug); setQuery(""); setProblem(""); }}>{item.name}<small>{item.year}</small></button>
            </li>)}</ul>}
        </>}
        {filmError && <p role="alert">{filmError} {!movie && <button type="button" onClick={() => setSlug("")}>Chọn phim khác</button>}</p>}
        {movie && !!options.length && <label className="party-field">Tập và nguồn phát
          <select value={selection} onChange={(event) => setSelection(event.target.value)}>
            {options.map((option) => <option key={`${option.source}:${option.episode}`} value={`${option.source}:${option.episode}`}>{option.label}</option>)}
          </select>
        </label>}
        <fieldset className="party-capacity">
          <legend>Số ghế (tính cả chủ phòng)</legend>
          <div>{capacities.map((size) => <label key={size}>
            <input type="radio" name="party-size" checked={capacity === size} onChange={() => setCapacity(size)} />
            <span><strong>{size}</strong> ghế</span>
          </label>)}</div>
        </fieldset>
        <label className="party-field">Giờ khởi chiếu <small>{zone}</small>
          <input type="datetime-local" required value={starts} onChange={(event) => setStarts(event.target.value)} />
        </label>
        {problem && <p role="alert" className="party-error">{problem}</p>}
        <button type="submit" className="party-primary"
          disabled={busy || authLoading || (!!user && (!movie || !chosen))}>
          {busy ? "Đang tạo…" : user ? "Tạo phòng và nhận vé mời" : "Đăng nhập để tạo phòng"} <ArrowRightIcon size={18} aria-hidden />
        </button>
      </div>
    </form>
  </div>;
}
