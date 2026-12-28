# Guide for coding agents

Next.js app with three tools: it downloads media from YouTube, SoundCloud and Spotify links, edits images, and converts documents. It runs on Vercel's free plan, with an optional relay at home for YouTube.

## Commands

- `npm run dev` starts the app at <http://localhost:3000>.
- `npm run check` runs lint, types and tests. `npm run build` must pass too.

## Rules

- The server finds and relays media. All conversion happens in the browser, in the `worker` folder of each feature.
- Images and documents never leave the device. Do not add routes for them.
- API routes take ids, never media URLs. Accepting URLs would turn the app into an open proxy.
- `relay` runs on a personal computer. Keep it without dependencies, and do not relax its key, its list of addresses or the limits of its service.
- Do not bypass copy protection. Encrypted streams are refused.
- Prefer platform APIs over new dependencies.
- Interface text lives in `src/i18n/dictionaries`, in English and Spanish. Code, comments, documentation and commits are in English.
- Comments take one or two lines and explain why, not what.
- Add or update a test in `tests/` for every parsing, matching or selection change.
- Leave no SonarQube warnings.

## Structure

- `src/app` holds routes only. `src/features` has one folder for each tool: `audio`, `images` and `documents`.
- `src/server` runs on the server only. Shared code goes in `src/components` and `src/lib`.
- Files loaded by `node --test` use relative imports with the `.ts` extension.
- Large engines are prepared by `scripts/engines.mjs`, which compresses them into `public/engines`. Get their address with `engineUrl`.
- Colours come from `data-tool` and `data-source` on the root element, see `src/app/globals.css`.
- The interface has its own small set of classes in that file, such as `button`, `input` and `workspace`. Use the colour tokens, never fixed colours.
- Tailwind makes utilities from the tokens, so a class such as `text-field` would be a colour. Do not name components like that.

## When a platform stops working

- YouTube: compare `PLAYER_CLIENTS` in `src/server/youtube/index.ts` with yt-dlp's `_base.py`.
- YouTube works at home but answers `blocked` on Vercel: it refuses that server, not the code. Another region in `vercel.json` may help, but the preview and production can differ in the same one. With the relay, look for `The YouTube relay does not answer` in the logs.
- SoundCloud: check how `getClientId` finds the public key in `src/server/soundcloud/index.ts`.
- Spotify: check the embed page data read in `src/server/spotify/parse.ts`.

## Things that break easily

- `next dev` reads the address of the engines when it starts. Restart it after changing `scripts/engines.mjs`.
- LibreOffice opens no document if its own interface files are missing. `UNUSED` in `scripts/engines.mjs` lists what can go.
- The size of each engine is written in the code that downloads it. Update it when the engine changes.
- `@jsquash/avif/encode.js` starts threads that freeze the build. Import the encoder without threads, see `src/features/images/lib/encode.ts`.
- LibreOffice freezes when a document needs more threads than it started with. `scripts/engines.mjs` changes both numbers.
- LibreOffice asks for 1 GB of memory when it starts, which phones refuse. `scripts/engines.mjs` lowers it in the loader and in the binary, and both must agree.
- pdf.js expects a page. Inside a worker it needs the factories in `src/features/documents/lib/pdf-read.ts`.
- WebAssembly threads need the COOP and COEP headers in `next.config.ts`. Media from other sites needs `crossOrigin`.

## Working style

These rules favour caution over speed. Use judgment for trivial tasks.

### Think before coding

- State your assumptions. If something is unclear, stop and ask.
- If a request has several readings, present them instead of picking one silently.
- Suggest a simpler approach when there is one, and push back when needed.

### Keep it simple

- Write the minimum code that solves the problem.
- Add no features, options or abstractions that were not requested.
- Do not handle errors that cannot happen.

### Make surgical changes

- Change only what the request needs, and match the existing style.
- Do not refactor or reformat code that works.
- Remove the imports, variables and functions that your change leaves unused.
- Mention unrelated dead code instead of deleting it.

### Verify the result

- Turn the task into a check that can pass or fail. For a bug, write a failing test first.
- For tasks with several steps, state a short plan with a check for each step.
- Repeat until every check passes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
