import { describe, expect, it } from "vitest";
import { flattenCommentThread } from "./commentThreads";
import type { MovieComment } from "../types/movie";

const reply = (id: string, to: string): MovieComment => ({
  id, userId: "author", movieSlug: "film", parentCommentId: "root", replyToCommentId: to,
  content: id, likeCount: 0, replyCount: 0, createdAt: "2026-12-19T00:00:00Z",
});

describe("film reply tree", () => {
  it("follows immediate targets without treating every reply as a direct child", () => {
    const rows = [reply("a", "root"), reply("b", "root"), reply("nested", "a"), reply("deep", "nested")];
    expect(flattenCommentThread("root", rows).map(({ comment, depth }) => [comment.id, depth]))
      .toEqual([["a", 0], ["nested", 1], ["deep", 2], ["b", 0]]);
  });
  it("never silently drops deleted/missing or cyclic reply targets", () => {
    const rows = [reply("lost", "deleted"), reply("x", "y"), reply("y", "x"), reply("self", "self")];
    expect(flattenCommentThread("root", rows).map(({ comment, missingTarget }) => [comment.id, missingTarget]))
      .toEqual([["lost", true], ["x", true], ["y", true], ["self", true]]);
  });
});
