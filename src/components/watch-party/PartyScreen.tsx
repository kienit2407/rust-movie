import { Button } from "../reui/watch-primitives";
import CrabLoading from "../CrabLoading";
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { PlayIcon, SpeakerHighIcon, SpeakerSlashIcon } from "@phosphor-icons/react";
import { formatPartyCountdown, playbackPosition, type PartyReading } from "../../services/watchParty";

export function validPartyMedia(source: unknown): source is string {
  if (typeof source !== "string") return false;
  try {
    const url = new URL(source);
    return url.protocol === "https:" || (url.protocol === "http:" && url.hostname === window.location.hostname && url.origin === window.location.origin);
  } catch { return false; }
}

export function PartyScreen({ reading, source, poster, now, sourceStatus, onRetry }: {
  reading: PartyReading;
  source?: string;
  poster?: string;
  now: number;
  sourceStatus: "loading" | "ready" | "missing";
  onRetry: () => void;
}) {
  const { room, clockOffset } = reading;
  const start = Date.parse(room.startsAt);
  const started = now >= start;
  const [entered, setEntered] = useState(false);
  const [muted, setMuted] = useState(true);
  const [failedSource, setFailedSource] = useState<string>();
  const problem = failedSource && failedSource === source ? "Nguồn phim không tải được. Anh thử kết nối lại nhé." : "";
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [readySource, setReadySource] = useState<string>();
  const video = useRef<HTMLVideoElement>(null);
  const playing = room.playback.playing;
  const anchor = room.playback.updatedAt;
  const position = room.playback.positionSeconds;
  const wantsMedia = started && entered && validPartyMedia(source);

  useEffect(() => {
    const node = video.current;
    if (!wantsMedia || !source || !node) return;
    let engine: Hls | undefined;
    const failed = () => setFailedSource(source);
    node.addEventListener("error", failed);
    if (!/\.mp4(?:[?#]|$)/i.test(source) && Hls.isSupported()) {
      engine = new Hls({ backBufferLength: 30 });
      engine.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) failed();
      });
      engine.attachMedia(node);
      engine.loadSource(source);
    } else if (/\.mp4(?:[?#]|$)/i.test(source) || node.canPlayType("application/vnd.apple.mpegurl")) {
      node.src = source;
    } else failed();
    return () => {
      node.removeEventListener("error", failed);
      engine?.destroy();
      node.pause();
      node.removeAttribute("src");
      node.load();
    };
  }, [wantsMedia, source]);

  useEffect(() => {
    const node = video.current;
    if (!wantsMedia || !node || problem) return;
    let alive = true;
    let waiting = false;
    const correct = () => {
      if (node.readyState < 1) return;
      const playhead = playbackPosition({ playing, positionSeconds: position, updatedAt: anchor }, Date.now() + clockOffset);
      const target = Number.isFinite(node.duration) ? Math.min(playhead, Math.max(0, node.duration - 0.04)) : playhead;
      const finished = Number.isFinite(node.duration) && playhead >= node.duration;
      const delta = target - node.currentTime;
      if (!node.seeking && Math.abs(delta) > (playing ? 1.35 : 0.12)) {
        try { node.currentTime = target; } catch { /* Some Safari streams cannot seek before metadata settles. */ }
      }
      node.playbackRate = playing && Math.abs(delta) >= 0.28 && Math.abs(delta) < 1.35 ? (delta > 0 ? 1.04 : 0.96) : 1;
      if (playing && !finished && node.paused && !waiting && !autoplayBlocked) {
        waiting = true;
        void node.play().catch((error: unknown) => {
          if (alive && error instanceof DOMException && error.name === "NotAllowedError") setAutoplayBlocked(true);
        }).finally(() => { waiting = false; });
      } else if ((!playing || finished) && !node.paused) node.pause();
    };
    correct();
    const tick = window.setInterval(correct, 900);
    node.addEventListener("loadedmetadata", correct);
    node.addEventListener("canplay", correct);
    return () => {
      alive = false;
      window.clearInterval(tick);
      node.removeEventListener("loadedmetadata", correct);
      node.removeEventListener("canplay", correct);
    };
  }, [wantsMedia, source, playing, anchor, position, clockOffset, problem, autoplayBlocked]);

  const retry = () => {
    setFailedSource(undefined);
    setReadySource(undefined);
    setAutoplayBlocked(false);
    onRetry();
  };

  const loadingVideo = wantsMedia && readySource !== source && !problem && !autoplayBlocked;
  const loadingSource = sourceStatus === "loading";

  return <div className="party-screen" aria-busy={loadingVideo || loadingSource || undefined}>
    {wantsMedia ? <>
      <video ref={video} playsInline muted={muted} preload="auto" poster={validPartyMedia(poster) ? poster : undefined}
        aria-label={`Màn chiếu: ${room.movieTitle}`}
        onLoadStart={() => setReadySource(undefined)}
        onCanPlay={() => setReadySource(source)}
        onPlaying={() => setReadySource(source)}
        onWaiting={() => setReadySource(undefined)} />
      {loadingVideo && <div className="party-screen-cover party-screen-loading">
        <CrabLoading label="Đang tải phim…" />
      </div>}
      {!problem && !autoplayBlocked && !loadingVideo && <Button type="button" className="party-sound" aria-label={muted ? "Bật tiếng" : "Tắt tiếng"}
        onClick={() => setMuted((value) => !value)}>{muted ? <SpeakerSlashIcon size={18} aria-hidden /> : <SpeakerHighIcon size={18} aria-hidden />}</Button>}
      {(problem || autoplayBlocked) && <div className="party-screen-cover">
        <p>{problem || "Trình duyệt cần anh bấm để phát phim."}</p>
        <Button type="button" onClick={() => {
          if (problem) { retry(); return; }
          setAutoplayBlocked(false);
          void video.current?.play().catch(() => setAutoplayBlocked(true));
        }}>{problem ? "Kết nối lại" : "Phát phim"}</Button>
      </div>}
    </> : <>
      {validPartyMedia(poster) && <img src={poster} alt="" aria-hidden className="party-screen-art" />}
      <div className="party-screen-cover">
        <span className="party-screen-kicker">{started ? "Màn chiếu" : "Sắp khởi chiếu"}</span>
        <strong>{room.movieTitle}</strong>
        {!started ? <>
          <time dateTime={room.startsAt} aria-label="Còn lại trước giờ chiếu">{formatPartyCountdown(start - now)}</time>
          {loadingSource && <CrabLoading label="Đang tải nguồn phim…" />}
          {sourceStatus === "ready" && validPartyMedia(source) && <Button type="button" aria-pressed={entered}
            onClick={() => setEntered((value) => !value)}>
            <PlayIcon size={16} weight={entered ? "fill" : "regular"} aria-hidden />
            {entered ? "Đã sẵn sàng · tự phát khi tới giờ" : "Sẵn sàng xem"}
          </Button>}
        </> : sourceStatus === "ready" && validPartyMedia(source)
            ? <Button type="button" onClick={() => { setEntered(true); setFailedSource(undefined); }}><PlayIcon size={17} weight="fill" aria-hidden /> Vào màn chiếu</Button>
            : loadingSource ? <CrabLoading label="Đang tải nguồn phim…" /> : <>
              <p>Nguồn phim của suất chiếu không tải được.</p>
              <Button type="button" onClick={retry}>Kết nối lại</Button>
            </>}
      </div>
    </>}
  </div>;
}
