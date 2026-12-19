import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ArrowRightIcon, ArmchairIcon, ClockIcon, FilmSlateIcon, MagnifyingGlassIcon, TicketIcon, SlidersHorizontalIcon, XIcon } from "@phosphor-icons/react";
import { useApp } from "../../context/AppContext";
import { getMovieDetail } from "../../services/tauriApi";
import { cancelParty, createParty, isPartyCode, joinParty, parsePartyInvite, PartyError, readOwnedParty, type OwnedParty, type PartyCapacity } from "../../services/watchParty";
import type { MovieDetail } from "../../types/movie";
import { validPartyMedia } from "./PartyScreen";
import { PartyCatalog, partyMovieChoices } from "./PartyCatalog";
import CrabLoading from "../CrabLoading";
import { GlassSelect } from "../GlassSelect";
import { Button, Input } from "../reui/watch-primitives";

export const partyReturnKey = "rustmovie:watch-party-return";
export const partyUrl = (code: string) => `/xem-chung/${code}`;
export const errorText = (error: unknown) => error instanceof Error ? error.message : "Không thực hiện được. Anh thử lại nhé.";

export function rememberPartyLogin(path: string) {
  try { sessionStorage.setItem(partyReturnKey, JSON.stringify({ path, time: Date.now() })); } catch { /* Authentication remains usable without storage. */ }
}

