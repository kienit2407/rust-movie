import { useId, type CSSProperties, type ReactNode } from "react";
import "../../styles/watch-party-stage.css";

type Capacity = 2 | 3 | 10;

interface CinemaStageProps {
  capacity: Capacity;
  members: readonly { userId: string; name: string; seat: number | null }[];
  viewerId?: string;
  pendingSeat?: number | null;
  onChooseSeat: (seat: number) => void;
  screen: ReactNode;
}

export function CinemaStage({ capacity, members, viewerId, pendingSeat, onChooseSeat, screen }: CinemaStageProps) {
  const labelId = useId();
  const rows = capacity === 10 ? [[1, 2, 3, 4, 5], [6, 7, 8, 9, 10]] : [Array.from({ length: capacity }, (_, index) => index + 1)];
  const occupied = new Map(members.filter(({ seat }) => seat != null).map((member) => [member.seat, member]));
  const viewer = viewerId ? members.find(({ userId }) => userId === viewerId) : undefined;
  const seat = viewer?.seat ?? null;
  const aisle = ((seat ?? 1) - 1) % rows[0].length;
  const side = seat == null ? 0 : aisle - (rows[0].length - 1) / 2;

  return (
    <section
      className="cinema-stage"
      aria-label="Phòng chiếu"
      data-capacity={capacity}
      style={{ "--cinema-side": String(side), "--cinema-row": seat != null && seat > 5 ? 1 : 0 } as CSSProperties}
    >
      <div className="cinema-stage__architecture" aria-hidden="true">
        <div className="cinema-stage__ceiling" />
        <div className="cinema-stage__floor" />
        <div className="cinema-stage__wall cinema-stage__wall--left" />
        <div className="cinema-stage__wall cinema-stage__wall--right" />
        <div className="cinema-stage__sconce cinema-stage__sconce--left" />
        <div className="cinema-stage__sconce cinema-stage__sconce--right" />
      </div>
      <div className="cinema-stage__screen-shell">
        <div className="cinema-stage__screen">{screen}</div>
      </div>
      <div className="cinema-stage__seating" aria-labelledby={labelId} role="group">
        <div className="cinema-stage__seating-title">
          <span id={labelId}>{seat == null ? "Chọn ghế" : "Đổi ghế"}</span>
          <span className="cinema-stage__available">{capacity - occupied.size}/{capacity} ghế trống</span>
        </div>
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
                    onClick={() => {
                      if (!member && pendingSeat == null) onChooseSeat(seatNumber);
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
      <div className="cinema-stage__legend" aria-label="Chú thích">
        <span><i aria-hidden="true" /> Trống</span>
        <span><i aria-hidden="true" /> Đã có người</span>
        <span><i aria-hidden="true" /> Ghế của bạn</span>
      </div>
    </section>
  );
}
