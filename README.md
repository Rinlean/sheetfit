# SheetFit

Local-first photo collage and print-sheet editor for exact-size multi-page printing, with optional two-way [Immich](https://immich.app/) integration (a self-hosted, open-source photo and video backup server, similar to Google Photos).

SheetFit turns local photos or Immich albums into multi-page print sheets. Lock ID or passport photos to exact millimeter sizes, let the rest auto-arrange into rows without cropping, preview cut marks and captions, and export at 150 or 300 DPI as PNG, JPEG, ZIP, or exact-size PDF.

I built this as a homelab project so I could back up my photos to Immich, browse them directly, and lay out print collages without exporting files back and forth, since I couldn't find a collage or print-sheet tool with Immich integration.

## Screenshots

| Light mode | Dark mode |
| :---: | :---: |
| ![SheetFit light mode workspace](docs/screenshots/light-workspace.png) | ![SheetFit dark mode workspace](docs/screenshots/dark-workspace.png) |

## Quick start

Requirements: Node.js 20+ and npm.

```bash
git clone https://github.com/Rinlean/sheetfit.git
cd sheetfit
npm install
npm run dev
```

Open `http://127.0.0.1:5173/`.

### Production build (local server)

```bash
npm run build
npm run serve
```

Serves both the built frontend and the `/api/immich/*` proxy on `http://127.0.0.1:4173/`.

## Documentation

| Guide | Covers |
| --- | --- |
| [Features, presets & shortcuts](docs/features.md) | Editing tools, paper sizes, physical print presets, exports, and keyboard shortcuts |
| [Immich setup](docs/immich.md) | Connecting a self-hosted Immich server, `.env` fallback, and security notes |
| [Architecture & development](docs/architecture.md) | Project layout, test commands, and roadmap |

## License

Licensed under the [MIT License](LICENSE).
