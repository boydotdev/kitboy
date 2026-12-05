// Web MIDI integration. Subscribes to every connected input, auto-rewires on
// hot-plug, and dispatches Note-On messages to the caller. Note-Off and other
// message types are ignored — pads are one-shots.

export interface MidiHit {
  channel: number; // 0..15
  note: number;    // 0..127
  velocity: number; // 1..127 (Note-On with velocity 0 is treated as Note-Off and dropped)
}

const NOTES_PER_BANK = 16;
// MPC convention: note 36 (C2) = pad 1 (A01). Subtracting before the modulo
// keeps the standard mapping intact and lets off-range notes still hit
// something predictable via wrap-around.
const NOTE_ANCHOR = 36;

export type MidiLog = (msg: string) => void;

export function attachMidi(onHit: (hit: MidiHit) => void, log?: MidiLog): () => void {
  let canceled = false;
  let access: MIDIAccess | null = null;

  const handleMessage = (e: Event) => {
    const data = (e as MIDIMessageEvent).data;
    if (!data || data.length < 3) return;
    const cmd = data[0] & 0xf0;
    if (cmd !== 0x90) return; // Note On only
    const velocity = data[2];
    if (velocity === 0) return; // Note On with v=0 is Note Off
    onHit({ channel: data[0] & 0x0f, note: data[1], velocity });
  };

  const wireInputs = (midi: MIDIAccess) => {
    midi.inputs.forEach((input) => {
      input.onmidimessage = handleMessage;
    });
  };

  if (!("requestMIDIAccess" in navigator)) {
    log?.("Web MIDI isn't supported by this browser.");
    return () => {};
  }

  navigator
    .requestMIDIAccess({ sysex: false })
    .then((midi) => {
      if (canceled) return;
      access = midi;
      wireInputs(midi);
      midi.onstatechange = (e) => {
        const port = e.port;
        if (!port || port.type !== "input") return;
        if (port.state === "connected") {
          (port as MIDIInput).onmidimessage = handleMessage;
          log?.(`MIDI · ${port.name ?? "device"} connected`);
        } else {
          log?.(`MIDI · ${port.name ?? "device"} disconnected`);
        }
      };
      const names: string[] = [];
      midi.inputs.forEach((i) => i.name && names.push(i.name));
      if (names.length > 0) log?.(`MIDI ready · ${names.join(", ")}`);
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      log?.(`MIDI access denied: ${msg}`);
    });

  return () => {
    canceled = true;
    if (access) {
      access.inputs.forEach((i) => {
        i.onmidimessage = null;
      });
      access.onstatechange = null;
    }
  };
}

// Pad-within-bank = (note - 36) mod 16. Anchoring on note 36 keeps the MPC
// standard mapping (note 36 → pad 1, 51 → pad 16); modulo handles octave-
// shifted or out-of-range notes by wrapping. Channel is ignored — the active
// bank is whatever the user has selected in the UI.
export function midiHitToPadIndex(hit: MidiHit, currentBank: number): number {
  const offset = hit.note - NOTE_ANCHOR;
  const local = ((offset % NOTES_PER_BANK) + NOTES_PER_BANK) % NOTES_PER_BANK;
  return currentBank * NOTES_PER_BANK + local;
}
