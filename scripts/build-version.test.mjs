import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "vitest";
import { getBuildVersion, matchingChangelog } from "./build-version.mjs";

test("matches exact Git version and keeps subsections without importing unreleased notes", () => {
  const input = "# Changes\n## [Unreleased]\n- Not deployed\n## [1.2.3] - 2026-12-19\n### Added\n- Live feed\n### Fixed\n* Focus\n## [1.2.2]\n- Old";
  assert.deepEqual(matchingChangelog(input, "v1.2.3"), ["Live feed", "Focus"]);
  assert.deepEqual(matchingChangelog(input, "v1.2.4"), []);
});

test("uses only notes reachable from the built commit and excludes mutable draft text", ({ onTestFinished }) => {
  const cwd = mkdtempSync(join(tmpdir(), "rust-version-"));
  onTestFinished(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.test");
  git("remote", "add", "origin", "git@github.com:fixture/rust.git");
  git("commit", "--allow-empty", "-qm", "Old version");
  git("tag", "v1.0.0");
  git("commit", "--allow-empty", "-qm", "New player controls");
  git("tag", "-am", "v1.1.0\n\n- Improved navigation", "v1.1.0");
  const release = git("rev-parse", "HEAD");
  assert.deepEqual(getBuildVersion(cwd, {}), {
    id: release,
    label: "v1.1.0",
    notes: ["Improved navigation"],
    url: `https://github.com/fixture/rust/commit/${release}`,
  });
  git("commit", "--allow-empty", "-qm", "Fix keyboard focus");
  git("commit", "--allow-empty", "-qm", "Handle missing episodes");
  const sha = git("rev-parse", "HEAD");
  writeFileSync(join(cwd, "CHANGELOG.md"), `## [${sha.slice(0, 7)}]\n- Fake uncommitted entry\n`);
  assert.deepEqual(getBuildVersion(cwd, {}).notes, ["Handle missing episodes", "Fix keyboard focus"]);
  const vercel = { VERCEL: "1", VERCEL_GIT_COMMIT_SHA: sha, VERCEL_DEPLOYMENT_ID: "dpl_12345678", VERCEL_GIT_PREVIOUS_SHA: git("rev-parse", "HEAD^") };
  assert.equal(getBuildVersion(cwd, vercel).id, "dpl_12345678");
  assert.deepEqual(getBuildVersion(cwd, vercel).notes, ["Handle missing episodes"]);
  assert.equal(getBuildVersion(cwd, { ...vercel, VERCEL_GIT_COMMIT_SHA: release }), null);
});

test("no-Git Vercel uses only its own valid Git metadata; offline non-Git stays quiet", ({ onTestFinished }) => {
  const cwd = mkdtempSync(join(tmpdir(), "rust-version-no-git-"));
  onTestFinished(() => rmSync(cwd, { force: true, recursive: true }));
  assert.equal(getBuildVersion(cwd, {}), null);
  const sha = "a".repeat(40);
  const vercel = {
    VERCEL: "1", VERCEL_GIT_COMMIT_SHA: sha, VERCEL_GIT_COMMIT_MESSAGE: "Actual deployed subject\n\nBody",
    VERCEL_DEPLOYMENT_ID: "fake", VERCEL_GIT_PROVIDER: "github", VERCEL_GIT_REPO_OWNER: "fixture", VERCEL_GIT_REPO_SLUG: "rust",
  };
  assert.deepEqual(getBuildVersion(cwd, vercel), {
    id: sha, label: "aaaaaaa", notes: ["Actual deployed subject"], url: `https://github.com/fixture/rust/commit/${sha}`,
  });
  assert.equal(getBuildVersion(cwd, { ...vercel, VERCEL_GIT_COMMIT_MESSAGE: "" }), null);
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ version: "1.0.7" }));
  writeFileSync(join(cwd, "CHANGELOG.md"), "## [1.0.7]\n- Ghi chú cùng bản web");
  assert.equal(getBuildVersion(cwd, vercel).label, "v1.0.7 · aaaaaaa");
  assert.deepEqual(getBuildVersion(cwd, vercel).notes, ["Ghi chú cùng bản web"]);
  assert.equal(getBuildVersion(cwd, {}), null);
});

test("shows committed release notes for an untagged preview without relabeling a published version", ({ onTestFinished }) => {
  const cwd = mkdtempSync(join(tmpdir(), "rust-preview-notes-"));
  onTestFinished(() => rmSync(cwd, { force: true, recursive: true }));
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trim();
  git("init", "-q");
  git("config", "user.name", "Fixture");
  git("config", "user.email", "fixture@example.test");
  git("remote", "add", "origin", "https://github.com/fixture/rust.git");
  writeFileSync(join(cwd, "package.json"), JSON.stringify({ version: "1.0.6" }));
  writeFileSync(join(cwd, "CHANGELOG.md"), "# Notes\n## [Unreleased]\n- New design\n## [1.0.6]\n- Published package");
  git("add", "package.json", "CHANGELOG.md");
  git("commit", "-qm", "Write release notes");
  const sha = git("rev-parse", "HEAD");
  writeFileSync(join(cwd, "CHANGELOG.md"), "## [Unreleased]\n- Edited but not committed");
  assert.equal(getBuildVersion(cwd, {}).label, `v1.0.6 · ${sha.slice(0, 7)}`);
  assert.deepEqual(getBuildVersion(cwd, {}).notes, ["New design"]);
  assert.equal(getBuildVersion(cwd, {}).url, `https://github.com/fixture/rust/commit/${sha}`);
  assert.equal(getBuildVersion(cwd, { RUSTMOVIE_LOCAL_BUILD: "1" }).url, null);
  git("tag", "v1.0.6");
  assert.equal(getBuildVersion(cwd, {}).label, "v1.0.6");
  assert.deepEqual(getBuildVersion(cwd, {}).notes, ["Published package"]);
});