const compactLobbyQuery = "(max-width: 640px) and (max-height: 785px), (max-height: 570px)";
const compactLobbySnapshot = () => window.matchMedia(compactLobbyQuery).matches;
function subscribeToCompactLobby(onChange: () => void) {
  const media = window.matchMedia(compactLobbyQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const capacities = [2, 3, 10] as const;
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const twoDigits = (value: number) => String(value).padStart(2, "0");
const hours = Array.from({ length: 24 }, (_, i) => ({ value: twoDigits(i), label: twoDigits(i) }));
const minutes = Array.from({ length: 60 }, (_, i) => ({ value: twoDigits(i), label: twoDigits(i) }));
function localDateInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

type OwnerCheck =
  | { userId: string; status: "loading" }
  | { userId: string; status: "ready"; room: OwnedParty | null }
  | { userId: string; status: "error"; message: string };

const showtimeLabel = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" });

function OwnerRoomCard({ room, onGone, onEnter }: { room: OwnedParty; onGone: (focusForm: boolean) => void; onEnter: () => void }) {
  const [poster, setPoster] = useState("");
  const [open, setOpen] = useState(false);
  const [working, setWorking] = useState(false);
  const [entering, setEntering] = useState(false);
  const [problem, setProblem] = useState("");
  useEffect(() => {
    let active = true;
    setPoster("");
    void getMovieDetail(room.movieSlug).then((detail) => {
      if (active && validPartyMedia(detail.posterUrl)) setPoster(detail.posterUrl);
    }).catch(() => {});
    return () => { active = false; };
  }, [room.movieSlug]);

  async function reenterRoom() {
    setEntering(true); setProblem("");
    try {
      await joinParty(room.code);
      onEnter();
    } catch (error) {
      if (error instanceof PartyError && ["watch_party_closed", "watch_party_not_found"].includes(error.code)) onGone(true);
      else setProblem(errorText(error));
    } finally { setEntering(false); }
  }

  async function closeOwnedRoom() {
    setWorking(true); setProblem("");
    try {
      await cancelParty(room.code);
      setOpen(false);
      onGone(true);
    } catch (error) {
      if (error instanceof PartyError && ["watch_party_closed", "watch_party_not_found"].includes(error.code)) {
        setOpen(false); onGone(true);
      } else setProblem(errorText(error));
    } finally { setWorking(false); }
  }

  return <section className="party-owned-room" aria-labelledby="party-owned-heading">
    <div className="party-owned-poster">{poster ? <img alt="" src={poster} /> : <FilmSlateIcon size={32} weight="duotone" aria-hidden />}</div>
    <div className="party-owned-info">
      <h2 id="party-owned-heading">Phòng của anh</h2>
      <p className="party-owned-title" title={room.movieTitle}>{room.movieTitle}</p>
      <div className="party-owned-meta">
        <span><ClockIcon size={16} aria-hidden /> <time dateTime={room.startsAt}>{showtimeLabel.format(new Date(room.startsAt))}</time></span>
        <span><ArmchairIcon size={17} aria-hidden /> {room.capacity} ghế</span>
      </div>
      <div className="party-owned-actions">
        <Button className="party-primary" disabled={entering} onClick={() => void reenterRoom()}>
          {entering ? "Đang vào phòng…" : "Vào lại phòng"} <ArrowRightIcon size={17} aria-hidden />
        </Button>
        <Dialog.Root open={open} onOpenChange={(next) => { if (!working) { setOpen(next); if (next) setProblem(""); } }}>
          <Dialog.Trigger asChild><Button className="party-soft" disabled={entering}>Hủy phòng hiện tại</Button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="party-panel-overlay" />
            <Dialog.Content className="party-panel party-close-dialog" role="alertdialog">
              <Dialog.Title>Hủy phòng hiện tại?</Dialog.Title>
              <Dialog.Description>Suất chiếu sẽ kết thúc với mọi người. Sau đó anh có thể tạo phòng mới.</Dialog.Description>
              {problem && <p className="party-error" role="alert">{problem}</p>}
              <div className="party-close-actions">
                <Dialog.Close asChild><Button className="party-soft" disabled={working}>Giữ phòng</Button></Dialog.Close>
                <Button className="party-close-danger" disabled={working} onClick={() => void closeOwnedRoom()}>
                  {working ? "Đang hủy…" : "Xác nhận hủy"}
                </Button>
              </div>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </div>
      {!open && problem && <p className="party-error" role="alert">{problem}</p>}
    </div>
  </section>;
}

export function PartyLobby() {
  const { user, authLoading, setAuthModalOpen } = useApp();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const initialSlug = params.get("phim") ?? "";
  const requestedSource = params.get("nguon") ?? "";
  const requestedEpisode = params.get("tap") ?? "";
  const viewerId = user?.id;
  const [ownerCheck, setOwnerCheck] = useState<OwnerCheck>();
  const [ownerRevision, setOwnerRevision] = useState(0);
  const formHeading = useRef<HTMLHeadingElement>(null);
  const focusAfterCancel = useRef(false);
  const owner = ownerCheck?.userId === viewerId ? ownerCheck : undefined;
  const ownedRoom = owner?.status === "ready" ? owner.room : null;
  const checkingOwner = authLoading || (!!viewerId && (!owner || owner.status === "loading"));
  const ownerIssue = viewerId && owner?.status === "error" ? owner.message : "";
  const showCreate = !checkingOwner && !ownerIssue && !ownedRoom;

  function refreshOwner(afterCancel = false) {
    if (!viewerId) return;
    focusAfterCancel.current = afterCancel;
    setOwnerCheck({ userId:viewerId, status:"loading" });
    setOwnerRevision((value) => value + 1);
  }

  useEffect(() => {
    if (!viewerId) return;
    let active = true;
    let openRoom = false;
    let request: AbortController | undefined;
    const check = () => {
      if (request) return;
      const controller = new AbortController();
      request = controller;
      void readOwnedParty(controller.signal).then((room) => {
        if (!active) return;
        openRoom = !!room;
        setOwnerCheck({ userId:viewerId, status:"ready", room });
      }).catch((error) => {
        if (active) setOwnerCheck({ userId:viewerId, status:"error", message:errorText(error) });
      }).finally(() => { if (request === controller) request = undefined; });
    };
    check();
    const poll = window.setInterval(() => { if (openRoom && !document.hidden) check(); }, 30_000);
    const onVisible = () => { if (!document.hidden) check(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      request?.abort();
      window.clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [viewerId, ownerRevision]);

  useEffect(() => {
    if (showCreate && focusAfterCancel.current) {
      focusAfterCancel.current = false;
      formHeading.current?.focus({ preventScroll:true });
    }
  }, [showCreate]);

  const [catalogOpen, setCatalogOpen] = useState(false);
  const [movie, setMovie] = useState<MovieDetail | null>(null);
  const [filmError, setFilmError] = useState("");
  const [loadingMovie, setLoadingMovie] = useState(false);
  const [selection, setSelection] = useState("");
  const compactLobby = useSyncExternalStore(subscribeToCompactLobby, compactLobbySnapshot);
  const [slotOpen, setSlotOpen] = useState(false);
  const [slotContent, setSlotContent] = useState<HTMLDivElement | null>(null);
  const [capacity, setCapacity] = useState<PartyCapacity>(3);
  const [showtime, setShowtime] = useState<"schedule" | "now">("schedule");
  const [starts, setStarts] = useState(() => localDateInput(new Date(Date.now() + 5 * 60_000)));
  const [dayOptions] = useState(() => Array.from({ length: 8 }, (_, i) => {
    const day = new Date();
    day.setDate(day.getDate() + i);
    return {
      value: localDateInput(day).slice(0, 10),
      label: i === 0 ? "Hôm nay" : i === 1 ? "Ngày mai" : new Intl.DateTimeFormat("vi-VN", { weekday:"short", month:"2-digit", day:"2-digit" }).format(day),
    };
  }));
  const [day, hour, minute] = starts.match(/^(.*)T(\d{2}):(\d{2})$/)?.slice(1) ?? ["", "", ""];
  const [invite, setInvite] = useState("");
  const [inviteError, setInviteError] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    setMovie(null);
    setSelection("");
    setFilmError("");
    if (!initialSlug) { setLoadingMovie(false); return; }
    setLoadingMovie(true);
    void getMovieDetail(initialSlug).then((selectedMovie) => {
      if (!active) return;
      const options = partyMovieChoices(selectedMovie);
      const first = options.find((option) => String(option.source) === requestedSource &&
        (option.slug === requestedEpisode || String(option.episode) === requestedEpisode)) ?? options[0];
      setSelection(first ? `${first.source}:${first.episode}` : "");
      setMovie(selectedMovie);
      if (!first) setFilmError("Phim này không có nguồn phát trực tiếp hỗ trợ đồng bộ.");
    }).catch(() => { if (active) setFilmError("Không tải được dữ liệu phim. Thử chọn phim khác nhé."); })
      .finally(() => { if (active) setLoadingMovie(false); });
    return () => { active = false; };
  }, [initialSlug, requestedSource, requestedEpisode]);

  const options = partyMovieChoices(movie);
  const chosen = options.find(({ source, episode }) => `${source}:${episode}` === selection);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setProblem("");
    if (!user) {
      rememberPartyLogin(`/xem-chung${params.size ? `?${params}` : ""}`);
      setAuthModalOpen(true);
      return;
    }
    if (!showCreate || !movie || !chosen || busy) return;
    const time = showtime === "now" ? new Date() : new Date(starts);
    if (!Number.isFinite(time.getTime()) || (showtime === "schedule" && time.getTime() <= Date.now())) { setProblem("Chọn giờ chiếu trong tương lai nhé."); return; }
    setBusy(true);
    try {
      const code = await createParty({
        movieSlug: movie.slug, movieTitle: movie.name, episodeSlug: chosen.slug,
        sourceKey: String(chosen.source), startsAt: time.toISOString(), capacity,
      });
      if (!isPartyCode(code)) throw new Error("Máy chủ chưa trả về mã phòng hợp lệ.");
      navigate(partyUrl(code));
    } catch (error) {
      if (error instanceof PartyError && error.code === "watch_party_owner_has_room") refreshOwner();
      else setProblem(errorText(error));
    } finally { setBusy(false); }
  }

  const slotFields = <>
        <fieldset className="party-capacity">
          <legend>Số ghế (tính cả chủ phòng)</legend>
          <div>{capacities.map((size) => <label key={size}>
            <input type="radio" name="party-size" checked={capacity === size} onChange={() => setCapacity(size)} />
            <span><strong>{size}</strong> ghế</span>
          </label>)}</div>
        </fieldset>
        <fieldset className="party-capacity">
          <legend>Giờ chiếu</legend>
          <div>
            <label><input type="radio" name="party-showtime" checked={showtime === "schedule"} onChange={() => setShowtime("schedule")} /><span>Hẹn giờ</span></label>
            <label><input type="radio" name="party-showtime" checked={showtime === "now"} onChange={() => setShowtime("now")} /><span>Chiếu ngay</span></label>
          </div>
        </fieldset>
        {showtime === "schedule" && <div className="party-field">Ngày và giờ <small>{zone}</small>
          <div className="party-showtime-grid">
            <GlassSelect value={day} options={dayOptions} ariaLabel="Ngày chiếu" portalContainer={compactLobby ? slotContent : undefined} className="party-library-select" onChange={(value) => setStarts(`${value}T${hour}:${minute}`)} />
            <GlassSelect value={hour} options={hours} ariaLabel="Giờ chiếu" portalContainer={compactLobby ? slotContent : undefined} className="party-library-select" onChange={(value) => setStarts(`${day}T${value}:${minute}`)} />
            <GlassSelect value={minute} options={minutes} ariaLabel="Phút chiếu" portalContainer={compactLobby ? slotContent : undefined} className="party-library-select" onChange={(value) => setStarts(`${day}T${hour}:${value}`)} />
          </div>
        </div>}
  </>;

  return <div className="party-lobby">
    <header className="party-lobby-hero">
      <div className="party-hero-copy">
        <span className="party-kicker"><FilmSlateIcon size={19} aria-hidden /> RustMovie · Xem chung</span>
        <h1>Một suất chiếu.<br /> Nhiều người cùng xem.</h1>
        <p>Đặt giờ, gửi vé cho bạn bè rồi chọn chỗ trong rạp. Phim chạy cùng một mốc thời gian cho cả phòng.</p>
      </div>
      {!ownedRoom && <form className="party-invite" aria-label="Vào phòng bằng vé mời" onSubmit={(event) => {
        event.preventDefault();
        const code = parsePartyInvite(invite);
        if (code) navigate(partyUrl(code));
        else setInviteError("Link hoặc mã phòng chưa đúng.");
      }}>
        <label htmlFor="party-invite"><TicketIcon weight="duotone" size={22} aria-hidden /> Đã có vé mời?</label>
        <div><Input id="party-invite" value={invite} onChange={(event) => { setInvite(event.target.value); setInviteError(""); }}
          maxLength={300} placeholder="Dán link hoặc mã phòng" autoComplete="off" spellCheck={false} />
          <Button type="submit" aria-label="Mở phòng từ vé mời"><ArrowRightIcon size={20} aria-hidden /></Button>
        </div>
        {inviteError && <small role="alert">{inviteError}</small>}
      </form>}
    </header>

    {checkingOwner && <div className="party-owner-state"><CrabLoading compact label="Đang kiểm tra phòng của anh…" /></div>}
    {ownerIssue && <div className="party-owner-state"><p role="alert">{ownerIssue}</p>
      <Button className="party-soft" onClick={() => refreshOwner()}>Kiểm tra lại phòng</Button></div>}
    {ownedRoom && <OwnerRoomCard key={ownedRoom.code} room={ownedRoom} onGone={refreshOwner} onEnter={() => navigate(partyUrl(ownedRoom.code))} />}
    {showCreate && <form className="party-create" onSubmit={(event) => void submit(event)}>
      <div className="party-create-info">
        <span className="party-kicker">Suất chiếu riêng</span>
        <h2 ref={formHeading} tabIndex={-1}>Tạo phòng</h2>
        <p>Phòng chỉ vào được bằng vé mời. Khách cần đăng nhập để giữ ghế và trò chuyện.</p>
      </div>
      <div className="party-create-fields" role="region" aria-label="Thiết lập suất chiếu">
        <section className="party-create-group" aria-label="Chọn phim">
        <div className="party-library-trigger">
          <strong>Phim chiếu</strong>
          <Button type="button" className="party-soft" aria-haspopup="dialog" disabled={loadingMovie} onClick={() => setCatalogOpen(true)}>
            <MagnifyingGlassIcon size={19} aria-hidden /> {movie ? "Tìm phim khác" : "Tìm phim"}
          </Button>
        </div>
        {movie ? <div className="party-selected">
          {validPartyMedia(movie.posterUrl) && <img alt="" src={movie.posterUrl} />}
          <div><strong title={movie.name}>{movie.name}</strong><small>{movie.year ?? movie.originName}</small></div>
        </div> : <p role={loadingMovie ? "status" : undefined}>{loadingMovie ? "Đang chọn phim…" : "Chọn phim từ kho RustMovie."}</p>}
        {filmError && <p role="alert">{filmError}</p>}
        {movie && !!options.length && <div className="party-field">Tập và nguồn phát
          <GlassSelect value={selection} onChange={setSelection} ariaLabel="Tập và nguồn phát" className="party-library-select"
            options={options.map(({ source, episode, label }) => ({ value: `${source}:${episode}`, label }))} />
        </div>}
        </section>
        {compactLobby ? <Dialog.Root open={slotOpen} onOpenChange={setSlotOpen}>
          <Dialog.Trigger asChild><Button className="party-soft party-slot-trigger" type="button" aria-label="Ghế và giờ chiếu">
            <SlidersHorizontalIcon size={17} aria-hidden />
            <span>Ghế và giờ chiếu</span><small>{capacity} ghế · {showtime === "now" ? "Chiếu ngay" : `${hour}:${minute}`}</small>
          </Button></Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="party-panel-overlay" />
            <Dialog.Content ref={setSlotContent} className="party-panel party-close-dialog party-slot-dialog"
              onEscapeKeyDown={(event) => {
                if (slotContent?.querySelector('[aria-haspopup="listbox"][aria-expanded="true"]')) event.preventDefault();
              }}>
              <header><Dialog.Title>Ghế và giờ chiếu</Dialog.Title>
                <Dialog.Close asChild><Button className="party-catalog-icon" aria-label="Đóng cài đặt suất chiếu"><XIcon size={20} aria-hidden /></Button></Dialog.Close>
              </header>
              <Dialog.Description className="sr-only">Chọn số ghế, hẹn giờ hoặc chiếu ngay.</Dialog.Description>
              {slotFields}
              <Dialog.Close asChild><Button type="button" className="party-primary">Xong</Button></Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root> : <section className="party-create-group" aria-label="Ghế và giờ chiếu">{slotFields}</section>}
      </div>
      <div className="party-create-actions">
        {problem && <p role="alert" className="party-error">{problem}</p>}
        <Button type="submit" className="party-primary"
          disabled={busy || authLoading || (!!user && (!movie || !chosen))}>
          {busy ? "Đang tạo…" : user ? "Tạo phòng và nhận vé mời" : "Đăng nhập để tạo phòng"} <ArrowRightIcon size={18} aria-hidden />
        </Button>
      </div>
    </form>}
    {showCreate && catalogOpen && <PartyCatalog onDismiss={() => setCatalogOpen(false)} onChoose={(film, choice) => {
      setMovie(film);
      setSelection(`${choice.source}:${choice.episode}`);
      setFilmError("");
      setProblem("");
    }} />}
  </div>;
}
