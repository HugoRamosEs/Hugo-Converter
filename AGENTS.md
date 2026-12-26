# Guide for coding agents

Next.js app that downloads media from YouTube, SoundCloud and Spotify links. It runs only on Vercel's free plan.

## Commands

- `npm run dev` starts the app at <http://localhost:3000>.
- `npm run check` runs lint, types and tests. `npm run build` must pass too.

## Rules

- The server finds and relays media. All conversion happens in the browser, in `src/features/converter/worker`.
- API routes take ids, never media URLs. Accepting URLs would turn the app into an open proxy.
- Do not bypass copy protection. Encrypted streams are refused.
- Prefer platform APIs over new dependencies.
- Interface text lives in `src/i18n/dictionaries`, in English and Spanish. Code, comments, documentation and commits are in English.
- Comments take one or two lines and explain why, not what.
- Add or update a test in `tests/` for every parsing, matching or selection change.
- Leave no SonarQube warnings.

## Structure

- `src/app` holds routes only. `src/features/converter` holds the whole feature.
- `src/server` runs on the server only. Shared code goes in `src/components` and `src/lib`.
- Files loaded by `node --test` use relative imports with the `.ts` extension.
- Platform colours come from `data-source` on the root element, see `src/app/globals.css`.
- daisyUI already uses class names such as `dock`, `swap` and `skeleton`. Do not reuse them.

## When a platform stops working

- YouTube: compare `PLAYER_CLIENTS` in `src/server/youtube/index.ts` with yt-dlp's `_base.py`.
- SoundCloud: check how `getClientId` finds the public key in `src/server/soundcloud/index.ts`.
- Spotify: check the embed page data read in `src/server/spotify/parse.ts`.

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
