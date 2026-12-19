import { describe, expect, it } from "vitest";
import { avatarInitials, publicAvatarUrl } from "./communityAvatar";

describe("public author portraits", () => {
  const base = "https://catalog.supabase.co";
  it("permits HTTPS avatars and Supabase public objects, including relative paths", () => {
    expect(publicAvatarUrl("https://example.com/avatar.png", base)).toBe("https://example.com/avatar.png");
    expect(publicAvatarUrl("/storage/v1/object/public/avatars/a.webp", base))
      .toBe(`${base}/storage/v1/object/public/avatars/a.webp`);
    expect(publicAvatarUrl("storage/v1/render/image/public/avatars/a.webp?width=96", base))
      .toBe(`${base}/storage/v1/render/image/public/avatars/a.webp?width=96`);
  });
  it("rejects private, signed, local and non-HTTPS sources and credentials", () => {
    for (const input of [null, "", "/avatar.png", "//example.com/file", "http://example.com/file",
      "data:image/png;base64,zzz", "https://user:pass@example.com/avatar.png",
      `${base}/storage/v1/object/sign/avatars/a.webp?token=private`,
      `${base}/storage/v1/object/authenticated/avatars/a.webp`]) {
      expect(publicAvatarUrl(input, base)).toBeNull();
    }
  });
  it("falls back to Vietnamese-aware initials", () => {
    expect(avatarInitials("Đặng Trần Ánh")).toBe("ĐÁ");
    expect(avatarInitials("Ánh")).toBe("Á");
    expect(avatarInitials("…")).toBe("?");
  });
});
