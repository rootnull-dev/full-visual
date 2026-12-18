# Security

## Reporting a vulnerability

Please report security problems privately through GitHub: **Security → Report a vulnerability** on this repository
(a private security advisory). Do not open a public issue for something exploitable.

Include what you found, how to reproduce it and what an attacker could do. You should get a reply within a week.

## What matters most here

- The **workspace server** (`npm run workspace`) listens on `127.0.0.1` only and refuses cross-origin requests. A way
  to reach it from another origin or host, or to read or write files outside the repository through it, is a
  vulnerability.
- **API keys** live only in the git-ignored `.env`. Anything that prints, logs, commits or sends a key somewhere
  other than its own provider is a vulnerability.
- **Paid calls** must never happen without `--allow-paid` (CLI) or the explicit confirmation in the workspace.
- FV runs third-party tools locally (FFmpeg, Chromium via Remotion, Python packages, optional yt-dlp and Blender).
  Report issues in those projects upstream; report here if FV passes untrusted input to them unsafely.

## Supported versions

The latest release and `main`.
