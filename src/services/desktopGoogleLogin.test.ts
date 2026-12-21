import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  desktop: vi.fn(() => true),
  open: vi.fn(async () => {}),
  start: vi.fn(async () => "http://127.0.0.1:43821/auth/callback"),
  listen: vi.fn(),
  unlisten: vi.fn(),
  authorize: vi.fn(),
  exchange: vi.fn(),
  setSession: vi.fn(),
}));

vi.mock("@supabase/supabase-js", () => ({
  createClient: () => ({
    auth: {
      signInWithOAuth: mocks.authorize,
      exchangeCodeForSession: mocks.exchange,
      setSession: mocks.setSession,
    },
  }),
}));
vi.mock("@tauri-apps/api/event", () => ({ listen: mocks.listen }));
vi.mock("./tauriApi", () => ({
  isTauriRuntime: mocks.desktop,
  openExternalUrl: mocks.open,
  startOAuthListener: mocks.start,
}));

let receive: (payload: Record<string, unknown>) => void;

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  vi.stubEnv("VITE_SUPABASE_URL", "https://test.invalid");
  vi.stubEnv("VITE_SUPABASE_ANON_KEY", "test-key");
  mocks.desktop.mockReturnValue(true);
  mocks.authorize.mockResolvedValue({ data: { url: "https://test.invalid/authorize" }, error: null });
  mocks.listen.mockImplementation(async (_event, callback) => {
    receive = (payload) => callback({ payload });
    return mocks.unlisten;
  });
  mocks.exchange.mockResolvedValue({ data: { session: { user: { id: "fixture" } } }, error: null });
});

afterEach(() => vi.unstubAllEnvs());

describe("desktop Google sign-in", () => {
  it("waits for the app session, even after opening the browser", async () => {
    const { signInWithGoogle } = await import("./supabaseService");
    const complete = vi.fn();
    const login = signInWithGoogle().then(complete);
    await vi.waitFor(() => expect(mocks.open).toHaveBeenCalledOnce());
    expect(complete).not.toHaveBeenCalled();
    receive({ code: "fixture-code" });
    await login;
    expect(mocks.exchange).toHaveBeenCalledWith("fixture-code");
    expect(complete).toHaveBeenCalledWith(true);
    expect(mocks.unlisten).toHaveBeenCalledOnce();
  });

  it("handles the returned token pair without opening a duplicate login", async () => {
    const { signInWithGoogle } = await import("./supabaseService");
    mocks.setSession.mockResolvedValue({ data: { session: { user: { id: "fixture" } } }, error: null });
    const login = signInWithGoogle(true);
    const duplicate = signInWithGoogle();
    await vi.waitFor(() => expect(mocks.open).toHaveBeenCalledOnce());
    receive({ accessToken: "fixture-access", refreshToken: "fixture-refresh" });
    await expect(Promise.all([login, duplicate])).resolves.toEqual([true, true]);
    expect(mocks.setSession).toHaveBeenCalledWith({ access_token: "fixture-access", refresh_token: "fixture-refresh" });
    expect(mocks.unlisten).toHaveBeenCalledOnce();
  });

  it("rejects failures instead of reporting success to the login popup", async () => {
    const { signInWithGoogle } = await import("./supabaseService");
    mocks.exchange.mockResolvedValue({ data: { session: null }, error: new Error("exchange failed") });
    const login = signInWithGoogle();
    const error = expect(login).rejects.toThrow("chưa nhận được phiên đăng nhập");
    await vi.waitFor(() => expect(mocks.open).toHaveBeenCalledOnce());
    receive({ code: "invalid-fixture" });
    await error;
    expect(mocks.unlisten).toHaveBeenCalledOnce();
  });

  it("keeps browser login on its existing redirect flow", async () => {
    mocks.desktop.mockReturnValue(false);
    const { signInWithGoogle } = await import("./supabaseService");
    await expect(signInWithGoogle()).resolves.toBe(false);
    expect(mocks.start).not.toHaveBeenCalled();
    expect(mocks.open).not.toHaveBeenCalled();
  });
});
