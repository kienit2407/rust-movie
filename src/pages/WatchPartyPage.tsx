import { Button } from "../components/reui/watch-primitives";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftIcon, ArmchairIcon, ClockIcon, FilmStripIcon, LinkIcon, MagnifyingGlassIcon, SignOutIcon, SlidersHorizontalIcon, TicketIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { useApp } from "../context/AppContext";
import { getMovieDetail, isTauriRuntime } from "../services/tauriApi";
import { changePartyEpisode, changePartyMedia, choosePartySeat, isPartyCode, joinParty, leaveParty, playbackPosition, sendPartyChat, setPartyPlayback, startParty } from "../services/watchParty";
import { CinemaStage } from "../components/watch-party/CinemaStage";
import { PartyChat } from "../components/watch-party/PartyChat";
import { PartyScreen, validPartyMedia } from "../components/watch-party/PartyScreen";
import { errorText, PartyLobby, partyUrl, rememberPartyLogin } from "../components/watch-party/PartyLobby";
import { usePartyRoom } from "../components/watch-party/usePartyRoom";
import { episodeKey, PartyCatalog } from "../components/watch-party/PartyCatalog";
import "../styles/watch-party.css";

function InviteBanner({ title, detail, children }: { title: string; detail: string; children?: React.ReactNode }) {
  return <div className="party-entry">
    <Link to="/xem-chung" className="party-soft"><ArrowLeftIcon size={17} aria-hidden /> Sảnh rạp</Link>
    <section>
      <span className="party-kicker"><TicketIcon size={21} aria-hidden /> RustMovie · Vé xem chung</span>
      <h1>{title}</h1><p>{detail}</p>{children}
    </section>
  </div>;
}

