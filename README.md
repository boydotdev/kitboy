<h1 align="center">Kitboy</h1>
<p align="center"><strong>Build the kit, sketch the groove and take it to your sampler.</strong></p>

<p align="center">
  <a href="https://kit.boy.dev"><img src="https://img.shields.io/badge/Live-kit.boy.dev-be7149?style=flat-square" alt="Open Kitboy"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-24292f?style=flat-square" alt="MIT license"></a>
  <img src="https://img.shields.io/badge/Stack-React%20%2B%20Web%20Audio-24292f?style=flat-square" alt="React + Web Audio">
</p>

<a href="docs/screenshots/midnight-relay.png"><img src="docs/screenshots/midnight-relay.png" alt="Kitboy Midnight Relay factory drum kit with sixteen color-coded pads and a running step sequencer" width="100%"></a>

## Showcase

<p align="center">
  <a href="docs/screenshots/ableton-drum-rack.png"><img src="docs/screenshots/ableton-drum-rack.png" alt="Kitboy Ableton export dialog showing Drum Rack and sample bundle settings" width="85%"></a>
  <br><sub>Packaging a populated pad bank as an Ableton Live Drum Rack.</sub>
</p>

## Build and play a kit

- **Eight 16-pad banks.** Drag in one-shots or load a factory kit. Organize sounds into color-coded groups, lock favorite pads and shuffle alternatives from each group's sample pool.
- **A groove for every bank.** Select a pad, fill its lane in the 16-step sequencer and play it alongside the other pads. Audition by touch, computer keyboard or a Web MIDI controller.
- **Bring your own kit.** Open Akai MPC `.xpm`/ZIP kits or Chop Boy chop packs. Keep your workspaces in IndexedDB and save portable workspace backups.

## Audio, MIDI and export

Web Audio handles sample playback and sequencing. Web MIDI maps notes **36–51** to the 16 pads in the active bank, with velocity applied to the pad's level. Monitor locally or route into [MixBoy](https://mix.boy.dev).

| Export | What you get |
| --- | --- |
| Akai MPC | `.xpm` program and WAV samples in a ZIP |
| Roland SP-404MKII | Sample import bundle for the SP-404MKII |
| Dirtywave M8 | Sliced WAV per sample group |
| Ableton Live | Drum Rack `.adg` and its samples |
| Workspace | A full Kitboy backup with the sample pools |

## Local development

```sh
npm ci
npm run dev
npm run build
npm run preview
npm test
```

The build runs TypeScript checks and writes the Vite bundle to `dist/`.

## License

[MIT](LICENSE). Part of the [boy.dev](https://boy.dev) music and audio suite.
