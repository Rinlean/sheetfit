# SheetFit

> Local-first photo collage and print-sheet editor built for exact-size multi-page printing — with optional two-way **Immich** integration.

![License: MIT](https://img.shields.io/badge/license-MIT-2D6A4F.svg)
![Node](https://img.shields.io/badge/node-20%2B-1B2220.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-2D6A4F.svg)
![Tests](https://img.shields.io/badge/tests-Vitest-2D6A4F.svg)

SheetFit turns a folder of photos (or an album from your self-hosted [Immich](https://immich.app/) library) into clean, print-ready multi-page sheets. Lock ID/passport prints to exact physical millimeters, let the rest auto-arrange into balanced justified rows with zero unwanted cropping, preview cut marks and captions live, and export at **150 / 300 DPI** as PNG, JPEG, ZIP, or exact-size multi-page PDF.

I built this as a homelab project so I can back up my photos to [Immich](https://immich.app/) (a self-hosted, open-source photo and video backup platform, similar to Google Photos), access them directly, and put together print collages in one place—since I couldn't find any collage or print-sheet tool with Immich integration.

---

## Screenshots

| Light Mode | Dark Mode |
| :---: | :---: |
| ![SheetFit light mode workspace](docs/screenshots/light-workspace.png) | ![SheetFit dark mode workspace](docs/screenshots/dark-workspace.png) |

---

## Key Features

- **Local-first & private:** Runs on `127.0.0.1` with no backend database and no cloud uploads. Your draft layout and uploaded photo blobs auto-save locally in browser `IndexedDB`.
- **Drag-and-drop & click-to-upload:** Drop `PNG`, `JPEG`, or `WebP` files onto the left rail or directly onto the sheet canvas.
- **Deterministic multi-page auto-arrange:** Packs photos into readable justified rows and overflows cleanly onto `Page 2, 3, …` instead of crushing images below a readable minimum row height.
- **Per-page orientation:** Toggle **Portrait / Landscape** independently on every sheet without affecting other pages.
- **Exact physical print presets:** Lock individual photos to exact `mm`/`in` print sizes (`1×1 in`, `2×2 in`, `Passport`, `Wallet`, `3R`, `4R`, `5R`). Preset box orientation automatically matches each photo's rotated aspect ratio without silently rotating image pixels. Oversized presets are **never silently shrunk** — SheetFit displays a warning with one-click **Switch to Auto-fit** or **Rotate page** fixes.
- **Per-photo editing:**
  - Full photo (`Contain`) by default with zero cropping
  - Toggleable **Crop/Fill** mode with direct drag-to-pan framing and zoom
  - **Auto-fit size weight slider** (`0.5×–3.0×`)
  - **Rotate 90°** clockwise
  - Drag-to-reorder in the tray
  - Undoable delete
- **Print helpers & styling:**
  - Margins, gap between photos, and sheet background color (white, parchment, black, or custom hex)
  - Rounded corners and border frame width/color
  - **Cut marks** (`Off`, `Corner ticks`, or `Dashed grid`) for straight scissor trimming
  - **Captions** (`Off`, `Filename`, `Date`, or `Both`)
  - Shared Canvas 2D renderer guarantees what you see on screen matches the exported printout
- **Undo / Redo:** 50-step serializable history stack (`Ctrl+Z` / `Ctrl+Y` / `Ctrl+Shift+Z`).
- **Print-ready export:**
  - **PNG** (lossless) and **JPEG** (adjustable quality slider)
  - **ZIP** archive for multi-page PNG/JPEG exports
  - **PDF** with exact physical `mm` page sizes matching each page's portrait/landscape orientation at **150** or **300 DPI**
- **Two-way Immich integration (optional):**
  - Browse and import full-resolution photos from **Albums**, **Recent**, or **Search**
  - Explicitly **save finished collages back to Immich**, optionally adding them to an existing or newly created album
  - Built-in local `127.0.0.1` proxy (`/api/immich/*`) eliminates CORS issues and keeps canvas exports untainted

---

## Quick Start

**Requirements:** Node.js 20+ and npm.

```bash
git clone https://github.com/Rinlean/sheetfit.git
cd sheetfit
npm install
npm run dev
```

Open **`http://127.0.0.1:5173/`**.

### Production Build (Local Server)

```bash
npm run build
npm run serve
```

Serves both the built static frontend and the `/api/immich/*` proxy on **`http://127.0.0.1:4173/`**.

---

## Optional Immich Setup

1. In Immich, go to **Account Settings → API Keys** and create a key.
2. In SheetFit, click **Connect Immich** in the top bar.
3. Enter:
   - **Server URL:** e.g. `http://your-immich-host:2283` (`http://` or `https://`)
   - **API Key:** paste your key
4. Click **Test & Save**.

Settings are stored locally in your browser's `localStorage` and forwarded through SheetFit's `127.0.0.1` proxy. You can also provide optional fallback environment variables via `.env` (see [`.env.example`](.env.example); never commit `.env`).

> **Security note:** SheetFit binds to `127.0.0.1` by default and is designed for local, single-user use. Do not expose the proxy directly to the public internet without adding authentication and TLS.

---

## Paper Sizes & Print Presets

### Sheet Sizes
| Group | Sizes |
| --- | --- |
| **ISO** | A5 (148 × 210 mm), A4 (210 × 297 mm), A3 (297 × 420 mm) |
| **US** | Letter (8.5 × 11 in), Legal (8.5 × 14 in) |
| **Photo** | 4R (4 × 6 in), 5R (5 × 7 in), 6R (6 × 8 in), 8R (8 × 10 in) |
| **Custom** | Any width × height in `mm` |

### Individual Photo Print Presets
| Preset | Dimensions |
| --- | --- |
| **1×1 in ID** | 25.4 × 25.4 mm |
| **2×2 in ID** | 50.8 × 50.8 mm |
| **Passport** | 35 × 45 mm |
| **Wallet** | 63.5 × 88.9 mm |
| **3R** | 89 × 127 mm |
| **4R** | 101.6 × 152.4 mm |
| **5R** | 127 × 177.8 mm |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Y` or `Ctrl/Cmd + Shift + Z` | Redo |
| `R` | Rotate selected photo 90° clockwise |
| `Delete` / `Backspace` | Remove selected photo from sheet (undoable) |
| `Esc` | Deselect photo / close active modal |

---

## Architecture

```text
server/
├── index.ts                # Local 127.0.0.1 Express server (prod build + API proxy)
└── immichProxy.ts          # /api/immich/* proxy (ping, albums, search, asset bytes, upload)

src/
├── core/                   # Pure TypeScript layout & state engine (zero DOM coupling)
│   ├── paper.ts            # Paper sizes, print presets, mm/in/px conversion
│   ├── types.ts            # Document, PhotoItem, SheetStyle, Placement types
│   ├── packer.ts           # Deterministic multi-page preset + justified-row packer
│   ├── history.ts          # 50-step undo/redo reducer over serializable state
│   └── warnings.ts         # Low-DPI (<150 DPI) and oversized-preset diagnostics
├── render/
│   ├── sheetRenderer.ts    # Shared Canvas 2D renderer (screen preview + 150/300 DPI)
│   └── exporter.ts         # PNG, JPEG, multi-page ZIP (fflate), and PDF (jspdf)
├── storage/draftStore.ts   # IndexedDB debounced draft + blob auto-save
├── immich/                 # Typed Immich client & localStorage settings
├── components/             # Field Instrument UI (light/dark parity, tabular mono readouts)
└── styles/tokens.css       # CSS custom property design tokens
```

---

## Development & Testing

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Vitest unit tests (paper math, packer, history, proxy validation)
npm run build       # Production Vite bundle into dist/
```

---

## Roadmap

- Immich mass import (`Select All`) with large-batch warning confirmation, bounded concurrency, progress indicator, and cancel button
- Live homelab Immich verification checklist & polish

---

## License

Licensed under the [MIT License](LICENSE).
