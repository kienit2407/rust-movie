import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ArmchairIcon, XIcon } from "@phosphor-icons/react";
import { Button } from "../reui/watch-primitives";
import "../../styles/watch-party-stage.css";

type Capacity = 2 | 3 | 10;

interface SeatPickerProps {
  capacity: Capacity;
  members: readonly { userId: string; name: string; seat: number | null }[];
  viewerId?: string;
  pendingSeat?: number | null;
  onChooseSeat: (seat: number) => Promise<void>;
}

type WorldPoint = readonly [x: number, y: number, z: number];
const screenExtent = [[-3.55, 4.6, 0], [3.55, 4.6, 0], [3.55, .60625, 0], [-3.55, .60625, 0]] as const;

function seatCamera(column: number, backRow: boolean) {
  const x = column * 1.45, y = backRow ? 2.13 : 1.33, z = backRow ? 10.1 : 7.5;
  const angle = Math.atan2(-x, z);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const pitch = backRow ? -.065 : 0;
  const pitchCos = Math.cos(pitch), pitchSin = Math.sin(pitch);
  const project = ([px, py, pz]: WorldPoint) => {
    const dx = px - x, depth = z - pz;
    const forward = dx * sin + depth * cos;
    const up = py - y;
    const d = Math.max(.45, forward * pitchCos + up * pitchSin);
    return [500 + 880 * (dx * cos - depth * sin) / d, 434 - 880 * (up * pitchCos - forward * pitchSin) / d] as const;
  };

  // A tighter frame for the film; the same projection still drives the entire room.
  const corners = screenExtent.map(project);
  const left = Math.min(...corners.map(([sx]) => sx));
  const right = Math.max(...corners.map(([sx]) => sx));
  const top = Math.min(...corners.map(([, sy]) => sy));
  const bottom = Math.max(...corners.map(([, sy]) => sy));
  const zoom = Math.min(backRow ? 1.32 : 1.12, 948 / (right - left), 478 / (bottom - top));
  const centerY = (top + bottom) / 2;
  const centerX = (left + right) / 2;
  return (point: WorldPoint) => {
    const [sx, sy] = project(point);
    return [500 + (sx - centerX) * zoom, 255 + (sy - centerY) * zoom] as const;
  };
}

// Map the live player's DOM rectangle onto the four corners seen by the same seat camera as the room.
function projectScreen(width: number, project: ReturnType<typeof seatCamera>) {
  const ratio = width / 1000;
  const [[x0,y0], [x1,y1], [x2,y2], [x3,y3]] = screenExtent.map(project);
  const dx1=x1-x2, dx2=x3-x2, dx3=x0-x1+x2-x3;
  const dy1=y1-y2, dy2=y3-y2, dy3=y0-y1+y2-y3;
  const det=dx1*dy2-dx2*dy1;
  const g=(dx3*dy2-dx2*dy3)/det, h=(dx1*dy3-dx3*dy1)/det;
  const w=width*.8, height=w*9/16;
  return `matrix3d(${(x1-x0+g*x1)*ratio/w},${(y1-y0+g*y1)*ratio/w},0,${g/w},${(x3-x0+h*x3)*ratio/height},${(y3-y0+h*y3)*ratio/height},0,${h/height},0,0,1,0,${x0*ratio},${y0*ratio},0,1)`;
}

