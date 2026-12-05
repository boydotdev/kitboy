# Kitboy

Browser drum-kit workstation for loading one-shot samples, sequencing grooves, and exporting hardware- and DAW-ready kits.

Live at **[https://kit.boy.dev](https://kit.boy.dev)**. Part of the [boy.dev](https://boy.dev) suite.

## Features

- **Pad Grid & Banks** — Load one-shot audio samples across eight 16-pad banks, organize them into sample groups, and audition directly in the browser.
- **Factory Kits** — Bundled starter 16-pad banks ready to play or remix immediately.
- **Import Kits** — Open native Akai MPC `.xpm`/ZIP kits and Chop Boy chop-pack ZIPs (`chopboy-session.json`).
- **16-Step Sequencer** — Compact lookahead Web Audio step sequencer across all eight banks, auto-saved with each workspace.
- **Hardware & DAW Export** — Export ready-to-load bundles for:
  - Akai MPC (`.xpm` + WAV)
  - Roland SP-404MKII
  - Dirtywave M8
  - Ableton Live
- **Client-Side Persistence & MixBoy Routing** — Workspaces persist locally in IndexedDB with zero backend required, and audio can optionally route directly to [MixBoy](https://mix.boy.dev).

## Stack

- React 18 + TypeScript + Vite
- Web Audio API + IndexedDB + JSZip
- Vitest + happy-dom
- `nginx:alpine` static production container (`Dockerfile`, `nginx.conf`)

## Local Development

```bash
npm install
npm run dev        # Start Vite dev server
npm run build      # Type-check + build production bundle to dist/
npm run preview    # Preview the production build
npm test           # Run Vitest unit tests
```

## License

[MIT](LICENSE)
