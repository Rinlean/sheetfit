# Architecture & Development

[Back to README](../README.md) · [Features, Presets & Shortcuts](features.md) · [Immich Setup](immich.md)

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

## Development & Testing

```bash
npm run typecheck   # Strict TypeScript check (tsc --noEmit)
npm test            # Vitest unit tests (paper math, packer, history, proxy validation)
npm run build       # Production Vite bundle into dist/
```

## Roadmap

- Immich mass import (`Select All`) with large-batch warning confirmation, bounded concurrency, progress indicator, and cancel button
- Live homelab Immich verification checklist & polish
