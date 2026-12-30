# Features, Presets & Shortcuts

[Back to README](../README.md) · [Immich Setup](immich.md) · [Architecture & Development](architecture.md)

## Features

- **Local-first and private:** Runs on `127.0.0.1` with no backend database or cloud uploads. Draft layouts and uploaded photo blobs auto-save locally in browser `IndexedDB`.
- **Drag-and-drop upload:** Drop `PNG`, `JPEG`, or `WebP` files onto the left rail or directly onto the sheet canvas, or pick them with the file dialog.
- **Multi-page auto-arrange:** Packs photos into justified rows and overflows onto `Page 2, 3, …` instead of shrinking images below a readable row height.
- **Per-page orientation:** Switch each page between Portrait and Landscape independently.
- **Exact physical print presets:** Lock individual photos to exact `mm` or `in` sizes (`1×1 in`, `2×2 in`, `Passport`, `Wallet`, `3R`, `4R`, `5R`). Preset orientation matches each photo's rotated aspect ratio without rotating the image pixels. Oversized presets are never silently shrunk; SheetFit shows a warning with one-click options to switch to Auto-fit or rotate the page.
- **Per-photo editing:**
  - Full photo (`Contain`) by default with no cropping
  - Crop/Fill mode with drag-to-pan framing and zoom
  - Auto-fit size weight slider (`0.5×–3.0×`)
  - 90° clockwise rotation
  - Drag-to-reorder in the tray
  - Undoable delete
- **Print helpers and styling:**
  - Margins, photo gap, and sheet background color (white, parchment, black, or custom hex)
  - Rounded corners and border width/color
  - Cut marks (`Off`, `Corner ticks`, or `Dashed grid`) for trimming
  - Captions (`Off`, `Filename`, `Date`, or `Both`)
  - Shared Canvas 2D renderer so the on-screen preview matches the exported printout
- **Undo and redo:** 50-step serializable history stack (`Ctrl+Z`, `Ctrl+Y`, `Ctrl+Shift+Z`).
- **Print export:**
  - Lossless PNG and JPEG (with adjustable quality slider)
  - ZIP archive for multi-page PNG or JPEG exports
  - Multi-page PDF with exact `mm` page sizes matching each page's orientation at 150 or 300 DPI
- **Optional two-way Immich integration:** Browse, import, and save collages back to a self-hosted Immich library. See [Immich Setup](immich.md).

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

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl/Cmd + Z` | Undo |
| `Ctrl/Cmd + Y` or `Ctrl/Cmd + Shift + Z` | Redo |
| `R` | Rotate selected photo 90° clockwise |
| `Delete` / `Backspace` | Remove selected photo from sheet (undoable) |
| `Esc` | Deselect photo / close active modal |
