import { describe, expect, it } from "vitest";
import { suggestCommentGif } from "./commentGifSuggestion";

describe("GIF suggestions from local comment intent", () => {
  it.each([
    ["ủa là sao", "confused what reaction"],
    ["Ủa… là sao vậy?", "confused what reaction"],
    ["oke", "thumbs up approval"],
    ["ok rồi nha", "thumbs up approval"],
    ["không oke", "nope shaking head"],
    ["Đỉnh quá!", "applause"],
    ["CƯỜI quá", "laughing reaction"],
    ["hahaha", "laughing reaction"],
    ["cảm ơn anh", "thank you gratitude"],
    ["xin chào", "hello waving hand"],
  ])("maps %s to a specific search", (draft, query) => {
    expect(suggestCommentGif(draft)?.query).toBe(query);
  });

  it.each([" ", "☎ 0123456789", "định xem tối nay", "tên riêng và số 0123456789", "token", "xem tập hai hay tập ba"])(
    "does not search for unrecognized text: %s",
    (draft) => { expect(suggestCommentGif(draft)).toBeNull(); },
  );
});
