# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Response Style

Always give concise, direct, production-ready answers without unnecessary explanation.

## Commands

```bash
npm run dev      # Start development server on localhost:3000
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

There are no tests in this project.

## Architecture Overview

This is a **Next.js 14 (App Router)** personal portfolio for Yash Sachan, deployed on **Netlify**.

### Page Structure

`app/page.tsx` composes one long scroll scene from `components/stage/` (styles in `app/stage.css`):

- `HeroType` — wordmark that is a live prompt (type a command, press Enter)
- `Ride` — pinned section where vertical scroll turns a curved 3D wall past the reader (work experience, projects). Letters and panel slices are placed on a cylinder one by one; opacity/overflow/mask only on those leaves, or the 3D flattens
- `Film` — plays a looping product film (`public/work/*.mp4`, 10 s, 60 fps) on the three job panels: one hidden video painted onto every strip. The poster is the film's first frame
- `Rise` — anything marked `data-rise` springs in the first time it is scrolled to (never mark something another part measures, such as `.duty__open`)
- `Sections` — Duties (a full-screen panel per product, "I am building Nubra", opening `/work/[slug]`; the companies themselves are in the Ride), AI, Tracks, Stack (paper wedge), About, Index (credentials + method)
- `Contact` — zoom-out board and footer
- `Keyboard3D` — one fixed WebGL canvas: a full-size keyboard ridden like a skateboard. `timeline.ts` turns `[data-scene]` elements into scroll keyframes (`SIZE` scales everything); `keys.ts` is the layout, key-press bus and rider cues (`signal`)
- `Robot` — the robot itself: moulded shell, glass visor with pixel eyes (`eyeLit` in `components/three/pixelAgent.ts`), limbs solved per frame from a pose
- `Rider` — decides the robot's pose; jumps when the board flips, stands on the end when it hangs upright, hops off to stand by the button on the job panels and points at it while the page scrolls (`standOf` in `timeline.ts`)
- `Sea` — still canvas picture behind About (painted once): blue horizon and ridgelines
- `Thrusters` — nitro jets on the board's left edge
- `Chrome` — masthead and bottom captions
- `Sound` / `sfx.ts` — sound effects synthesised in code (no files): scroll ticks and key clicks, nothing else. Kept light on purpose: clicks have no low end, nothing the visitor didn't cause; switch in the masthead, silent until the first click or key press
- `app/icon.svg` — the YS mark (a Y inside an S), used as the tab icon only; the masthead is text

Motion: `lib/frame-loop.ts` is the page's one clock (`SmoothScroll` moves the scroll, then `pump` runs `onScrollFrame` and `onFrame` handlers, including the 3D canvas); don't add separate `requestAnimationFrame` loops for anything tied to the scroll. `lib/spring.ts` is the spring for JS, `--spring` and `--spring-soft` (`app/globals.css`) the same for CSS. Animate only `transform`, `translate`, `scale` and `opacity`. `PageLoader` waits (up to a limit) for `holdLoader()` releases, so it opens on a keyboard that has already been drawn.

Older homepage sections (`components/Hero.tsx`, `Experience.tsx`, `Footer.tsx`, `components/three/*` except `pixelAgent`, `voxel`, …) are no longer imported.

Sub-pages:

- `/work/[slug]` — what was built at each job (copy in `data/work.ts`, diagrams in `components/case/Figures.tsx`)
- `/blogs` — public blog feed with admin-gated write/delete
- `/worklog` — private work journal (password-protected)
- `/gym` — gym tracking (password-protected)
- `/typing` — public Monkeytype-style typing speed test (`components/TypingTest.tsx`), SEO-indexed with FAQ/WebApplication JSON-LD

### Auth System

`lib/admin-auth.ts` is the single auth implementation used by both the blog admin and worklog systems. It uses a cookie (`admin-session`) with an HMAC-SHA256 token derived from `WORKLOG_PASSWORD` and `WORKLOG_SESSION_SECRET` env vars. The `lib/worklog-auth.ts` file just re-exports from `admin-auth`.

`app/api/admin/auth` handles login (`POST`), session check (`GET`), and logout (`DELETE`).

### Data Storage

All persistent data (blog posts, worklog entries, gym logs) uses a dual-mode store pattern in `lib/`:

- **Development**: writes to `.data/*.json` files locally
- **Production (Netlify)**: uses `@netlify/blobs` key-value store

Detection logic lives in each `*-store.ts` file — it checks for Netlify env vars (`NETLIFY`, `NETLIFY_SITE_ID`, etc.) to decide which backend to use.

### Content Data

Homepage copy (jobs, stack, AI tracks, certificates, facts, links) lives in `data/portfolio.ts`; projects live in `data/index.tsx`. Project posters are `public/projects/*.webp` (1440×900: logo and headline on the left, phone screen on the right, each in its own app's colours).

### UI Components

`components/ui/` contains Aceternity UI / custom animated primitives (3D cards, moving borders, spotlight, sparkles, globe, etc.). These are self-contained and use `framer-motion` for animations.

`.solid` (`app/globals.css`) is every solid button: a flat white, sharp-cornered `<span>` around the label, inside the `<a>`/`<button>`; blue on hover. The hover tag on the `Ride` panels matches it.

`utils/cn.ts` is the standard `clsx` + `tailwind-merge` utility used across all components.

### Environment Variables

| Variable                                     | Purpose                                                   |
| -------------------------------------------- | --------------------------------------------------------- |
| `WORKLOG_PASSWORD`                           | Admin/worklog login password. Required: login is disabled without it. Never commit a value |
| `WORKLOG_SESSION_SECRET`                     | Optional key for signing the session token                |
| `NETLIFY_BLOBS_SITE_ID` / `NETLIFY_SITE_ID`  | Blob store site ID                                        |
| `NETLIFY_BLOBS_TOKEN` / `NETLIFY_AUTH_TOKEN` | Blob store auth token                                     |
| `EMAIL_USER`                                 | Sender address for the contact form (`/api/send-mail`)    |

The send-mail API route (`app/api/send-mail/route.js`) is partially implemented — SMTP credentials are not set up.
