# Chamber of Creators — exact hosted source

This is the exact React + TypeScript source of the hosted Chamber of Creators V3 app, as-is — same UI, same files. Nothing was redesigned or rewritten.

## Structure
- `client/src/` — exact UI (App.tsx, cards, freetools, brandkit, auth, paywall, settings, instagram, poster, qr, studio, visuals, theme.css, …)
- `client/index.html` — entry
- `server/src/` — actions, schema, demo seed, tips
- `drizzle/` — database migrations 0001–0034
- `package.json`, `bun.lock`, `tsconfig.base.json`, `bunfig.toml`

## Import into Git
Unzip, then in the `chamber-of-creators/` folder: `git init && git add . && git commit -m "Chamber of Creators exact source"`, add your remote and push. Or upload the folder via GitHub "Import repository".

## Run / build notes (important)
- Verified: `bun x tsc --noEmit` passes for client and server; server actions bundle; client bundles.
- The app was built on the Muse Space runtime: it imports `@hatch/space-sdk` (client query client, safe-area, action fields) and the server actions run against that runtime's database. `client/build.mjs` is the Muse builder guard and will refuse a hand build outside Muse.
- To host it yourself (Cloudflare + Supabase plan), keep `client/src/` UI as-is and replace only the runtime layer: `client/src/api.ts` + `@hatch/space-sdk` imports, and `server/src/actions.ts` hosting, with your own API/Supabase backend using `server/src/schema.ts` + `drizzle/` migrations as the data model.
- Excluded on purpose: `app.db` (live user data), `node_modules`, build output, audit logs.
- Prototype note: sign-up OTP is simulated/demo in this source; wire real SMS/email and remove demo codes before production.
