# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| latest  | ✅        |

Security fixes are applied to the latest released version only.

## Reporting a vulnerability

**Please do not open a public issue for security-sensitive reports.**

Email **trungkien24072005@gmail.com** with:

- Description of the vulnerability and its impact
- Steps to reproduce (ideally a minimal repro or PoC)
- Affected version(s) / commit
- Suggested fix, if you have one

You can expect:

- Acknowledgement within a few days
- An assessment and timeline for the fix
- Credit in the release notes if you want it

## Scope notes

- The app runs in **Guest / Local SQLite mode** by default; data stays on your
  machine. Supabase credentials (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
  are optional build-time env vars — never commit real secrets.
- Tauri commands in `src-tauri/src` are the main attack surface for local
  input; IPC allowlists in `src-tauri/tauri.conf.json` should stay minimal.

## Feedback & general questions

For non-security feedback, use
[GitHub issues](https://github.com/kienit2407/rust-movie/issues) or the same
email: trungkien24072005@gmail.com.
