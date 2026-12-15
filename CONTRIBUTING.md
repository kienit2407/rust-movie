# Contributing to rust-movie

Thanks for your interest in contributing! **rust-movie** is a native desktop movie
browser built with **Rust + Tauri v2 + React (TypeScript)**. Contributions of all
kinds are welcome: bug reports, fixes, features, docs, and translations.

## Getting started

### Prerequisites

- [Node.js](https://nodejs.org) 22+ and npm
- [Rust](https://rustup.rs) (stable toolchain)
- Platform deps for Tauri v2 on Linux only (macOS/Windows work out of the box)

### Run locally

```bash
# 1. Clone
git clone https://github.com/kienit2407/rust-movie.git
cd rust-movie

# 2. Install frontend deps
npm install

# 3. Run the desktop app in dev mode (Vite + Tauri)
npm run tauri dev
```

The app runs in **Guest / Local SQLite mode** by default — no configuration needed.
If you have a Supabase project, copy `.env.example` to `.env` and set:

```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

### Tests & checks

```bash
npm run typecheck   # TypeScript
npm run lint        # ESLint
npm run test        # Frontend tests
npm run build       # Production frontend build

cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

CI runs all of the above on every push and PR to `main`, so please run them
locally before opening a pull request.

## How to contribute

1. **Fork** the repo and create a branch from `main`
   (`git checkout -b feat/my-feature`).
2. **Keep PRs focused** — one feature or fix per PR.
3. **Match the code style**: Rust via `rustfmt` + `clippy` (warnings are errors),
   TypeScript/React via the repo ESLint config.
4. **Write tests** for new logic where practical.
5. **Commit messages**: use clear, imperative messages
   (`feat: add watchlist filter`, `fix: handle empty search results`).
6. Open the PR against `main` and fill in the checklist below.

## PR checklist

- [ ] `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build` pass
- [ ] `cargo clippy ... -D warnings` and `cargo test` pass
- [ ] Branch is up to date with `main`
- [ ] Docs/README updated if behavior or setup changed
- [ ] Screenshots attached for UI changes
- [ ] Linked issue referenced (if any)

## Reporting bugs & requesting features

Open a [GitHub issue](https://github.com/kienit2407/rust-movie/issues) with:

- What you did, what happened, and what you expected
- OS + app version
- Steps to reproduce (for bugs)

## License

By contributing, you agree that your contributions are licensed under the
[GNU GPL v3.0](LICENSE).
