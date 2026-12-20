import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const versionTag = /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/u;
const repoSlug = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u;

function decodeSignatureFile(text, name) {
  const input = text.trim();
  if (!/^[a-zA-Z0-9+/]+={0,2}$/u.test(input) || Buffer.from(input, 'base64').toString('base64') !== input) {
    throw new Error(`${name} is not Tauri base64 data`);
  }
  return Buffer.from(input, 'base64').toString('utf8');
}

function releaseNotes(changelog, version) {
  const lines = changelog.split(/\r?\n/u);
  const start = lines.indexOf(`## [${version}]`);
  if (start < 0) return '';
  const notes = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith('## ')) break;
    if (line.startsWith('- ')) notes.push(line);
  }
  return notes.join('\n');
}

export function writeUpdaterManifest({
  directory, tag, repository, publicKey, changelog = '', now = new Date(),
  verify = (artifact, key, signature) =>
    execFileSync('minisign', ['-V', '-q', '-m', artifact, '-p', key, '-x', signature], { stdio: 'pipe' }),
}) {
  if (!versionTag.test(tag)) throw new Error('Expected a stable vMAJOR.MINOR.PATCH tag');
  if (!repoSlug.test(repository) || repository.split('/').some((value) => value === '.' || value === '..')) {
    throw new Error('Invalid GitHub repository');
  }
  const version = tag.slice(1);
  const files = readdirSync(directory);
  const output = join(directory, 'latest.json');
  if (files.includes('latest.json')) throw new Error('Refusing to overwrite latest.json');
  const only = (predicate, type) => {
    const picks = files.filter(predicate);
    if (picks.length !== 1) throw new Error(`Expected exactly one ${type} updater artifact`);
    return picks[0];
  };
  const artifacts = [
    ['darwin-aarch64', `rust-movie-${version}-macos-aarch64.app.tar.gz`],
    ['darwin-x86_64', `rust-movie-${version}-macos-x86_64.app.tar.gz`],
    ['windows-x86_64-nsis', only((file) => file.endsWith(`_${version}_x64-setup.exe`), 'NSIS')],
    ['windows-x86_64-msi', only((file) => file.startsWith(`Rust.Movie_${version}_x64_`) &&
      file.endsWith('.msi'), 'MSI')],
  ];
  const tmp = mkdtempSync(join(tmpdir(), 'rustmovie-release-key-'));
  const key = join(tmp, 'public-key');
  const signatureFile = join(tmp, 'signature');
  const platforms = {};
  try {
    writeFileSync(key, decodeSignatureFile(publicKey, 'Public key'));
    for (const [platform, artifact] of artifacts) {
      if (!files.includes(artifact) || !files.includes(`${artifact}.sig`)) {
        throw new Error(`Updater artifact or signature is missing for ${platform}`);
      }
      const signature = readFileSync(join(directory, `${artifact}.sig`), 'utf8').trim();
      const decoded = decodeSignatureFile(signature, `${artifact}.sig`);
      writeFileSync(signatureFile, decoded);
      verify(resolve(directory, artifact), key, signatureFile);
      const trustedComment = decoded.split(/\r?\n/u).find((line) => line.startsWith('trusted comment: '));
      if (!trustedComment?.slice('trusted comment: '.length).split('\t').includes(`version:${version}`)) {
        throw new Error(`Updater signature does not bind ${artifact} to ${version}`);
      }
      platforms[platform] = {
        url: `https://github.com/${repository}/releases/download/${tag}/${encodeURIComponent(artifact)}`,
        signature,
      };
    }
    // Tauri prefers the original Windows installer kind and uses this fallback
    // only when an installation type cannot be inferred.
    platforms['windows-x86_64'] = platforms['windows-x86_64-nsis'];
    const manifest = { version, notes: releaseNotes(changelog, version), pub_date: now.toISOString(), platforms };
    writeFileSync(output, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx' });
    return manifest;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const [directory, tag, repository] = process.argv.slice(2);
  writeUpdaterManifest({
    directory, tag, repository, publicKey: process.env.RUSTMOVIE_UPDATER_PUBKEY ?? '',
    changelog: readFileSync('CHANGELOG.md', 'utf8'),
  });
}
