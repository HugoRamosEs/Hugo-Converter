<div align="center">

<img src="src/app/icon.svg" alt="" width="88">

# Hugo Converter

Download audio and video, edit and convert images, and work with Word and PDF files. All in the browser.

[![CI](https://github.com/HugoRamosEs/Hugo-Converter/actions/workflows/ci.yml/badge.svg)](https://github.com/HugoRamosEs/Hugo-Converter/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

</div>

## Features

### Audio

Paste a link and download the song, the video or the whole playlist.

| Platform | Content | Formats |
| --- | --- | --- |
| YouTube | Videos, Shorts and playlists | MP4 (360p to 4K), MP3, M4A |
| SoundCloud | Tracks and sets | MP3, M4A |
| Spotify | Songs, albums and playlists | MP3, M4A |

- Choose the tracks of a playlist and get them in one ZIP.
- Files include the title, artist and cover.
- **MP3** goes from 128 to 320 kbps, with 320 as the default.
- **M4A** is faster and keeps the original audio when it is AAC.

### Images

- Convert one or several pictures to PNG, JPG, WebP, AVIF, ICO or BMP. HEIC, GIF and SVG files can be opened too.
- Resize by percentage or pixels, with or without the original proportion.
- Crop, straighten, turn, mirror and flip.
- Remove the background.
- Compress in three levels. The highest one loses nothing in PNG, WebP and AVIF, and packs a JPG again without changing a pixel.

### Documents

- Convert Word files (DOCX and DOC) to PDF.
- Convert PDF files to Word, with the same pages, text, images, tables and columns.
- Join Word and PDF files in one PDF or Word file, in the order and with the name you choose. A preview with zoom shows the result first.
- Protect PDF and DOCX files with a password, using AES-256, or remove the one they have.

Images and documents never leave your device. The interface is in English and Spanish, with light and dark themes.

## Run it locally

You need [Git](https://git-scm.com) and [Node.js 26](https://nodejs.org). There are no keys or environment variables to set. The first start downloads about 130 MB of models.

```bash
git clone https://github.com/HugoRamosEs/Hugo-Converter.git
cd Hugo-Converter
npm ci
npm run dev
```

Open <http://localhost:3000>.

| Command | Use |
| --- | --- |
| `npm run dev` | Start the app and reload it on every change |
| `npm run check` | Run lint, type checks and tests |
| `npm run build` | Create the production build |
| `npm start` | Serve the production build |

## Deploy to Vercel

1. In Vercel, select **Add New > Project** and import the repository. Keep the default settings.
2. In **Settings > Environments > Production**, check that the branch is `main`.

Vercel then publishes `main` to production and `develop` to a preview address.

The free plan is enough for personal use. YouTube downloads use its function traffic, about 10 GB a month. Each device also downloads the document and background engines once, up to 150 MB.

## How it works

```mermaid
flowchart LR
  N[Browser] -->|link| R[Vercel functions]
  R -->|details| P[YouTube, SoundCloud, Spotify]
  P -->|YouTube, in 2 or 8 MB chunks| R
  R --> W[Browser worker]
  P -->|SoundCloud, direct| W
  W -->|MP3, M4A, MP4 or ZIP| D[Your disk]
```

The server finds and relays media, and stores no files. The browser converts the audio and joins it with the video, which is never re-encoded.

Images and documents are processed only in the browser. These engines are downloaded the first time they are needed, as soon as a file asks for them, and then stay on the device:

| Engine | Use | Download |
| --- | --- | --- |
| LibreOffice | Word files | 54 MB |
| ormbg | Background removal | 30 to 90 MB |

`scripts/engines.mjs` prepares them in `public/engines` before each start or build.

| Folder | Content |
| --- | --- |
| `src/app` | Pages, styles and API routes |
| `src/features/audio`, `images`, `documents` | One folder for each tool, with its components, logic and workers |
| `src/server` | Access to YouTube, SoundCloud and Spotify |
| `src/i18n` | English and Spanish text |
| `src/components`, `src/lib` | Shared code |
| `scripts` | Preparation of the engines |
| `tests` | Tests, run by Node.js |

Built with Next.js, React, TypeScript, Tailwind CSS, [Mediabunny](https://mediabunny.dev), [jSquash](https://github.com/jamsinclair/jSquash), [ONNX Runtime](https://onnxruntime.ai), [PDF.js](https://mozilla.github.io/pdf.js/), [qpdf](https://qpdf.org) and [LibreOffice](https://www.libreoffice.org).

## Limitations

- **YouTube** sometimes blocks requests from servers. The app waits and retries for about two minutes, but running it locally is more reliable.
- **Spotify** audio is protected, so the app downloads the same song from YouTube or SoundCloud. It may find another version.
- **Spotify** playlists show only their first 100 songs.
- Live, private, age-restricted and protected content can't be downloaded.
- **PDF to Word** rebuilds each page. Forms and formulas keep their design with the text in fixed frames, which are harder to edit. Scanned pages become images.
- **Word files** need about 1 GB of free memory, so they may not open on old phones.
- **Old DOC files** can't be opened or saved with a password. Use DOCX or PDF instead.
- **Animated images** keep only their first frame.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Responsible use

Download only content that you own or have permission to use, and follow the terms of each platform.

## License

[MIT](./LICENSE) © 2026 Hugo Ramos Montesinos. See also the [third-party notices](./THIRD_PARTY_NOTICES.md).
