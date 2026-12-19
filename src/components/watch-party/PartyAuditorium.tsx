import * as Dialog from "@radix-ui/react-dialog";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { ArrowsInSimpleIcon, ArrowsOutSimpleIcon, PauseIcon, PlayIcon, SlidersHorizontalIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "../reui/watch-primitives";
import { CinemaStage } from "./CinemaStage";
import { PartyChat } from "./PartyChat";
import type { PartyCapacity, PartyMessage } from "../../services/watchParty";

const landscapeQuery = "(orientation: landscape) and (max-height: 560px) and (pointer: coarse)";
const landscapeSnapshot = () => window.matchMedia(landscapeQuery).matches;
function subscribeLandscape(change: () => void) {
  const media = window.matchMedia(landscapeQuery);
  media.addEventListener("change", change);
  return () => media.removeEventListener("change", change);
}

export function PartyAuditorium({ capacity, seat, screen, messages, viewerId, onSend, playback, filmAudio }: {
  capacity: PartyCapacity; seat: number | null; screen: ReactNode;
  messages: readonly PartyMessage[]; viewerId: string; onSend: (body: string) => Promise<void>;
  playback?: { playing: boolean; disabled: boolean; toggle: () => void };
  filmAudio: { enabled: boolean; toggle: () => void };
}) {
  const frame = useRef<HTMLDivElement>(null);
  const native = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const [expanded, setExpanded] = useState(false);
  const [controls, setControls] = useState(true);
  const [composer, setComposer] = useState(false);
  const [prefs, setPrefs] = useState(false);
  const [showMessages, setShowMessages] = useState(true);
  const [syncChat, setSyncChat] = useState(false);
  const landscape = useSyncExternalStore(subscribeLandscape, landscapeSnapshot);
  const overlay = expanded || landscape;
  const controlsVisible = !overlay || controls || composer || prefs;

  const wake = useCallback(() => {
    window.clearTimeout(timer.current);
    setControls(true);
    if (overlay && !composer && !prefs) timer.current = window.setTimeout(() => setControls(false), 2900);
  }, [overlay, composer, prefs]);
  useEffect(() => {
    wake();
    return () => window.clearTimeout(timer.current);
  }, [wake]);

  useEffect(() => {
    function onFullscreenChange() {
      if (document.fullscreenElement === frame.current) {
        native.current = true;
        setExpanded(true);
      } else if (native.current) {
        native.current = false;
        setExpanded(false);
      }
    }
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, []);

  async function toggleSize() {
    if (expanded) {
      if (native.current) await document.exitFullscreen().catch(() => {});
      setExpanded(false);
      return;
    }
    setExpanded(true);
    try { await frame.current?.requestFullscreen?.(); } catch { /* iOS and embedded views use the fixed, in-page view. */ }
  }

  return <div ref={frame} className="party-auditorium-frame party-viewer"
    data-expanded={expanded || undefined} data-overlay-mode={overlay || undefined} data-landscape={landscape || undefined}
    data-controls-visible={controlsVisible} data-composing={composer || undefined}
    role="region" aria-label="Màn chiếu và chat" tabIndex={overlay ? 0 : undefined}
    onPointerMove={overlay ? wake : undefined} onPointerDown={overlay ? wake : undefined}
    onKeyDown={(event) => {
      if (!overlay) return;
      if (event.key === "Escape" && expanded && !native.current && !composer && !prefs) { event.stopPropagation(); setExpanded(false); }
      else wake();
    }}>
    <div className="party-auditorium">
      <CinemaStage capacity={capacity} seat={seat} screen={screen} wide={overlay} />
      <div className="party-chat-anchor">
        <PartyChat messages={messages} viewerId={viewerId} onSend={onSend} controlsVisible={controlsVisible}
          showMessages={showMessages} syncWithControls={overlay && syncChat} onComposerChange={setComposer} />
      </div>
    </div>
    <div className="party-viewer__transport" aria-label="Thanh điều khiển xem chung">
      {overlay && playback && <Button className="party-viewer__button" disabled={playback.disabled}
        aria-label={playback.playing ? "Tạm dừng cả phòng" : "Phát cho cả phòng"} onClick={playback.toggle}>
        {playback.playing ? <PauseIcon size={19} weight="fill" /> : <PlayIcon size={19} weight="fill" />}
      </Button>}
      <Dialog.Root open={prefs} onOpenChange={setPrefs}>
        <Dialog.Trigger asChild><Button className="party-viewer__button" aria-label="Cài đặt màn chiếu">
          <SlidersHorizontalIcon size={20} aria-hidden />
        </Button></Dialog.Trigger>
        <Dialog.Portal container={frame.current}>
          <Dialog.Overlay className="party-viewer__prefs-dim" />
          <Dialog.Content className="party-panel party-viewer__prefs">
            <header><Dialog.Title>Cài đặt màn chiếu</Dialog.Title>
              <Dialog.Close asChild><Button className="party-catalog-icon" aria-label="Đóng cài đặt màn chiếu"><XIcon size={18} aria-hidden /></Button></Dialog.Close>
            </header>
            <Dialog.Description>Chỉ đổi âm thanh và cách hiển thị trên máy anh.</Dialog.Description>
            <Button className="party-viewer__switch" role="switch" aria-checked={filmAudio.enabled} onClick={filmAudio.toggle}>
              Âm thanh phim <i aria-hidden="true" />
            </Button>
            <Button className="party-viewer__switch" role="switch" aria-checked={showMessages} onClick={() => setShowMessages(!showMessages)}>
              Hiện tin nhắn <i aria-hidden="true" />
            </Button>
            <Button className="party-viewer__switch" role="switch" aria-checked={syncChat} disabled={!showMessages}
              onClick={() => setSyncChat(!syncChat)}>Ẩn chat theo thanh điều khiển <i aria-hidden="true" /></Button>
            <p>Khi thanh điều khiển ẩn, tin mới vẫn hiện rồi mờ dần.</p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
      <Button className="party-viewer__button" aria-label={expanded ? "Thoát toàn màn hình" : "Toàn màn hình"}
        aria-pressed={expanded} onClick={() => void toggleSize()}>
        {expanded ? <ArrowsInSimpleIcon size={20} aria-hidden /> : <ArrowsOutSimpleIcon size={20} aria-hidden />}
      </Button>
    </div>
  </div>;
}