function PartyRoom({ code, viewerId }: { code: string; viewerId: string }) {
  const navigate = useNavigate();
  const { reading, accept, problem, stale, connected, reconnect } = usePartyRoom(code, viewerId);
  const room = reading?.room;
  const movieSlug = room?.movieSlug;
  const sourceKey = room?.sourceKey;
  const episode = room?.episodeSlug;
  const mediaKey = JSON.stringify([movieSlug, sourceKey, episode]);
  const [media, setMedia] = useState<{ key?: string; url?: string; poster?: string; episodeLabel?: string; status: "loading" | "ready" | "missing" }>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [pendingSeat, setPendingSeat] = useState<number | null>(null);
  const [problemText, setProblemText] = useState("");
  const [toast, setToast] = useState("");
  const [shareFallback, setShareFallback] = useState("");
  const [catalogOpen, setCatalogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [clientTime, setClientTime] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setClientTime(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!movieSlug || sourceKey == null || episode == null) return;
    let active = true;
    setMedia({ status: "loading", key: mediaKey });
    void getMovieDetail(movieSlug).then((movie) => {
      if (!active) return;
      const server = movie.episodes[Number(sourceKey)];
      const selected = server?.serverData.find((item, index) => episodeKey(item.slug, index) === episode);
      setMedia({ key: mediaKey, url: selected?.linkM3u8, episodeLabel: selected?.name, poster: movie.thumbUrl || movie.posterUrl,
        status: validPartyMedia(selected?.linkM3u8) ? "ready" : "missing" });
    }).catch(() => { if (active) setMedia({ key: mediaKey, status: "missing" }); });
    return () => { active = false; };
  }, [mediaKey, movieSlug, sourceKey, episode]);

  if (!room || !reading) {
    const canJoin = problem?.code === "watch_party_not_member";
    const finished = problem?.code === "watch_party_closed" || problem?.code === "watch_party_not_found";
    return <InviteBanner
      title={canJoin ? "Vé vào rạp" : finished ? "Phòng không còn mở" : problem ? "Chưa kết nối được phòng" : "Đang mở cửa rạp…"}
      detail={canJoin ? "Vào phòng để chọn ghế và xem cùng mọi người." : problem?.message ?? "Đang xác minh mã mời."}>
      {problemText && <p className="party-error" role="alert">{problemText}</p>}
      {canJoin ? <Button type="button" className="party-primary" disabled={busy} onClick={async () => {
        setBusy(true); setProblemText("");
        try { accept(await joinParty(code)); } catch (error) { setProblemText(errorText(error)); }
        finally { setBusy(false); }
      }}>{busy ? "Đang vào…" : "Vào phòng"}</Button> : problem && !finished && <Button type="button" className="party-soft" onClick={reconnect}>Thử lại</Button>}
    </InviteBanner>;
  }

  const isHost = room.hostId === viewerId;
  const seat = room.members.find((item) => item.userId === viewerId)?.seat ?? null;
  const now = clientTime + reading.clockOffset;
  const started = now >= Date.parse(room.startsAt);
  const current = playbackPosition(room.playback, now);
  const selectedMedia = media.key === mediaKey ? media : { status: "loading" as const };
  const activeEpisode = selectedMedia.episodeLabel?.trim();
  const hour = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "short" }).format(new Date(room.startsAt));

  async function changePlayback(playing: boolean, position: number) {
    setBusy(true); setProblemText("");
    try { accept(await setPartyPlayback(code, playing, Math.max(0, position))); }
    catch (error) { setProblemText(errorText(error)); }
    finally { setBusy(false); }
  }

  return <div className="party-room">
    <header className="party-room-header">
      <Link to="/xem-chung" className="party-soft"><ArrowLeftIcon size={18} aria-hidden /> Sảnh rạp</Link>
      <div className="party-room-title"><span className="party-kicker">Phòng xem chung</span><h1>{room.movieTitle}</h1></div>
      <Button type="button" className="party-soft" aria-haspopup="dialog" onClick={() => setCatalogOpen(true)}>
        <MagnifyingGlassIcon size={18} aria-hidden /> Tìm phim
      </Button>
      <Button type="button" className="party-soft" onClick={async () => {
        const base = isTauriRuntime() ? "https://rustmovie.cv/" : `${window.location.origin}${window.location.pathname}`;
        const url = `${base}#${partyUrl(code)}`;
        try { await navigator.clipboard.writeText(url); setShareFallback(""); setToast("Đã chép vé mời."); }
        catch { setShareFallback(url); setToast("Chưa chép tự động được. Anh có thể chép link bên dưới."); }
      }}><LinkIcon size={17} aria-hidden /> Chép vé mời</Button>
    </header>
    {shareFallback && <input className="party-share-fallback" aria-label="Link vé mời" readOnly value={shareFallback} onFocus={(event) => event.currentTarget.select()} />}
    <div className="party-room-meta">
      <span data-screening={started || undefined}><ClockIcon size={16} aria-hidden /> {started ? "Đã đến giờ chiếu" : "Đang chờ suất chiếu"}</span>
      <time dateTime={room.startsAt}>{hour}</time>
      {activeEpisode && !/^(full|trọn bộ)$/i.test(activeEpisode) && <span><FilmStripIcon size={16} aria-hidden />
        {/^[\d]+$/.test(activeEpisode) ? `Tập ${activeEpisode}` : activeEpisode}</span>}
      <span><UsersThreeIcon size={17} aria-hidden /> {room.members.length}/{room.capacity} người</span>
      <span><ArmchairIcon size={16} aria-hidden /> {seat ? `Ghế ${seat > 5 ? "B" : "A"}${String(seat > 5 ? seat - 5 : seat).padStart(2, "0")}` : "Chưa chọn ghế"}</span>
      <span className="party-connection" data-live={connected && !stale || undefined}>{stale ? "Đang kết nối lại…" : connected ? "Trực tiếp" : "Đang đồng bộ"}</span>
    </div>
    {stale && <p className="party-error" role="status">Chưa cập nhật được trạng thái phòng. <Button type="button" onClick={reconnect}>Kết nối lại</Button></p>}
    <div className="party-auditorium">
      <CinemaStage capacity={room.capacity} members={room.members} viewerId={viewerId} pendingSeat={pendingSeat}
        screen={<PartyScreen reading={reading} now={now} source={selectedMedia.url} poster={selectedMedia.poster} sourceStatus={selectedMedia.status} />}
        onChooseSeat={async (picked) => {
          if (pendingSeat != null || picked === seat) return;
          setPendingSeat(picked); setProblemText("");
          try { accept(await choosePartySeat(code, picked)); }
          catch (error) { setProblemText(errorText(error)); }
          finally { setPendingSeat(null); }
        }} />
      <div className="party-chat-anchor">
        <PartyChat messages={room.messages} viewerId={viewerId}
          onSend={async (body) => { accept(await sendPartyChat(code, body)); }} />
      </div>
    </div>
    <div className="party-room-bottom">
      <div className="party-room-tools">
        {problemText && <p className="party-error" role="alert">{problemText}</p>}
        {isHost && <div className="party-host-controls" aria-label="Điều khiển màn chiếu dành cho chủ phòng">
          <span>Chủ phòng</span>
          <Button className="party-soft" type="button" disabled={busy || stale} aria-haspopup="dialog"
            onClick={() => setSettingsOpen(true)}><SlidersHorizontalIcon size={17} aria-hidden /> Tập và nguồn</Button>
          {!started ? <Button type="button" className="party-soft" disabled={busy || stale} onClick={async () => {
            setBusy(true); setProblemText("");
            try { accept(await startParty(code)); setToast("Đã mở màn chiếu."); }
            catch (error) { setProblemText(errorText(error)); }
            finally { setBusy(false); }
          }}>Chiếu ngay</Button> : <>
            <Button className="party-soft" type="button" disabled={busy || stale}
              onClick={() => void changePlayback(room.playback.playing, current - 10)} aria-label="Tua lùi 10 giây">−10s</Button>
            <Button className="party-soft" type="button" disabled={busy || stale}
              onClick={() => void changePlayback(!room.playback.playing, current)}>{room.playback.playing ? "Tạm dừng cả phòng" : "Phát cho cả phòng"}</Button>
            <Button className="party-soft" type="button" disabled={busy || stale}
              onClick={() => void changePlayback(room.playback.playing, current + 10)} aria-label="Tua tới 10 giây">+10s</Button>
          </>}
        </div>}
        {!isHost && started && <p>Chủ phòng điều khiển phát và tua để cả rạp xem cùng mốc.</p>}
        {toast && <p role="status">{toast}</p>}
        {confirmClose && <p role="alert">Đóng phòng sẽ kết thúc suất chiếu của mọi người.</p>}
        <Button type="button" className="party-soft party-leave" disabled={busy} onClick={async () => {
          if (isHost && !confirmClose) { setConfirmClose(true); return; }
          setBusy(true); setProblemText("");
          try { await leaveParty(code); navigate("/xem-chung", { replace: true }); }
          catch (error) { setProblemText(errorText(error)); }
          finally { setBusy(false); }
        }}><SignOutIcon size={18} aria-hidden /> {isHost ? confirmClose ? "Xác nhận đóng phòng" : "Đóng phòng" : "Rời phòng"}</Button>
        {confirmClose && <Button type="button" className="party-soft" onClick={() => setConfirmClose(false)}>Hủy</Button>}
      </div>
    </div>
    {catalogOpen && <PartyCatalog confirmLabel="Đổi phim cho cả phòng" onDismiss={() => setCatalogOpen(false)}
      browseReason={started ? "Suất chiếu đã bắt đầu. Có thể xem kho phim, nhưng không thể đổi suất này." : "Chỉ chủ phòng mới được đổi phim cho suất chiếu."}
      onChoose={isHost && !started ? async (film, choice) => {
        accept(await changePartyMedia(code, { movieSlug: film.slug, movieTitle: film.name, episodeSlug: choice.slug, sourceKey: String(choice.source) }));
        setToast("Đã đổi phim cho cả phòng.");
      } : undefined} />}
    {settingsOpen && <PartyCatalog fixedMovie={{ slug: room.movieSlug, name: room.movieTitle, posterUrl: selectedMedia.poster }}
      current={{ sourceKey: room.sourceKey, episodeSlug: room.episodeSlug }}
      confirmLabel="Đổi tập/nguồn cho cả phòng" onDismiss={() => setSettingsOpen(false)}
      onChoose={async (_movie, choice) => {
        accept(await changePartyEpisode(code, choice.slug, String(choice.source)));
        setToast("Đã cập nhật tập và nguồn cho cả phòng.");
      }} />}
  </div>;
}

export default function WatchPartyPage() {
  const { code } = useParams<{ code?: string }>();
  const { user, authLoading, setAuthModalOpen } = useApp();
  if (!code) return <PartyLobby />;
  if (!isPartyCode(code)) return <InviteBanner title="Vé không hợp lệ" detail="Kiểm tra lại mã phòng hoặc xin link mới từ chủ phòng." />;
  if (!user) return <InviteBanner title={authLoading ? "Đang xác minh…" : "Vé vào rạp"} detail={authLoading ? "Đang kiểm tra phiên đăng nhập." : "Đăng nhập để chọn ghế và cùng xem."}>
    {!authLoading && <Button type="button" className="party-primary" onClick={() => {
      rememberPartyLogin(partyUrl(code));
      setAuthModalOpen(true);
    }}>Đăng nhập để vào phòng</Button>}
  </InviteBanner>;
  return <PartyRoom key={`${code}:${user.id}`} code={code.toLowerCase()} viewerId={user.id} />;
}
