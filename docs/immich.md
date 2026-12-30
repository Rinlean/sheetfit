# Immich Setup

[Back to README](../README.md) · [Features, Presets & Shortcuts](features.md) · [Architecture & Development](architecture.md)

[Immich](https://immich.app/) is a self-hosted, open-source photo and video backup server (similar to Google Photos). SheetFit includes optional two-way Immich integration so you can pull photos straight from your library and save finished sheets back.

## What It Supports

- Browse and import full-resolution photos from Albums, Recent, or Search.
- Save finished collages back to Immich, optionally into an existing or new album.
- Route requests through SheetFit's local `127.0.0.1` proxy (`/api/immich/*`) to avoid CORS issues and keep canvas exports untainted.

## Setup

1. In Immich, go to **Account Settings → API Keys** and create a key.
2. In SheetFit, click **Connect Immich** in the top bar.
3. Enter:
   - Server URL: e.g. `http://your-immich-host:2283` (`http://` or `https://`)
   - API Key: paste your key
4. Click **Test & Save**.

Settings stay in your browser's `localStorage` and go through SheetFit's `127.0.0.1` proxy. You can also set optional fallback environment variables in `.env` (see [`.env.example`](../.env.example); never commit `.env`).

> **Security note:** SheetFit binds to `127.0.0.1` by default and is built for local, single-user use. Do not expose the proxy directly to the public internet without adding authentication and TLS.
