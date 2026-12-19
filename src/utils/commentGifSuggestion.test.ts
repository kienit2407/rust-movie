import { describe, expect, it } from "vitest";
import { suggestCommentGif } from "./commentGifSuggestion";

describe("GIF suggestions from local comment intent", () => {
  it("recognizes Vietnamese accents and whole words", () => {
    expect(suggestCommentGif("Đỉnh quá!")).toMatchObject({ label: "Vỗ tay", query: "applause" });
    expect(suggestCommentGif("CƯỜI quá")).toMatchObject({ query: "laughing reaction" });
    expect(suggestCommentGif("định xem tối nay")).toMatchObject({ query: "reaction" });
  });
  it("never turns draft text into the external search string", () => {
    expect(suggestCommentGif(" ")).toBeNull();
    expect(suggestCommentGif("☎ 0123456789")).toBeNull();
    expect(suggestCommentGif("tên riêng và số 0123456789")?.query).toBe("reaction");
  });
});
