import { useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { CaretDownIcon, ChatCircleTextIcon, PaperPlaneTiltIcon } from "@phosphor-icons/react";
import "../../styles/watch-party-chat.css";

type PartyChatMessage = {
  id: string;
  userId: string;
  name: string;
  body: string;
  createdAt: string;
};

const limit = 240;
const quickMessages = [
  { label: "Sẵn sàng!", body: "Sẵn sàng!" },
  { label: "Hay quá!", body: "Cảnh này hay quá!" },
  { label: "Không spoil", body: "Không spoil nha." },
];

export function PartyChat({ messages, viewerId, onSend }: {
  messages: readonly PartyChatMessage[];
  viewerId?: string;
  onSend: (body: string) => Promise<void>;
}) {
  const heading = useId();
  const log = useId();
  const list = useRef<HTMLDivElement>(null);
  const following = useRef(true);
  const sending = useRef(false);
  const latestId = messages.at(-1)?.id;
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [pausedAt, setPausedAt] = useState<string>();

  // Match only the newest ID so polling an unchanged list does not move the scroll position.
  useLayoutEffect(() => {
    if (following.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [latestId]);

  function markScroll() {
    const node = list.current;
    if (!node) return;
    following.current = node.scrollHeight - node.clientHeight - node.scrollTop < 20;
    setPausedAt((previous) => following.current ? undefined : previous ?? latestId);
  }

  function resume() {
    following.current = true;
    setPausedAt(undefined);
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }

  async function send(raw: string, fromDraft: boolean) {
    const body = raw.trim();
    if (!viewerId || !body || body.length > limit || sending.current) return;
    sending.current = true;
    setPending(true);
    setError("");
    try {
      await onSend(body);
      if (fromDraft) setDraft((value) => value === raw ? "" : value);
      resume();
    } catch {
      setError("Chưa gửi được tin. Thử lại nhé.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void send(draft, true);
  }

  const hasUnread = pausedAt !== undefined && pausedAt !== latestId;
  return (
    <section className="party-chat" aria-labelledby={heading}>
      <div className="party-chat__top">
        <h2 id={heading}><ChatCircleTextIcon size={17} weight="duotone" aria-hidden /> Chat nhanh</h2>
        {hasUnread && <button
          type="button"
          className="party-chat__resume"
          onClick={resume}
          aria-controls={log}
        >
          Tin mới <CaretDownIcon size={12} weight="bold" aria-hidden />
        </button>}
      </div>

      <div
        className="party-chat__log"
        ref={list}
        id={log}
        role="log"
        aria-labelledby={heading}
        aria-relevant="additions"
        tabIndex={messages.length ? 0 : undefined}
        onScroll={markScroll}
      >
        {messages.length ? <ol className="party-chat__lines">
          {messages.map((message) => {
            const own = message.userId === viewerId;
            const name = message.name.trim() || "Khán giả";
            return <li key={message.id} data-own={own || undefined}>
              <span className="party-chat__cue" aria-hidden="true" />
              <p><strong>{own ? "Bạn" : name}</strong><span>{message.body}</span></p>
            </li>;
          })}
        </ol> : <p className="party-chat__empty">Chưa có tin nhắn.</p>}
      </div>

      {viewerId ? <>
        <div className="party-chat__quick" role="group" aria-label="Tin nhắn có sẵn">
          {quickMessages.map(({ label, body }) =>
            <button type="button" key={label} disabled={pending} onClick={() => void send(body, false)}>{label}</button>)}
        </div>
        <form className="party-chat__composer" onSubmit={submit}>
          <input
            aria-label="Viết tin nhắn"
            spellCheck={false}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={limit}
            placeholder="Nói nhỏ trong rạp…"
            value={draft}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError("");
            }}
          />
          <button type="submit" disabled={pending || !draft.trim()} aria-label={pending ? "Đang gửi" : "Gửi tin nhắn"}>
            <PaperPlaneTiltIcon size={17} weight="fill" aria-hidden />
          </button>
        </form>
        {error && <p className="party-chat__error" role="alert">{error}</p>}
      </> : <p className="party-chat__locked">Vào phòng để nhắn tin.</p>}
    </section>
  );
}
