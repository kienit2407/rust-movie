import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftIcon, ArmchairIcon, ClockIcon, LinkIcon, SignOutIcon, TicketIcon, UsersThreeIcon } from "@phosphor-icons/react";
import { useApp } from "../context/AppContext";
import { getMovieDetail, isTauriRuntime } from "../services/tauriApi";
import { choosePartySeat, isPartyCode, joinParty, leaveParty, playbackPosition, sendPartyChat, setPartyPlayback } from "../services/watchParty";
import { CinemaStage } from "../components/watch-party/CinemaStage";
import { PartyChat } from "../components/watch-party/PartyChat";
import { PartyScreen, validPartyMedia } from "../components/watch-party/PartyScreen";
import { episodeKey, errorText, PartyLobby, partyUrl, rememberPartyLogin } from "../components/watch-party/PartyLobby";
import { usePartyRoom } from "../components/watch-party/usePartyRoom";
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
  const [media, setMedia] = useState<{ url?: string; poster?: string; status: "loading" | "ready" | "missing" }>({ status: "loading" });
  const [busy, setBusy] = useState(false);
  const [pendingSeat, setPendingSeat] = useState<number | null>(null);
  const [problemText, setProblemText] = useState("");
  const [toast, setToast] = useState("");
  const [shareFallback, setShareFallback] = useState("");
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
    setMedia({ status: "loading" });
    void getMovieDetail(movieSlug).then((movie) => {
      if (!active) return;
      const server = movie.episodes[Number(sourceKey)];
      const selected = server?.serverData.find((item, index) => episodeKey(item.slug, index) === episode);
      setMedia({ url: selected?.linkM3u8, poster: movie.thumbUrl || movie.posterUrl,
        status: validPartyMedia(selected?.linkM3u8) ? "ready" : "missing" });
    }).catch(() => { if (active) setMedia({ status: "missing" }); });
    return () => { active = false; };
  }, [movieSlug, sourceKey, episode]);

  if (!room || !reading) {
    const canJoin = problem?.code === "watch_party_not_member";
    const finished = problem?.code === "watch_party_closed" || problem?.code === "watch_party_not_found";
    return <InviteBanner
      title={canJoin ? "Vé vào rạp" : finished ? "Phòng không còn mở" : problem ? "Chưa kết nối được phòng" : "Đang mở cửa rạp…"}
      detail={canJoin ? "Vào phòng để chọn ghế và xem cùng mọi người." : problem?.message ?? "Đang xác minh mã mời."}>
      {problemText && <p className="party-error" role="alert">{problemText}</p>}
      {canJoin ? <button type="button" className="party-primary" disabled={busy} onClick={async () => {
        setBusy(true); setProblemText("");
        try { accept(await joinParty(code)); } catch (error) { setProblemText(errorText(error)); }
        finally { setBusy(false); }
      }}>{busy ? "Đang vào…" : "Vào phòng"}</button> : problem && !finished && <button type="button" className="party-soft" onClick={reconnect}>Thử lại</button>}
    </InviteBanner>;
  }

  const isHost = room.hostId === viewerId;
  const seat = room.members.find((item) => item.userId === viewerId)?.seat ?? null;
  const now = clientTime + reading.clockOffset;
  const started = now >= Date.parse(room.startsAt);
  const current = playbackPosition(room.playback, now);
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
      <button type="button" className="party-soft" onClick={async () => {
        const base = isTauriRuntime() ? "https://rustmovie.cv/" : `${window.location.origin}${window.location.pathname}`;
        const url = `${base}#${partyUrl(code)}`;
        try { await navigator.clipboard.writeText(url); setShareFallback(""); setToast("Đã chép vé mời."); }
        catch { setShareFallback(url); setToast("Chưa chép tự động được. Anh có thể chép link bên dưới."); }
      }}><LinkIcon size={17} aria-hidden /> Chép vé mời</button>
    </header>
    {shareFallback && <input className="party-share-fallback" aria-label="Link vé mời" readOnly value={shareFallback} onFocus={(event) => event.currentTarget.select()} />}
    <div className="party-room-meta">
      <span data-screening={started || undefined}><ClockIcon size={16} aria-hidden /> {started ? "Đã đến giờ chiếu" : "Đang chờ suất chiếu"}</span>
      <time dateTime={room.startsAt}>{hour}</time>
      <span><UsersThreeIcon size={17} aria-hidden /> {room.members.length}/{room.capacity} người</span>
      <span><ArmchairIcon size={16} aria-hidden /> {seat ? `Ghế ${seat > 5 ? "B" : "A"}${String(seat > 5 ? seat - 5 : seat).padStart(2, "0")}` : "Chưa chọn ghế"}</span>
      <span className="party-connection" data-live={connected && !stale || undefined}>{stale ? "Đang kết nối lại…" : connected ? "Trực tiếp" : "Đang đồng bộ"}</span>
    </div>
    {stale && <p className="party-error" role="status">Chưa cập nhật được trạng thái phòng. <button type="button" onClick={reconnect}>Kết nối lại</button></p>}
    <div className="party-auditorium">
      <CinemaStage capacity={room.capacity} members={room.members} viewerId={viewerId} pendingSeat={pendingSeat}
        screen={<PartyScreen reading={reading} now={now} source={media.url} poster={media.poster} sourceStatus={media.status} />}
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
        {isHost && started && <div className="party-host-controls" aria-label="Điều khiển màn chiếu dành cho chủ phòng">
          <span>Chủ phòng</span>
          <button className="party-soft" type="button" disabled={busy || stale}
            onClick={() => void changePlayback(room.playback.playing, current - 10)} aria-label="Tua lùi 10 giây">−10s</button>
          <button className="party-soft" type="button" disabled={busy || stale}
            onClick={() => void changePlayback(!room.playback.playing, current)}>{room.playback.playing ? "Tạm dừng cả phòng" : "Phát cho cả phòng"}</button>
          <button className="party-soft" type="button" disabled={busy || stale}
            onClick={() => void changePlayback(room.playback.playing, current + 10)} aria-label="Tua tới 10 giây">+10s</button>
        </div>}
        {!isHost && started && <p>Chủ phòng điều khiển phát và tua để cả rạp xem cùng mốc.</p>}
        {toast && <p role="status">{toast}</p>}
        {confirmClose && <p role="alert">Đóng phòng sẽ kết thúc suất chiếu của mọi người.</p>}
        <button type="button" className="party-soft party-leave" disabled={busy} onClick={async () => {
          if (isHost && !confirmClose) { setConfirmClose(true); return; }
          setBusy(true); setProblemText("");
          try { await leaveParty(code); navigate("/xem-chung", { replace: true }); }
          catch (error) { setProblemText(errorText(error)); }
          finally { setBusy(false); }
        }}><SignOutIcon size={18} aria-hidden /> {isHost ? confirmClose ? "Xác nhận đóng phòng" : "Đóng phòng" : "Rời phòng"}</button>
        {confirmClose && <button type="button" className="party-soft" onClick={() => setConfirmClose(false)}>Hủy</button>}
      </div>
    </div>
  </div>;
}

export default function WatchPartyPage() {
  const { code } = useParams<{ code?: string }>();
  const { user, authLoading, setAuthModalOpen } = useApp();
  if (!code) return <PartyLobby />;
  if (!isPartyCode(code)) return <InviteBanner title="Vé không hợp lệ" detail="Kiểm tra lại mã phòng hoặc xin link mới từ chủ phòng." />;
  if (!user) return <InviteBanner title={authLoading ? "Đang xác minh…" : "Vé vào rạp"} detail={authLoading ? "Đang kiểm tra phiên đăng nhập." : "Đăng nhập để chọn ghế và cùng xem."}>
    {!authLoading && <button type="button" className="party-primary" onClick={() => {
      rememberPartyLogin(partyUrl(code));
      setAuthModalOpen(true);
    }}>Đăng nhập để vào phòng</button>}
  </InviteBanner>;
  return <PartyRoom key={`${code}:${user.id}`} code={code.toLowerCase()} viewerId={user.id} />;
}
