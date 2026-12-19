/** Public portrait URLs only; never turn a protected or signed Supabase object into a request. */
export function publicAvatarUrl(input: string | null | undefined, supabaseUrl?: string): string | null {
  const value = input?.trim();
  if (!value || value.length > 2048) return null;
  const storage = /^\/?storage\/v1\/(?:object|render\/image)\/public\//u;
  try {
    const image = storage.test(value)
      ? supabaseUrl && new URL(value.startsWith("/") ? value : `/${value}`, supabaseUrl)
      : new URL(value);
    if (!image || image.protocol !== "https:" || image.username || image.password) return null;
    if (/^\/storage\/v1\//iu.test(image.pathname) && !storage.test(image.pathname)) return null;
    image.hash = "";
    return image.href;
  } catch {
    return null;
  }
}

export function avatarInitials(name: string): string {
  const words = name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu);
  if (!words?.length) return "?";
  const getFirst = (word: string) => word.match(/^[\p{L}\p{N}]\p{M}*/u)?.[0] ?? "";
  return [words[0], ...(words.length > 1 ? [words.at(-1)!] : [])]
    .map(getFirst).join("").toLocaleUpperCase("vi");
}
