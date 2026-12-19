import { Button } from "../components/reui/watch-primitives";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeftIcon, ArmchairIcon, ClockIcon, FilmStripIcon, LinkIcon, MagnifyingGlassIcon, SignOutIcon, SlidersHorizontalIcon, TicketIcon, UsersThreeIcon, XIcon } from "@phosphor-icons/react";
import { useApp } from "../context/AppContext";
import { getMovieDetail, isTauriRuntime } from "../services/tauriApi";
import { cancelParty, changePartyEpisode, changePartyMedia, choosePartySeat, isPartyCode, joinParty, departParty, playbackPosition, sendPartyChat, setPartyPlayback, startParty } from "../services/watchParty";
import { CinemaSeatPicker } from "../components/watch-party/CinemaStage";
import { PartyAuditorium } from "../components/watch-party/PartyAuditorium";
import CrabLoading from "../components/CrabLoading";
import { PartyScreen, validPartyMedia } from "../components/watch-party/PartyScreen";
import { errorText, PartyLobby, partyRecentKey, partyUrl, rememberPartyLogin } from "../components/watch-party/PartyLobby";
import { usePartyChatSound } from "../components/watch-party/usePartyChatSound";
import { usePartyRoom } from "../components/watch-party/usePartyRoom";
import { episodeKey, PartyCatalog } from "../components/watch-party/PartyCatalog";
import "../styles/watch-party.css";

function InviteBanner({ title, detail, loading, children }: { title: string; detail: string; loading?: boolean; children?: React.ReactNode }) {
  return <div className="party-entry">
    <Link to="/xem-chung" className="party-soft party-entry-back"><ArrowLeftIcon size={17} aria-hidden /> Sảnh rạp</Link>
    <section className="party-entry-ticket" aria-labelledby="party-entry-title">
      <div className="party-entry-stub"><TicketIcon size={21} weight="duotone" aria-hidden /> Vé vào rạp RustMovie</div>
      <h1 id="party-entry-title">{title}</h1>
      <p>{detail}</p>
      {loading && <CrabLoading compact label="Đang xác minh…" />}
      {children && <div className="party-entry-actions">{children}</div>}
    </section>
  </div>;
}

