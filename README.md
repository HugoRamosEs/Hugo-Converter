<div align="center">

<img src="src/app/icon.svg" alt="" width="88">

# Hugo Converter

Paste a YouTube, SoundCloud or Spotify link and download the song, the video or the whole playlist.

[![CI](https://github.com/HugoRamosEs/Hugo-Converter/actions/workflows/ci.yml/badge.svg)](https://github.com/HugoRamosEs/Hugo-Converter/actions/workflows/ci.yml)
[![MIT license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

</div>

## Features

| Platform | Content | Formats |
| --- | --- | --- |
| YouTube | Videos, Shorts and playlists | MP4 (360p to 4K), MP3, M4A |
| SoundCloud | Tracks and sets | MP3, M4A |
| Spotify | Songs, albums and playlists | MP3, M4A |

- Choose the tracks of a playlist and get them in one ZIP.
- Files include the title, artist and cover.
- **MP3** goes from 128 to 320 kbps, with 320 as the default.
- **M4A** is faster and keeps the original audio when it is AAC.
- The interface is in English and Spanish, with light and dark themes.

## Run it locally

You need [Git](https://git-scm.com) and [Node.js 26](https://nodejs.org). There are no keys or environment variables to set.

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

The free plan is enough for personal use. Only YouTube downloads use its function traffic, about 10 GB a month.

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

| Folder | Content |
| --- | --- |
| `src/app` | Pages, styles and API routes |
| `src/features/converter` | Components, hooks, download queue and conversion worker |
| `src/server` | Access to YouTube, SoundCloud and Spotify |
| `src/i18n` | English and Spanish text |
| `src/components`, `src/lib` | Shared code |
| `tests` | Tests, run by Node.js |

Built with Next.js, React, TypeScript, Tailwind CSS, daisyUI and [Mediabunny](https://mediabunny.dev).

## Limitations

- **YouTube** sometimes blocks requests from servers. The app waits and retries for about two minutes, but running it locally is more reliable.
- **Spotify** audio is protected, so the app downloads the same song from YouTube or SoundCloud. It may find another version.
- **Spotify** playlists show only their first 100 songs.
- Live, private, age-restricted and protected content can't be downloaded.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## Responsible use

Download only content that you own or have permission to use, and follow the terms of each platform.

## License

[MIT](./LICENSE) © 2026 Hugo Ramos Montesinos. See also the [third-party notices](./THIRD_PARTY_NOTICES.md).
