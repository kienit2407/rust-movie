import { Button } from "../reui/watch-primitives";
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { ArrowDownIcon, ChatCircleTextIcon, PaperPlaneTiltIcon } from "../Icon";
import "../../styles/watch-party-chat.css";

type PartyChatMessage = {
  id: string;
  userId: string;
  name: string;
  body: string;
  createdAt: string;
};

const limit = 240;
const timeFormat = new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const nicknameColors = ["#ffc384", "#a6ecdc", "#e4baff", "#c3d7ff", "#ffc0d3"];

function nicknameColor(id: string) {
  let index = 0;
  for (const letter of id) index = (index * 31 + letter.charCodeAt(0)) >>> 0;
  return nicknameColors[index % nicknameColors.length];
}

export function PartyChat({ messages, viewerId, onSend, showMessages = true, syncWithControls = false, controlsVisible = true, onComposerChange }: {
  messages: readonly PartyChatMessage[];
  viewerId?: string;
  onSend: (body: string) => Promise<void>;
  showMessages?: boolean;
  syncWithControls?: boolean;
  controlsVisible?: boolean;
  onComposerChange?: (open: boolean) => void;
}) {
  const logId = useId();
  const formId = useId();
  const errorId = useId();
  const list = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const following = useRef(true);
  const sending = useRef(false);
  const latestId = messages.at(-1)?.id;
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [pausedAt, setPausedAt] = useState<string>();
  const composerVisible = !!viewerId && open;
  const lastMessage = useRef(latestId);
  const messageTimer = useRef<number | undefined>(undefined);
  const [recentMessage, setRecentMessage] = useState(false);
  useEffect(() => {
    if (!latestId || lastMessage.current === latestId) return;
    lastMessage.current = latestId;
    setRecentMessage(true);
    window.clearTimeout(messageTimer.current);
    messageTimer.current = window.setTimeout(() => setRecentMessage(false), 4200);
  }, [latestId]);
  useEffect(() => () => window.clearTimeout(messageTimer.current), []);
  const logVisible = showMessages && (!syncWithControls || controlsVisible || composerVisible || recentMessage);

  useLayoutEffect(() => {
    if (following.current && list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [latestId]);

  useLayoutEffect(() => {
    if (composerVisible) input.current?.focus({ preventScroll: true });
  }, [composerVisible]);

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

  function close() {
    setOpen(false);
    onComposerChange?.(false);
    trigger.current?.focus({ preventScroll: true });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = draft.trim();
    if (!viewerId || !body || body.length > limit || sending.current) return;
    sending.current = true;
    setPending(true);
    setError("");
    try {
      await onSend(body);
      setDraft((value) => value === draft ? "" : value);
      resume();
    } catch {
      setError("Chưa gửi được tin. Thử lại nhé.");
    } finally {
      sending.current = false;
      setPending(false);
    }
  }

  return (
    <section className="party-chat" aria-label="Chat trong rạp" data-chat-log-visible={logVisible} data-chat-actions-visible={controlsVisible || composerVisible}>
      <div
        className="party-chat__log"
        ref={list}
        id={logId}
        role="log"
        aria-label="Tin nhắn trong rạp"
        aria-relevant="additions"
        tabIndex={logVisible && messages.length ? 0 : undefined}
        aria-hidden={!logVisible || undefined}
        onScroll={markScroll}
      >
        {messages.length > 0 && <ol className="party-chat__lines">
          {messages.map((message) => {
            const date = new Date(message.createdAt);
            const valid = !Number.isNaN(date.getTime());
            return <li key={message.id}>
              {valid && <time dateTime={message.createdAt}>{timeFormat.format(date)}</time>}
              <strong style={{ color: nicknameColor(message.userId) }}>{message.name.trim() || "Khán giả"}:</strong>{" "}
              <span>{message.body}</span>
            </li>;
          })}
        </ol>}
      </div>
      <div className="party-chat__actions">
        {!!viewerId && <Button
          ref={trigger}
          type="button"
          className="party-chat__toggle"
          aria-label={composerVisible ? "Đóng ô chat" : "Mở ô chat"}
          aria-expanded={composerVisible}
          aria-controls={composerVisible ? formId : undefined}
          onClick={composerVisible ? close : () => { setOpen(true); onComposerChange?.(true); }}
        ><ChatCircleTextIcon size={21} weight="duotone" aria-hidden /></Button>}
        {logVisible && pausedAt !== undefined && pausedAt !== latestId && <Button
          type="button" className="party-chat__resume gap-1" aria-controls={logId} onClick={resume}
        >Tin mới <ArrowDownIcon size={12} aria-hidden /></Button>}
      </div>
      {composerVisible && <form
        id={formId}
        className="party-chat__composer"
        onSubmit={(event) => void submit(event)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          event.preventDefault();
          event.stopPropagation();
          close();
        }}
      >
        <input
          ref={input}
          aria-label="Viết tin nhắn"
          aria-describedby={error ? errorId : undefined}
          autoComplete="off"
          enterKeyHint="send"
          maxLength={limit}
          placeholder="Nhắn gì đó…"
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            if (error) setError("");
          }}
        />
        <Button type="submit" disabled={pending || !draft.trim()} aria-label={pending ? "Đang gửi" : "Gửi tin nhắn"}>
          <PaperPlaneTiltIcon size={17} weight="fill" aria-hidden />
        </Button>
        {error && <p className="party-chat__error" id={errorId} role="alert">{error}</p>}
      </form>}
    </section>
  );
}
