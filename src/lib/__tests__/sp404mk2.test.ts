import { describe, expect, it } from "vitest";
import {
  buildSPKitWav,
  getSPBankSlots,
  resampleSlotsToSP,
  SP_SAMPLE_RATE,
  type SPSlot,
} from "../sp404mk2";
import { DEFAULT_PAD_SETTINGS, type PadState } from "../types";

function audioBuffer(channels: number[][], sampleRate = SP_SAMPLE_RATE): AudioBuffer {
  const length = channels[0]?.length ?? 0;
  return {
    length,
    duration: length / sampleRate,
    numberOfChannels: channels.length,
    sampleRate,
    getChannelData: (channel: number) => Float32Array.from(channels[channel]),
  } as unknown as AudioBuffer;
}

function slots(buffer: AudioBuffer | null): SPSlot[] {
  return Array.from({ length: 16 }, (_, index) => ({
    padNumber: index + 1,
    buffer: index === 0 ? buffer : null,
    name: index === 0 && buffer ? "kick" : null,
  }));
}

describe("SP-404MKII export", () => {
  it("selects exactly the requested MPC bank in pad order", () => {
    const pads = Array<PadState | null>(128).fill(null);
    pads[17] = {
      sample: {
        originalName: "snare.wav",
        name: "snare",
        bytes: new Uint8Array(),
        buffer: audioBuffer([[0]]),
        sampleFrames: 1,
      },
      settings: DEFAULT_PAD_SETTINGS,
      groupId: null,
    };

    const bankB = getSPBankSlots(pads, 1);
    expect(bankB).toHaveLength(16);
    expect(bankB[0].padNumber).toBe(1);
    expect(bankB[1]).toMatchObject({ padNumber: 2, name: "snare" });
    expect(bankB[15].padNumber).toBe(16);
  });

  it("writes a valid stereo 48 kHz PCM WAV with 16 equal slices", () => {
    const result = buildSPKitWav(slots(audioBuffer([[0.5, -0.5], [-1, 1]])));
    const view = new DataView(result.bytes.buffer);
    const text = (start: number, end: number) =>
      new TextDecoder().decode(result.bytes.slice(start, end));

    expect(text(0, 4)).toBe("RIFF");
    expect(text(8, 12)).toBe("WAVE");
    expect(view.getUint16(22, true)).toBe(2);
    expect(view.getUint32(24, true)).toBe(SP_SAMPLE_RATE);
    expect(view.getUint16(34, true)).toBe(16);
    expect(result).toMatchObject({ sliceCount: 16, sliceFrames: 2, totalFrames: 32 });
    expect(result.bytes).toHaveLength(44 + 32 * 2 * 2);

    expect(view.getInt16(44, true)).toBe(16383);
    expect(view.getInt16(46, true)).toBe(-32768);
    expect(view.getInt16(48, true)).toBe(-16384);
    expect(view.getInt16(50, true)).toBe(32767);
    // The next, empty pad is a full silent slice.
    expect(view.getInt16(52, true)).toBe(0);
    expect(view.getInt16(58, true)).toBe(0);
  });

  it("passes already-48 kHz buffers through without invoking a resampler", async () => {
    const input = slots(audioBuffer([[0.25]]));
    const output = await resampleSlotsToSP(input);
    expect(output).toEqual(input);
  });

  it("rejects malformed or empty exports", () => {
    expect(() => buildSPKitWav([])).toThrow("Expected 16 slots");
    expect(() => buildSPKitWav(slots(null))).toThrow("No samples on this bank");
  });
});
