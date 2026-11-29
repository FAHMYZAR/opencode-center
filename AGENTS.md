<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## UI Quality & Anti-Slop

- Load the `antislop-design` skill (located at `/root/.agents/skills/antislop-design/SKILL.md`) before writing, reviewing, or fixing any web UI code (HTML, CSS, Tailwind, React/Next.js) or when auditing accessibility and visual quality.
- Follow its deterministic "ban filter" for AI-slop defaults (purple gradients, Inter everywhere, 3-card grids, glassmorphism, emoji icons, invented proof) and its positive pattern library.
- Ensure production-ready, accessible, and non-"slop" UI that feels like a professional human designer built it.
