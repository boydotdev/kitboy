// MPC stores pad colors as 24-bit packed RGB integers (0xRRGGBB).
// A value of 0 means "no color set" — the MPC will render the pad in its
// default (off) state. We follow that convention.

export const NO_COLOR = 0;

export function colorToHex(color: number): string {
  if (color === NO_COLOR) return "#000000";
  return "#" + (color & 0xffffff).toString(16).padStart(6, "0").toUpperCase();
}

export function hexToColor(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return NO_COLOR;
  return parseInt(m[1], 16);
}

export interface ColorPreset {
  name: string;
  value: number;
}

// 16-color palette laid out as a 4×4 grid. First row is unambiguous
// primaries — when you grab "Red", "Blue", "Green" you get the color you'd
// describe by name, not a designer-y tone. Second row is the broader hue
// wheel, third is secondaries, fourth is neutrals.
//
// MPC accepts arbitrary 0xRRGGBB and we emit both the legacy <ProgramPads>
// JSON and the firmware-3.x <PadColor> per-instrument block, so we're not
// constrained to a fixed device palette.
export const COLOR_PRESETS: ColorPreset[] = [
  // Row 1 — primaries
  { name: "Red", value: 0xdc2626 },
  { name: "Orange", value: 0xea580c },
  { name: "Yellow", value: 0xeab308 },
  { name: "Green", value: 0x16a34a },
  { name: "Blue", value: 0x2563eb },
  { name: "Purple", value: 0x9333ea },
  // Row 2 — warm secondaries + lime
  { name: "Coral", value: 0xfb7185 },
  { name: "Amber", value: 0xf59e0b },
  { name: "Lime", value: 0x84cc16 },
  { name: "Mint", value: 0x34d399 },
  // Row 3 — cool secondaries + pink
  { name: "Teal", value: 0x14b8a6 },
  { name: "Sky", value: 0x38bdf8 },
  { name: "Indigo", value: 0x6366f1 },
  { name: "Pink", value: 0xec4899 },
  // Row 4 — neutrals
  { name: "Brown", value: 0x92400e },
  { name: "Slate", value: 0x64748b },
];
