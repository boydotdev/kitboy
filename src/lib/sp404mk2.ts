// Best-effort export for the Roland SP-404MK2.
//
// The MK2's CHOP feature splits an imported sample at marker positions and
// assigns the slices to pads in ascending pad order (slice 1 → pad 1,
// slice 16 → pad 16). The MK2's physical pad 1 sits at the top-left, so
// chops naturally fill the grid top-to-bottom, left-to-right.
//
// To map an MPC-style kit (pad 1 at the user's bottom-left) onto the SP,
// we stitch the bank in numerical pad order so the kit's pad 1 lands on
// SP pad 1, pad 2 on SP pad 2, and so on — preserving the MIDI-note
// relationship. Every slice is padded with silence to the same length so
// CHOP with 16 even markers produces clean boundaries.
//
// Output: stereo 16-bit / 48 kHz WAV. That's the MK2's required import
// format per the v4 reference manual.
//
// Untested on real hardware — no SP on hand. Treat output as best-shot.

import { PADS_PER_BANK, type BankIndex, type PadState } from "./types";

export const SP_SAMPLE_RATE = 48000;

export interface SPSlot {
  padNumber: number; // 1..16
  // null = empty pad. Reserved as a full-length silent block so the chop
  // markers still land on the right pads.
  buffer: AudioBuffer | null;
  name: string | null;
}

export interface SPExportResult {
  bytes: Uint8Array;
  sliceCount: number;
  sliceFrames: number;
  totalFrames: number;
  slotNames: (string | null)[];
}

// Pull the bank's 16 pads in numerical order. Slot N corresponds to the
// MPC's pad N — which is what we want the SP's chop assignment to mirror.
export function getSPBankSlots(
  pads: (PadState | null)[],
  bank: BankIndex,
): SPSlot[] {
  const slots: SPSlot[] = [];
  const start = bank * PADS_PER_BANK;
  for (let i = 0; i < PADS_PER_BANK; i++) {
    const pad = pads[start + i];
    slots.push({
      padNumber: i + 1,
      buffer: pad?.sample?.buffer ?? null,
      name: pad?.sample?.name ?? null,
    });
  }
  return slots;
}

// Resample each loaded buffer to 48 kHz. Empty slots and already-48k
// buffers pass through unchanged.
export async function resampleSlotsToSP(slots: SPSlot[]): Promise<SPSlot[]> {
  const out: SPSlot[] = [];
  for (const slot of slots) {
    if (!slot.buffer || slot.buffer.sampleRate === SP_SAMPLE_RATE) {
      out.push(slot);
      continue;
    }
    const targetFrames = Math.max(
      1,
      Math.round(slot.buffer.duration * SP_SAMPLE_RATE),
    );
    const oac = new OfflineAudioContext(
      slot.buffer.numberOfChannels,
      targetFrames,
      SP_SAMPLE_RATE,
    );
    const src = oac.createBufferSource();
    src.buffer = slot.buffer;
    src.connect(oac.destination);
    src.start();
    const rendered = await oac.startRendering();
    out.push({ ...slot, buffer: rendered });
  }
  return out;
}

// Stitch 16 equal-length stereo PCM blocks into one WAV. Each block is
// max(loaded buffer lengths) frames long, padded with silence as needed.
export function buildSPKitWav(slots: SPSlot[]): SPExportResult {
  if (slots.length !== PADS_PER_BANK) {
    throw new Error(`Expected ${PADS_PER_BANK} slots, got ${slots.length}.`);
  }
  let sliceFrames = 0;
  for (const s of slots) {
    if (s.buffer) sliceFrames = Math.max(sliceFrames, s.buffer.length);
  }
  if (sliceFrames === 0) {
    throw new Error("No samples on this bank — nothing to export.");
  }

  const numChannels = 2;
  const bitsPerSample = 16;
  const bytesPerSample = bitsPerSample / 8;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = SP_SAMPLE_RATE * blockAlign;
  const totalFrames = sliceFrames * PADS_PER_BANK;
  const dataSize = totalFrames * blockAlign;
  const fileSize = 44 + dataSize;

  const out = new ArrayBuffer(fileSize);
  const view = new DataView(out);

  writeString(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeString(view, 8, "WAVE");
  writeString(view, 12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, SP_SAMPLE_RATE, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeString(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (const slot of slots) {
    const buf = slot.buffer;
    if (buf) {
      const ch0 = buf.getChannelData(0);
      const ch1 = buf.numberOfChannels > 1 ? buf.getChannelData(1) : ch0;
      for (let i = 0; i < buf.length; i++) {
        offset = writeS16(view, offset, ch0[i]);
        offset = writeS16(view, offset, ch1[i]);
      }
      const padFrames = sliceFrames - buf.length;
      for (let i = 0; i < padFrames; i++) {
        view.setInt16(offset, 0, true); offset += 2;
        view.setInt16(offset, 0, true); offset += 2;
      }
    } else {
      for (let i = 0; i < sliceFrames; i++) {
        view.setInt16(offset, 0, true); offset += 2;
        view.setInt16(offset, 0, true); offset += 2;
      }
    }
  }

  return {
    bytes: new Uint8Array(out),
    sliceCount: PADS_PER_BANK,
    sliceFrames,
    totalFrames,
    slotNames: slots.map((s) => s.name),
  };
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
}

function writeS16(view: DataView, offset: number, x: number): number {
  const v = x > 1 ? 1 : x < -1 ? -1 : x;
  view.setInt16(offset, v < 0 ? v * 0x8000 : v * 0x7fff, true);
  return offset + 2;
}
