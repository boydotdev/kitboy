import { decodeAiff, isAiff } from "./aiff";

// Decode any audio file. Tries the browser's native decoder first; falls back
// to the hand-rolled AIFF decoder if the file is AIFF and the browser refused
// (Firefox always; Chrome for 24-bit BE; Ableton timeline drops in general).
export async function decodeAudio(
  arrayBuf: ArrayBuffer,
  ctx: BaseAudioContext,
): Promise<AudioBuffer> {
  try {
    // decodeAudioData mutates the buffer in some browsers; clone to be safe
    return await ctx.decodeAudioData(arrayBuf.slice(0));
  } catch (nativeErr) {
    if (isAiff(new Uint8Array(arrayBuf))) {
      return decodeAiff(arrayBuf, ctx);
    }
    throw nativeErr;
  }
}
