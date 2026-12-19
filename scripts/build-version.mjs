import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";

const SHA = /^[\da-f]{40}$/i;
const TAG = /^v\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/;
const clean = (line) => line.trim().replace(/\s+/g, " ").slice(0, 160);
const bullets = (text) => text.split(/\r?\n/)
  .filter((line) => /^\s*[-*]\s+\S/.test(line))
  .map((line) => clean(line.replace(/^\s*[-*]\s+/, "")));

export function matchingChangelog(text, label) {
  const headings = [...text.matchAll(/^(#{1,6})\s+([^\r\n]+)\r?$/gm)];
  for (const [index, heading] of headings.entries()) {
    const release = heading[2].trim().match(/^\[?([^\]\s]+)\]?(?:\s|$)/)?.[1];
    if (release?.replace(/^v/, "") !== label.replace(/^v/, "")) continue;
    const next = headings.slice(index + 1).find((item) => item[1].length <= heading[1].length);
    return bullets(text.slice(heading.index + heading[0].length, next?.index));
  }
  return [];
}

function githubUrl(remote) {
  const match = String(remote).trim().match(/^(?:https:\/\/github\.com\/|ssh:\/\/git@github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?$/);
  if (!match || match.slice(1).some((part) => part === "." || part === "..")) return null;
  return `https://github.com/${match[1]}/${match[2]}`;
}

export function getBuildVersion(cwd = process.cwd(), env = process.env) {
  const git = (...args) => {
    try {
      return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 2500 }).trim();
    } catch {
      return "";
    }
  };
  const localSha = git("rev-parse", "HEAD");
  const vercelSha = env.VERCEL === "1" ? env.VERCEL_GIT_COMMIT_SHA : undefined;
  const actionsSha = env.GITHUB_ACTIONS === "true" ? env.GITHUB_SHA : undefined;
  const deploymentSha = vercelSha || actionsSha;
  if (localSha && deploymentSha && localSha !== deploymentSha) return null;
  const sha = localSha || vercelSha;
  if (!SHA.test(sha ?? "")) return null;
  const deployment = env.VERCEL === "1" && /^dpl_[A-Za-z0-9]{8,64}$/.test(env.VERCEL_DEPLOYMENT_ID || "")
    ? env.VERCEL_DEPLOYMENT_ID : undefined;

  const tag = git("tag", "--points-at", sha, "--sort=-version:refname").split("\n").find((line) => TAG.test(line));
  const shortSha = sha.slice(0, 7);
  const buildFile = (name) => {
    if (localSha) return git("show", `${sha}:${name}`);
    if (vercelSha) {
      try { return readFileSync(join(cwd, name), "utf8"); } catch { /* Source bundle may omit optional files. */ }
    }
    return "";
  };
  const changelogText = buildFile("CHANGELOG.md");
  const unreleased = tag ? [] : matchingChangelog(changelogText, "Unreleased");
  let packageVersion = "";
  if (!tag && changelogText) {
    try {
      const version = `v${JSON.parse(buildFile("package.json")).version}`;
      if (TAG.test(version)) packageVersion = version;
    } catch {
      // Builds without project metadata fall back to the short commit ID.
    }
  }
  const versionNotes = packageVersion ? matchingChangelog(changelogText, packageVersion) : [];
  const label = tag || ((unreleased.length || versionNotes.length) && packageVersion ? `${packageVersion} · ${shortSha}` : shortSha);
  const base = git("describe", "--tags", "--abbrev=0", "--match", "v[0-9]*", tag ? `${sha}^` : sha);
  const changelog = tag ? matchingChangelog(changelogText, tag)
    : unreleased.length ? unreleased : versionNotes.length ? versionNotes : matchingChangelog(changelogText, shortSha);
  const annotation = tag && git("cat-file", "-t", `refs/tags/${tag}`) === "tag"
    ? bullets(git("for-each-ref", "--format=%(contents)", `refs/tags/${tag}`)) : [];
  const previous = env.VERCEL === "1" ? env.VERCEL_GIT_PREVIOUS_SHA : undefined;
  const since = previous !== sha && SHA.test(previous ?? "")
    && git("merge-base", previous, sha) === previous ? previous : base;
  const notes = [...new Set(changelog.length ? changelog : annotation.length ? annotation :
    (localSha
      ? git("log", "--no-merges", "-6", "--format=%s", since ? `${since}..${sha}` : sha)
      : vercelSha && env.VERCEL_GIT_COMMIT_MESSAGE?.split(/\r?\n/, 1)[0] || "").split("\n").map(clean).filter(Boolean)
  )].slice(0, 6);
  if (!notes.length) return null;
  const providerRepo = env.VERCEL_GIT_PROVIDER === "github" && env.VERCEL_GIT_REPO_OWNER && env.VERCEL_GIT_REPO_SLUG
    ? `https://github.com/${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`
    : actionsSha && env.GITHUB_REPOSITORY ? `https://github.com/${env.GITHUB_REPOSITORY}` : "";
  const repo = githubUrl(git("remote", "get-url", "origin")) || githubUrl(providerRepo);
  const localPreview = env.RUSTMOVIE_LOCAL_BUILD === "1" || env.VITE_RUSTMOVIE_LOCAL_PREVIEW === "1";
  return { id: deployment || sha, label, notes, url: repo && !localPreview ? `${repo}/commit/${sha}` : null };
}
