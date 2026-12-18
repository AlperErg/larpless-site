# larpless-site

The website at [larpless.app](https://larpless.app) for [LarpLess](https://github.com/AlperErg/larpless): the landing page, the user guide, the privacy policy and terms, and the update feed the Mac app checks. Vite + TypeScript, hosted on Cloudflare Workers (static assets). It lived in the app repository's `site/` folder until November 2026; its history came along.

```bash
npm install
npm run dev       # http://localhost:5173
npm run build     # type-checks, then writes dist/
```

## Where things come from

- **Guide, privacy policy and terms.** `/guide/`, `/privacy/` and `/terms/` render `GUIDE.md`, `PRIVACY.md` and `TERMS.md` from the [app repository](https://github.com/AlperErg/larpless) at build time, so this repository never holds a copy that could drift. The build fetches them from the app's `main` branch (`LARPLESS_DOCS_REF` picks another branch, tag or commit) and fails if it can't. To edit them with live reload, point `LARPLESS_DOCS` at a local checkout:

  ```bash
  LARPLESS_DOCS=../larpless npm run dev
  ```

  When one of them changes on the app's `main`, its `site-docs` workflow calls a Cloudflare deploy hook, so the site picks up the new text.
- **Update feed.** `public/appcast.xml` is the Sparkle feed installed Mac apps check (`https://larpless.app/appcast.xml`). Only the app repository's `scripts/release-mac.sh` writes it, through `scripts/appcast.mjs`, which expects this repository checked out next to `larpless`. Don't edit it by hand. Upload the DMG to the app's GitHub release first, then push the feed here: installed apps start downloading as soon as it's live.

## Deploying

Cloudflare Workers Builds builds every push to `main` (`npm run build`, then `npx wrangler deploy`) and a preview for each pull request (`npx wrangler preview`). `wrangler.jsonc` serves `dist/` as static assets, which cost nothing per request, and runs `worker/index.js` only for `/_v/*` and `*.mp4`. `public/_headers` sets the Content-Security-Policy. The build variable `SITE_URL` (`https://larpless.app`) sets the absolute origin for canonical, Open Graph and sitemap URLs; the build fails on Workers Builds without it.

Visits are counted with Umami, proxied through this domain (`/_v/…` in `worker/index.js`). The app's `PRIVACY.md` describes that, so change it there whenever the site starts sending or collecting something new. The Worker also answers Range requests for the demo videos, which static assets on their own don't, and Safari needs them to play a `<video>`.

To run the built site the way Cloudflare serves it, Worker included:

```bash
npm run build && npx wrangler dev
```

Keep Email Address Obfuscation, Rocket Loader and Cloudflare Web Analytics off for the zone: they inject scripts the Content-Security-Policy blocks, and obfuscation would break the feedback email link. Workers Logs stay off too (`observability` in `wrangler.jsonc`), since `PRIVACY.md` says I don't see the site's request logs.
