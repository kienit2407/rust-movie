const BUILD_ID = /^(?:[a-f0-9]{40}|dpl_[A-Za-z0-9]{8,64})$/i;

export function isHomeHash(hash: string) {
  const path = hash.split("?")[0];
  return path === "#/" || path === "" || path === "#";
}

export function differentWebBuild(current: string, manifest: unknown): string | null {
  if (!manifest || typeof manifest !== "object" || !("id" in manifest)) return null;
  const id = manifest.id;
  return typeof id === "string" && BUILD_ID.test(id) && id !== current ? id : null;
}

type ReloadAttempt = { from: string; to: string; fresh?: true };

export function parseReloadAttempt(value: string | null): ReloadAttempt | null {
  if (value === null) return null;
  try {
    const entry = JSON.parse(value);
    return entry && typeof entry.from === "string" && typeof entry.to === "string" &&
      BUILD_ID.test(entry.from) && BUILD_ID.test(entry.to) &&
      (entry.fresh === undefined || entry.fresh === true) ? entry : null;
  } catch {
    return null;
  }
}

export function nextReloadMode(attempt: ReloadAttempt | null, current: string, target: string) {
  if (attempt?.from !== current || attempt.to !== target) return "reload";
  return attempt.fresh ? null : "fresh";
}