function TheaterPerspective({ project, backRow }: { project: ReturnType<typeof seatCamera>; backRow: boolean }) {
  const ids = useId();
  const points = (vertices: readonly WorldPoint[]) => vertices.map(v => project(v).join(",")).join(" ");
  const room = (shape: readonly WorldPoint[], fill: string) => <polygon points={points(shape)} fill={fill} />;
  function wall(direction: number) {
    const x = direction * 5.55;
    return <g key={direction}>
      {room([[x,-.7,0],[x,5.7,0],[x,5.7,5.7],[x,-.7,5.7]], direction > 0 ? "#21141d" : "#251a25")}
      {[.3, 1.8, 3.3, 4.8].map(z => <g key={z}>
        {room([[x,.7,z],[x,4.8,z],[x,4.8,z+1.32],[x,.7,z+1.32]], z === 1.8 ? "#4c262e" : "#341e28")}
        {room([[x,2.2,z+.65],[x,3.17,z+.65],[x,3.17,z+.76],[x,2.2,z+.76]], "#d79d62")}
      </g>)}
    </g>;
  }
  return <svg className="cinema-stage__pov-room" viewBox="0 0 1000 510" aria-hidden="true" preserveAspectRatio="xMidYMin slice">
    <defs>
      <linearGradient id={ids} x2="0" y2="1"><stop stopColor="#170f19" /><stop offset="1" stopColor="#301e25" /></linearGradient>
      <radialGradient id={ids+"-light"}><stop stopColor="#8d526338" /><stop offset="1" stopColor="#06050b55" /></radialGradient>
    </defs>
    <rect width="1000" height="510" fill={`url(#${ids})`} />
    {room([[-5.55,-.7,0],[-5.55,5.7,0],[5.55,5.7,0],[5.55,-.7,0]], "#38222c")}
    {room([[-5.55,-.7,0],[5.55,-.7,0],[5.55,-.7,5.7],[-5.55,-.7,5.7]], "#1c121c")}
    {room([[-1.05,-.7,0],[1.05,-.7,0],[1.05,-.7,5.7],[-1.05,-.7,5.7]], "#4b3030")}
    {[-1.05,1.05].map(x => <polygon key={x} points={points([[x,-.68,0],[x+.045,-.68,0],[x+.045,-.68,5.7],[x,-.68,5.7]])} fill="#b98254" />)}
    {[-1,1].map(wall)}
    <rect width="1000" height="510" fill={`url(#${ids}-light)`} />
    {backRow && [-2.9,-1.45,0,1.45,2.9].map(x => <polygon key={x} points={points([[x-.56,-.91,6.5],[x-.56,.13,6.5],[x-.43,.28,6.5],[x+.43,.28,6.5],[x+.56,.13,6.5],[x+.56,-.91,6.5]])} fill="#2c1924" stroke="#704143" strokeWidth="2" />)}
  </svg>;
}

