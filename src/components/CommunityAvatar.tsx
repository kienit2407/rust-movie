import { useState } from "react";
import { avatarInitials } from "../utils/communityAvatar";
import "../styles/community-avatar.css";

function AvatarPhoto({ src }: { src: string }) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  if (status === "failed") return null;
  return <img
    src={src}
    alt=""
    loading="lazy"
    decoding="async"
    referrerPolicy="no-referrer"
    data-ready={status === "ready"}
    onLoad={() => setStatus("ready")}
    onError={() => setStatus("failed")}
  />;
}

/** The adjacent display name is the accessible label, so the thumbnail is decorative. */
export function CommunityAvatar({ name, src }: { name: string; src?: string | null }) {
  return (
    <span className="community-avatar" aria-hidden="true">
      <span className="community-avatar__initials">{avatarInitials(name)}</span>
      {src && <AvatarPhoto key={src} src={src} />}
    </span>
  );
}
