import { mkdtempSync, rmSync, writeFileSync, existsSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { writeUpdaterManifest } from './write-updater-manifest.mjs';

const files = [
  'rust-movie-1.2.3-macos-aarch64.app.tar.gz',
  'rust-movie-1.2.3-macos-x86_64.app.tar.gz',
  'Rust.Movie_1.2.3_x64-setup.exe',
  'Rust.Movie_1.2.3_x64_en-US.msi',
];
const encode = (data) => Buffer.from(data).toString('base64');
const signature = (version) => encode(`untrusted comment: mock\nABC\ntrusted comment: timestamp:10\tfile:mock\tversion:${version}\nXYZ\n`);

describe('desktop updater manifest', () => {
  let directory;
  let options;
  beforeEach(() => {
    directory = mkdtempSync(join(tmpdir(), 'rustmovie-manifest-test-'));
    for (const name of files) {
      writeFileSync(join(directory, name), 'fixture');
      writeFileSync(join(directory, `${name}.sig`), signature('1.2.3'));
    }
    options = {
      directory, tag: 'v1.2.3', repository: 'owner/repo', publicKey: encode('mock key'),
      changelog: '## [Unreleased]\n- Not here\n## [1.2.3]\n- Signed\n\n## [1.2.2]\n- Old\n',
      now: new Date(0), verify: vi.fn(),
    };
  });
  afterEach(() => rmSync(directory, { recursive: true, force: true }));
  const published = () => existsSync(join(directory, 'latest.json'));

  it('maps both macOS architectures and preserves both Windows installers', () => {
    const { platforms, notes, pub_date, version } = writeUpdaterManifest(options);
    expect(options.verify.mock.calls.map((call) => basename(call[0]))).toEqual(files);
    expect(version).toBe('1.2.3');
    expect(notes).toBe('- Signed');
    expect(pub_date).toBe('1970-01-01T00:00:00.000Z');
    expect(platforms['windows-x86_64-msi']).toEqual({
      url: 'https://github.com/owner/repo/releases/download/v1.2.3/Rust.Movie_1.2.3_x64_en-US.msi',
      signature: signature('1.2.3'),
    });
    expect(platforms['windows-x86_64']).toEqual(platforms['windows-x86_64-nsis']);
    expect(published()).toBe(true);
  });

  it('does not publish if a platform signature is missing', () => {
    unlinkSync(join(directory, `${files[1]}.sig`));
    expect(() => writeUpdaterManifest(options)).toThrow(/darwin-x86_64/u);
    expect(published()).toBe(false);
  });

  it('does not publish if a signature is invalid or not bound to the tag', () => {
    writeFileSync(join(directory, `${files[1]}.sig`), signature('1.2.2'));
    expect(() => writeUpdaterManifest(options)).toThrow(/does not bind/u);
    expect(published()).toBe(false);
    options.verify.mockImplementation(() => { throw new Error('Signature verification failed'); });
    expect(() => writeUpdaterManifest(options)).toThrow(/verification failed/u);
    expect(published()).toBe(false);
  });

  it('does not overwrite an already verified manifest', () => {
    writeUpdaterManifest(options);
    expect(() => writeUpdaterManifest(options)).toThrow(/overwrite/);
  });
});