export function CinemaStage({ capacity, seat, screen, wide = false }: { capacity: Capacity; seat: number | null; screen: ReactNode; wide?: boolean }) {
  const columns = Math.min(5, capacity);
  const [viewWidth, setViewWidth] = useState(0);
  const viewportRef = useRef<HTMLDivElement>(null);
  const isMap = seat == null;
  useLayoutEffect(() => {
    const element = viewportRef.current;
    if (!element) return;
    setViewWidth(element.clientWidth);
    const observer = new ResizeObserver(([entry]) => setViewWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const aisle = ((seat ?? 1) - 1) % columns;
  const side = seat == null ? 0 : aisle - (columns - 1) / 2;

  const backRow = seat != null && seat > 5;
  const project = seatCamera(side, backRow);

  return (
    <section
      className="cinema-stage"
      aria-label="Phòng chiếu"
      data-capacity={capacity}
      data-view={wide ? "wide" : isMap ? "map" : "pov"}
      style={{ "--cinema-side": String(side), "--cinema-row": seat != null && seat > 5 ? 1 : 0 } as CSSProperties}
    >
      <div className="cinema-stage__viewport" ref={viewportRef}>
      {!wide && !isMap && <TheaterPerspective project={project} backRow={backRow} />}
      <div className="cinema-stage__architecture" aria-hidden="true">
        <div className="cinema-stage__ceiling" />
        <div className="cinema-stage__floor" />
        <div className="cinema-stage__wall cinema-stage__wall--left" />
        <div className="cinema-stage__wall cinema-stage__wall--right" />
        <div className="cinema-stage__sconce cinema-stage__sconce--left" />
        <div className="cinema-stage__sconce cinema-stage__sconce--right" />
      </div>
      <div className="cinema-stage__screen-shell" style={!wide && !isMap && viewWidth > 0 ? { transform: projectScreen(viewWidth, project) } : undefined}>
        <div className="cinema-stage__screen">{screen}</div>
      </div>
      </div>
    </section>
  );
}


export function CinemaSeatPicker({ capacity, members, viewerId, pendingSeat, onChooseSeat }: SeatPickerProps) {
  const rows = capacity === 10 ? [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]] : [Array.from({ length: capacity }, (_, index) => index + 1)];
  const occupied = new Map(members.filter(({ seat }) => seat != null).map((member) => [member.seat, member]));
  const seat = members.find(({ userId }) => userId === viewerId)?.seat ?? null;
  const [seatMapOpen, setSeatMapOpen] = useState(false);
  const [seatProblem, setSeatProblem] = useState("");
  return (
  <Dialog.Root open={seatMapOpen} onOpenChange={(open) => {
    if (pendingSeat != null) return;
    if (open) setSeatProblem("");
    setSeatMapOpen(open);
  }}>
    <Dialog.Trigger asChild>
      <Button className="party-soft party-seat-trigger" type="button">
        <ArmchairIcon size={17} aria-hidden /> {seat == null ? "Chọn ghế" : "Sơ đồ ghế"}
      </Button>
    </Dialog.Trigger>
    <Dialog.Portal>
      <Dialog.Overlay className="party-panel-overlay cinema-seat-overlay" />
      <Dialog.Content className="party-panel cinema-seat-dialog" aria-busy={pendingSeat != null}>
        <header>
          <div><Dialog.Title>{seat == null ? "Chọn ghế" : "Đổi ghế"}</Dialog.Title>
            <Dialog.Description>{capacity - occupied.size}/{capacity} ghế trống</Dialog.Description>
          </div>
          <Dialog.Close asChild><Button className="party-catalog-icon" type="button" aria-label="Đóng sơ đồ ghế" disabled={pendingSeat != null}><XIcon size={20} aria-hidden /></Button></Dialog.Close>
        </header>
        <div className="cinema-stage__seating">
    {rows.map((row, rowIndex) => {
      const rowName = rowIndex === 0 ? "A" : "B";
      return (
        <div key={rowName} className="cinema-stage__row" data-back-row={rowIndex === 1 || undefined} role="group" aria-label={`Hàng ${rowName}`}>
          <span className="cinema-stage__row-mark" aria-hidden="true">{rowName}</span>
          {row.map((seatNumber, column) => {
            const member = occupied.get(seatNumber);
            const mine = Boolean(viewerId && member?.userId === viewerId);
            const status = mine ? "mine" : member ? "occupied" : "open";
            const seatLabel = `${rowName}${column + 1}`;
            const description = mine ? "ghế của bạn" : member ? `${member.name} đang ngồi` : "ghế trống";
            return (
              <button
                key={seatNumber}
                type="button"
                className="cinema-stage__seat"
                data-state={status}
                data-pending={pendingSeat === seatNumber || undefined}
                aria-label={`Ghế ${seatLabel}, ${description}`}
                aria-pressed={mine}
                aria-disabled={Boolean(member) && !mine || pendingSeat != null}
                title={`${seatLabel} • ${description}`}
                onClick={async () => {
                  if (pendingSeat != null || (member && !mine)) return;
                  setSeatProblem("");
                  try {
                    if (!mine) await onChooseSeat(seatNumber);
                    setSeatMapOpen(false);
                  } catch (error) {
                    setSeatProblem(error instanceof Error ? error.message : "Không chọn được ghế. Thử lại nhé.");
                  }
                }}
              >
                <span className="cinema-stage__chair" aria-hidden="true">
                  <span className="cinema-stage__chair-back" />
                  <span className="cinema-stage__chair-seat" />
                  <span className="cinema-stage__chair-arm cinema-stage__chair-arm--left" />
                  <span className="cinema-stage__chair-arm cinema-stage__chair-arm--right" />
                  {(member || pendingSeat === seatNumber) && <span className="cinema-stage__chair-light" />}
                </span>
                <span className="cinema-stage__seat-no" aria-hidden="true">{seatLabel}</span>
              </button>
            );
          })}
        </div>
      );
    })}
        </div>
        {seatProblem && <p className="party-error" role="alert">{seatProblem}</p>}
        <div className="cinema-stage__legend" aria-label="Chú thích">
    <span><i aria-hidden="true" /> Trống</span>
    <span><i aria-hidden="true" /> Đã có người</span>
    <span><i aria-hidden="true" /> Ghế của bạn</span>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
  );
}