function PartyRoom({ code, viewerId }: { code: string; viewerId: string }) {
  const navigate = useNavigate();
  const { reading, accept, problem, stale, connected, reconnect } = usePartyRoom(code, viewerId);
  const room = reading?.room;
  const chatSound = usePartyChatSound(room?.messages, viewerId);
  const [soundStatus, setSoundStatus] = useState("");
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
  const [toolsOpen, setToolsOpen] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const leaveTrigger = useRef<HTMLButtonElement>(null);
  const toolsTrigger = useRef<HTMLButtonElement>(null);
  const nextPanel = useRef<"catalog" | "episode" | "close" | null>(null);
  const [clientTime, setClientTime] = useState(() => Date.now());

  const activeRoomCode = room?.code;
  const expired = problem?.code === "watch_party_closed" || problem?.code === "watch_party_not_found";
  useEffect(() => {
    try {
      if (activeRoomCode) localStorage.setItem(partyRecentKey, activeRoomCode);
      else if (expired && localStorage.getItem(partyRecentKey) === code) localStorage.removeItem(partyRecentKey);
    } catch { /* The invitation still works when storage is unavailable. */ }
  }, [activeRoomCode, code, expired]);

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
    return <InviteBanner loading={!problem}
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

  function openAfterTools(panel: "catalog" | "episode" | "close") {
    nextPanel.current = panel;
    setToolsOpen(false);
  }

  async function exitRoom(cancel = false) {
    setBusy(true); setProblemText("");
    try {
      if (cancel) await cancelParty(code);
      else await departParty(code);
      try {
        if (cancel && localStorage.getItem(partyRecentKey) === code) localStorage.removeItem(partyRecentKey);
        if (!cancel) localStorage.setItem(partyRecentKey, code);
      } catch { /* The original invitation remains shareable. */ }
      navigate("/xem-chung", { replace: true });
    }
    catch (error) { setProblemText(errorText(error)); }
    finally { setBusy(false); }
  }

  return <div className="party-room">
    <header className="party-room-header">
      <Button ref={leaveTrigger} className="party-soft party-room-back" aria-haspopup="dialog"
        onClick={() => { setProblemText(""); setConfirmClose(true); }}><ArrowLeftIcon size={18} aria-hidden /> Sảnh rạp</Button>
      <div className="party-room-title"><span className="party-kicker">Phòng xem chung</span><h1>{room.movieTitle}</h1></div>
      <div className="party-room-header-actions">
        <CinemaSeatPicker capacity={room.capacity} members={room.members} viewerId={viewerId} pendingSeat={pendingSeat}
          onChooseSeat={async (picked) => {
            if (pendingSeat != null || picked === seat) return;
            setPendingSeat(picked); setProblemText("");
            try { accept(await choosePartySeat(code, picked)); }
            finally { setPendingSeat(null); }
          }} />
      <Dialog.Root open={toolsOpen} onOpenChange={setToolsOpen}>
        <Dialog.Trigger asChild>
          <Button ref={toolsTrigger} className="party-soft" aria-label="Cài đặt phòng"><SlidersHorizontalIcon size={19} aria-hidden /> <span>Cài đặt</span></Button>
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="party-panel-overlay" />
          <Dialog.Content className="party-panel party-room-drawer" onCloseAutoFocus={(event) => {
            const next = nextPanel.current;
            nextPanel.current = null;
            if (!next) return;
            event.preventDefault();
            toolsTrigger.current?.focus();
            if (next === "catalog") setCatalogOpen(true);
            if (next === "episode") setSettingsOpen(true);
            if (next === "close") { setProblemText(""); setConfirmClose(true); }
          }}>
            <header><Dialog.Title>Cài đặt phòng</Dialog.Title>
              <Dialog.Close asChild><Button className="party-catalog-icon" aria-label="Đóng cài đặt"><XIcon size={20} aria-hidden /></Button></Dialog.Close>
            </header>
            <Dialog.Description>{isHost ? "Điều khiển suất chiếu và chia sẻ vé." : "Chia sẻ vé và xem thông tin suất chiếu."}</Dialog.Description>
            {isHost && <section className="party-host-controls" aria-label="Điều khiển màn chiếu dành cho chủ phòng">
              <h3>Màn chiếu</h3>
              {!started ? <Button type="button" className="party-primary" disabled={busy || stale} onClick={async () => {
                setBusy(true); setProblemText("");
                try { accept(await startParty(code)); setToast("Đã mở màn chiếu."); }
                catch (error) { setProblemText(errorText(error)); }
                finally { setBusy(false); }
              }}>Chiếu ngay</Button> : <div className="party-playback-buttons">
                <Button className="party-soft" type="button" disabled={busy || stale}
                  onClick={() => void changePlayback(room.playback.playing, current - 10)} aria-label="Tua lùi 10 giây">−10s</Button>
                <Button className="party-primary" type="button" disabled={busy || stale}
                  onClick={() => void changePlayback(!room.playback.playing, current)}>{room.playback.playing ? "Tạm dừng cả phòng" : "Phát cho cả phòng"}</Button>
                <Button className="party-soft" type="button" disabled={busy || stale}
                  onClick={() => void changePlayback(room.playback.playing, current + 10)} aria-label="Tua tới 10 giây">+10s</Button>
              </div>}
              <Button className="party-soft" type="button" disabled={busy || stale} aria-haspopup="dialog"
                onClick={() => openAfterTools("episode")}><SlidersHorizontalIcon size={17} aria-hidden /> Tập và nguồn</Button>
            </section>}
            {!isHost && <p>Chủ phòng điều khiển phát và tua cho cả rạp.</p>}
            <section className="party-drawer-actions" aria-label="Vé mời và kho phim">
              <Button type="button" className="party-soft" aria-haspopup="dialog" onClick={() => openAfterTools("catalog")}>
                <MagnifyingGlassIcon size={18} aria-hidden /> Tìm phim
              </Button>
              <Button type="button" className="party-soft" onClick={async () => {
                const base = isTauriRuntime() ? "https://rustmovie.cv/" : `${window.location.origin}${window.location.pathname}`;
                const url = `${base}#${partyUrl(code)}`;
                try { await navigator.clipboard.writeText(url); setShareFallback(""); setToast("Đã chép vé mời."); }
                catch { setShareFallback(url); setToast("Chưa chép tự động được. Anh có thể chép link bên dưới."); }
              }}><LinkIcon size={17} aria-hidden /> Chép vé mời</Button>
              {shareFallback && <input className="party-share-fallback" aria-label="Link vé mời" readOnly value={shareFallback} onFocus={(event) => event.currentTarget.select()} />}
            </section>
            <section className="party-drawer-actions" aria-label="Âm báo chat">
              <div className="party-chat-sound-controls">
                <Button className="party-soft" role="switch" aria-label="Âm báo chat" aria-checked={chatSound.enabled}
                  onClick={() => { chatSound.toggle(); setSoundStatus(""); }}>Âm báo chat: {chatSound.enabled ? "Bật" : "Tắt"}</Button>
                <Button className="party-soft" onClick={async () => {
                  setSoundStatus(await chatSound.testSound() ? "Đã phát âm thử." : "Trình duyệt chưa phát được âm thử.");
                }}>Thử âm</Button>
              </div>
              {soundStatus && <p className="party-sound-status" role="status">{soundStatus}</p>}
            </section>
            {toast && <p role="status">{toast}</p>}
            {problemText && <p role="alert" className="party-error">{problemText}</p>}
            <Button type="button" className="party-soft party-leave" disabled={busy} onClick={() => openAfterTools("close")}>
              <SignOutIcon size={18} aria-hidden /> Rời phòng
            </Button>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      </div>
    </header>
    <div className="party-room-meta">
      <span data-screening={started || undefined}><ClockIcon size={16} aria-hidden /> {started ? "Đã đến giờ chiếu" : "Đang chờ suất chiếu"}</span>
      <time dateTime={room.startsAt}>{hour}</time>
      {activeEpisode && !/^(full|trọn bộ)$/i.test(activeEpisode) && <span><FilmStripIcon size={16} aria-hidden />
        {/^[\d]+$/.test(activeEpisode) ? `Tập ${activeEpisode}` : activeEpisode}</span>}
      <span><UsersThreeIcon size={17} aria-hidden /> {room.members.length}/{room.capacity} người</span>
      <span className="party-room-seat" aria-live="polite"><ArmchairIcon size={16} aria-hidden /> {seat ? `Ghế ${seat > 5 ? "B" : "A"}${seat > 5 ? seat - 5 : seat}` : "Chưa chọn ghế"}</span>
      <span className="party-connection" data-live={connected && !stale || undefined}>{stale ? "Đang kết nối lại…" : connected ? "Trực tiếp" : "Đang đồng bộ"}</span>
    </div>
    {stale && <p className="party-error" role="status">Chưa cập nhật được trạng thái phòng. <Button type="button" onClick={reconnect}>Kết nối lại</Button></p>}
    <PartyAuditorium capacity={room.capacity} seat={seat} messages={room.messages} viewerId={viewerId}
      screen={<PartyScreen reading={reading} now={now} source={selectedMedia.url} poster={selectedMedia.poster} sourceStatus={selectedMedia.status} />}
      onSend={async (body) => { accept(await sendPartyChat(code, body)); }}
      playback={isHost && started ? { playing: room.playback.playing, disabled: busy || stale,
        toggle: () => void changePlayback(!room.playback.playing, current) } : undefined} />
    {!toolsOpen && !confirmClose && problemText && <p className="party-error" role="alert">{problemText}</p>}
    {!toolsOpen && toast && <p className="party-room-toast" role="status">{toast}</p>}
    <Dialog.Root open={confirmClose} onOpenChange={(open) => { if (!busy) setConfirmClose(open); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="party-panel-overlay" />
        <Dialog.Content className="party-panel party-close-dialog party-exit-dialog" role="alertdialog"
          onCloseAutoFocus={(event) => { event.preventDefault(); leaveTrigger.current?.focus(); }}>
          <Dialog.Title>Rời phòng xem chung?</Dialog.Title>
          <Dialog.Description>
            Phòng vẫn mở nếu còn người xem. Khi người cuối rời đi, vé mời dùng lại được trong 10 phút.
            {isHost && " Chọn Hủy phòng nếu muốn kết thúc suất chiếu ngay cho mọi người."}
          </Dialog.Description>
          {problemText && <p role="alert" className="party-error">{problemText}</p>}
          <div className="party-close-actions">
            <Dialog.Close asChild><Button className="party-soft" disabled={busy}>Ở lại</Button></Dialog.Close>
            {isHost && <Button className="party-close-danger" disabled={busy} onClick={() => void exitRoom(true)}>Hủy phòng ngay</Button>}
            <Button className="party-primary" disabled={busy} onClick={() => void exitRoom()}>
              {busy ? "Đang xử lý…" : isHost ? "Rời và giữ phòng" : "Rời phòng"}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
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
  if (!user) return <InviteBanner loading={authLoading} title={authLoading ? "Đang kiểm tra đăng nhập" : "Đăng nhập để vào rạp"} detail={authLoading ? "Đang kiểm tra phiên của anh trước khi mở cửa rạp." : "Đăng nhập để chọn ghế và cùng xem."}>
    {!authLoading && <Button type="button" className="party-primary" onClick={() => {
      rememberPartyLogin(partyUrl(code));
      setAuthModalOpen(true);
    }}>Đăng nhập để vào phòng</Button>}
  </InviteBanner>;
  return <PartyRoom key={`${code}:${user.id}`} code={code.toLowerCase()} viewerId={user.id} />;
}
