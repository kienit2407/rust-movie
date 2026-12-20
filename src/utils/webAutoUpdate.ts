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

export function parseReloadAttempt(value: string | null): { from: string; to: string } | null {
  if (value === null) return null;
  try {
    const entry = JSON.parse(value);
    return entry && typeof entry.from === "string" && typeof entry.to === "string" &&
      BUILD_ID.test(entry.from) && BUILD_ID.test(entry.to) ? entry : null;
  } catch {
    return null;
  }
}
