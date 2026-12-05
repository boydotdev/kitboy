import { COLOR_PRESETS, colorToHex, hexToColor } from "../lib/color";
import type { Group, PaintMode } from "../lib/types";

interface Props {
  mode: PaintMode;
  groups: Group[];
  onChange: (mode: PaintMode) => void;
  section: "color" | "group";
}

export default function PaintToolbar({ mode, groups, onChange, section }: Props) {
  const isColor = mode.kind === "color";
  const isGroup = mode.kind === "group";

  if (section === "color") {
    return (
      <div className="paint-row paint-row-color">
        <span className="paint-mini-label">Color</span>
        <button
          type="button"
          className={`color-swatch color-none ${isColor && mode.value === 0 ? "active" : ""}`}
          onClick={() => onChange({ kind: "color", value: 0 })}
          title="Clear color"
          aria-label="Clear color"
        >
          ∅
        </button>
        {COLOR_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            className={`color-swatch ${isColor && mode.value === preset.value ? "active" : ""}`}
            style={{ background: colorToHex(preset.value) }}
            onClick={() => onChange({ kind: "color", value: preset.value })}
            title={preset.name}
            aria-label={preset.name}
          />
        ))}
        <input
          type="color"
          className="color-custom"
          value={isColor && mode.value > 0 ? colorToHex(mode.value) : "#888888"}
          onChange={(e) => onChange({ kind: "color", value: hexToColor(e.target.value) })}
          title="Custom color (may not display on MPC if outside the palette)"
        />
      </div>
    );
  }

  return (
    <div className="paint-row paint-row-group">
      <span className="paint-mini-label">Group</span>
      <button
        type="button"
        className={`group-chip group-chip-none ${isGroup && mode.groupId === null ? "active" : ""}`}
        onClick={() => onChange({ kind: "group", groupId: null })}
        title="Remove from group"
      >
        ∅
      </button>
      <div className="paint-chips-scroll">
        {groups.length === 0 ? (
          <span className="paint-empty">— no groups yet</span>
        ) : (
          groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`group-chip ${isGroup && mode.groupId === g.id ? "active" : ""}`}
              style={{
                borderColor: colorToHex(g.color),
                color: colorToHex(g.color),
              }}
              onClick={() => onChange({ kind: "group", groupId: g.id })}
              title={`Paint: ${g.name}`}
            >
              {g.name}
            </button>
          ))
        )}
      </div>
    </div>
  );
}
