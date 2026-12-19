import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const gif = "https://media2.giphy.com/media/v1.Y0lEPQ/movie-id/200.gif";
const rootRow = {
  id: "comment-a", movie_slug: "film", user_id: "viewer", parent_id: null,
  body: "Cảnh này đẹp", created_at: "2026-12-19T01:00:00Z", likes: [{ count: 3 }], children: [{ count: 1 }],
};
const replyRow = { ...rootRow, parent_id: "comment-a", id: "comment-b" };
const missingGif = { code: "42703", message: "column movie_comments.gif_url does not exist" };

function response(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

describe("GIF comment service HTTP behavior", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubEnv("VITE_SUPABASE_URL", "https://fixture-only.supabase.invalid");
    vi.stubEnv("VITE_SUPABASE_ANON_KEY", "fixture-anon-key");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("reads trusted GIFs and preserves comment pagination/aggregates", async () => {
    const network = vi.fn().mockResolvedValue(response([{ ...rootRow, gif_url: gif }, { ...replyRow, gif_url: "https://elsewhere.example/img.gif" }]));
    vi.stubGlobal("fetch", network);
    const { fetchCommentPage } = await import("./supabaseService");
    const page = await fetchCommentPage("film");
    expect(page.items.map((item) => item.gifUrl)).toEqual([gif, null]);
    expect(page.items[0].likeCount).toBe(3);
    expect(page.items[0].replyCount).toBe(1);
    const request = new URL(network.mock.calls[0][0]);
    expect(request.searchParams.get("order")).toBe("created_at.desc,id.desc");
    expect(request.searchParams.get("limit")).toBe("21");
    expect(request.searchParams.get("select")).toContain("gif_url");
  });

  it("retried legacy reads omit the unavailable column, including later reply pages", async () => {
    const network = vi.fn()
      .mockResolvedValueOnce(response(missingGif, 400))
      .mockResolvedValueOnce(response([rootRow]))
      .mockResolvedValueOnce(response([replyRow]));
    vi.stubGlobal("fetch", network);
    const { fetchCommentPage } = await import("./supabaseService");
    expect((await fetchCommentPage("film")).items[0].gifUrl).toBeNull();
    expect((await fetchCommentPage("film", { rootId: "comment-a" })).items[0].gifUrl).toBeNull();
    expect(network).toHaveBeenCalledTimes(3);
    const selects = network.mock.calls.map(([url]) => new URL(url).searchParams.get("select"));
    expect(selects[0]).toContain("gif_url");
    expect(selects[1]).not.toContain("gif_url");
    expect(selects[2]).not.toContain("gif_url");
  });

  it("only retries the named GIF column, not another bad schema or authorization", async () => {
    const network = vi.fn().mockResolvedValue(response({ code: "42703", message: "column author_pointer does not exist" }, 400));
    vi.stubGlobal("fetch", network);
    const { fetchCommentPage } = await import("./supabaseService");
    await expect(fetchCommentPage("film")).rejects.toThrow("Không tải được bình luận");
    expect(network).toHaveBeenCalledTimes(1);
  });

  it("inserts a GIF-only reply with original routing and never posts an unsafe URL", async () => {
    const network = vi.fn().mockResolvedValue(response({ ...replyRow, body: "", gif_url: gif }, 201));
    vi.stubGlobal("fetch", network);
    const { postComment } = await import("./supabaseService");
    const parent = { userId: "reader", commentId: "comment-b" };
    const posted = await postComment("film", "viewer", "", "comment-a", parent, gif);
    expect(posted?.gifUrl).toBe(gif);
    const request = network.mock.calls[0][1];
    expect(request.method).toBe("POST");
    expect(JSON.parse(request.body)).toMatchObject({
      body: "", gif_url: gif, parent_id: "comment-a", reply_to_user_id: "reader", reply_to_comment_id: "comment-b",
    });
    await expect(postComment("film", "viewer", "", null, null, "https://not-giphy.test/hello.gif")).rejects.toThrow("GIPHY");
    expect(network).toHaveBeenCalledTimes(1);
  });

  it("preserves text-only posting on legacy schema and never downgrades a failed GIF insert", async () => {
    const network = vi.fn()
      .mockResolvedValueOnce(response(rootRow, 201))
      .mockResolvedValueOnce(response({ code: "PGRST204", message: "Could not find the 'gif_url' column of 'movie_comments'" }, 400))
      .mockResolvedValueOnce(response({ code: "23514", message: "body length check failed" }, 400));
    vi.stubGlobal("fetch", network);
    const { postComment } = await import("./supabaseService");
    expect((await postComment("film", "viewer", "Cảnh này đẹp"))?.gifUrl).toBeNull();
    expect(JSON.parse(network.mock.calls[0][1].body)).not.toHaveProperty("gif_url");
    expect(new URL(network.mock.calls[0][0]).searchParams.get("select")).not.toContain("gif_url");
    await expect(postComment("film", "viewer", "Cảnh này đẹp", null, null, gif)).rejects.toThrow("Máy chủ chưa hỗ trợ");
    await expect(postComment("film", "viewer", "", null, null, gif)).rejects.toThrow("Hãy thêm một lời nhắn");
    expect(network).toHaveBeenCalledTimes(3);
  });
});
