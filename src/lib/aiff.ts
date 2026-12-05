// Minimal AIFF / AIFF-C decoder.
//
// Why this exists: AudioContext.decodeAudioData is unreliable for AIFF —
// Firefox refuses outright, Chrome handles plain 16-bit but stumbles on
// 24-bit BE and the AIFC variants Ableton tends to drop (e.g. sowt, fl32).
// Since Ableton timeline drags are the main use case, we parse AIFF
// ourselves and hand the result to Web Audio as an AudioBuffer.
//
// Supports: 16/24/32-bit signed PCM (big-endian and sowt little-endian),
// 32-bit IEEE float (fl32/FL32), 64-bit IEEE float (fl64/FL64).

export function isAiff(bytes: Uint8Array): boolean {
  if (bytes.length < 12) return false;
  return (
    readFourCC(bytes, 0) === "FORM" &&
    (readFourCC(bytes, 8) === "AIFF" || readFourCC(bytes, 8) === "AIFC")
  );
}

export function decodeAiff(
  arrayBuffer: ArrayBuffer,
  ctx: BaseAudioContext,
): AudioBuffer {
  const view = new DataView(arrayBuffer);
  const bytes = new Uint8Array(arrayBuffer);

  if (!isAiff(bytes)) throw new Error("Not an AIFF file");
  const formType = readFourCC(bytes, 8);
  const isAifc = formType === "AIFC";

  let numChannels = 0;
  let numFrames = 0;
  let bitsPerSample = 0;
  let sampleRate = 0;
  let compression = "NONE"; // big-endian signed PCM by default
  let ssndOffset = 0;
  let ssndDataStart = 0;
  let ssndDataLength = 0;
  let foundComm = false;
  let foundSsnd = false;

  // Walk chunks. Each chunk: 4-byte ID + 4-byte BE size + data (padded to even).
  let p = 12;
  while (p + 8 <= bytes.length) {
    const id = readFourCC(bytes, p);
    const size = view.getUint32(p + 4, false);
    const dataStart = p + 8;

    if (id === "COMM") {
      numChannels = view.getInt16(dataStart, false);
      numFrames = view.getUint32(dataStart + 2, false);
      bitsPerSample = view.getInt16(dataStart + 6, false);
      sampleRate = readExtendedFloat(view, dataStart + 8);
      if (isAifc && size >= 22) {
        compression = readFourCC(bytes, dataStart + 18);
      }
      foundComm = true;
    } else if (id === "SSND") {
      ssndOffset = view.getUint32(dataStart, false);
      // blockSize at dataStart + 4 — unused for our purposes
      ssndDataStart = dataStart + 8 + ssndOffset;
      ssndDataLength = size - 8 - ssndOffset;
      foundSsnd = true;
    }

    p = dataStart + size;
    if (size % 2 === 1) p++; // chunks pad to even length
  }

  if (!foundComm) throw new Error("AIFF: missing COMM chunk");
  if (!foundSsnd) throw new Error("AIFF: missing SSND chunk");
  if (numChannels <= 0) throw new Error("AIFF: invalid channel count");
  if (sampleRate <= 0) throw new Error("AIFF: invalid sample rate");

  const channels = decodeSamples(
    view,
    ssndDataStart,
    ssndDataLength,
    numChannels,
    numFrames,
    bitsPerSample,
    compression,
  );

  const buffer = ctx.createBuffer(numChannels, numFrames, sampleRate);
  for (let c = 0; c < numChannels; c++) buffer.getChannelData(c).set(channels[c]);
  return buffer;
}

function decodeSamples(
  view: DataView,
  start: number,
  length: number,
  numChannels: number,
  numFrames: number,
  bitsPerSample: number,
  compression: string,
): Float32Array[] {
  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(new Float32Array(numFrames));

  const bytesPerSample = Math.ceil(bitsPerSample / 8);
  const frameSize = bytesPerSample * numChannels;
  const maxFrames = Math.min(numFrames, Math.floor(length / frameSize));

  // Compression IDs from Apple's AIFC spec + common Ableton variants.
  // "NONE" / unset = standard big-endian signed PCM.
  // "sowt" = little-endian signed PCM (despite the AIFC label).
  // "twos" = explicit big-endian signed PCM (synonym for NONE).
  // "fl32"/"FL32" = 32-bit IEEE float, big-endian.
  // "fl64"/"FL64" = 64-bit IEEE float, big-endian.
  const c = compression.toLowerCase();
  const isLittleEndian = c === "sowt";
  const isFloat32 = c === "fl32";
  const isFloat64 = c === "fl64";

  if (isFloat32) {
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch * 4;
        channels[ch][f] = view.getFloat32(off, false);
      }
    }
    return channels;
  }
  if (isFloat64) {
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch * 8;
        channels[ch][f] = view.getFloat64(off, false);
      }
    }
    return channels;
  }

  // Signed integer PCM. Normalize to [-1, 1].
  if (bitsPerSample === 16) {
    const scale = 1 / 0x8000;
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch * 2;
        channels[ch][f] = view.getInt16(off, isLittleEndian) * scale;
      }
    }
    return channels;
  }
  if (bitsPerSample === 24) {
    const scale = 1 / 0x800000;
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch * 3;
        const b0 = view.getUint8(off);
        const b1 = view.getUint8(off + 1);
        const b2 = view.getUint8(off + 2);
        let n = isLittleEndian
          ? (b2 << 16) | (b1 << 8) | b0
          : (b0 << 16) | (b1 << 8) | b2;
        // sign-extend 24-bit to 32-bit
        if (n & 0x800000) n |= 0xff000000;
        channels[ch][f] = n * scale;
      }
    }
    return channels;
  }
  if (bitsPerSample === 32) {
    const scale = 1 / 0x80000000;
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch * 4;
        channels[ch][f] = view.getInt32(off, isLittleEndian) * scale;
      }
    }
    return channels;
  }
  if (bitsPerSample === 8) {
    // AIFF 8-bit is signed (unlike WAV's unsigned 8-bit).
    const scale = 1 / 0x80;
    for (let f = 0; f < maxFrames; f++) {
      for (let ch = 0; ch < numChannels; ch++) {
        const off = start + f * frameSize + ch;
        channels[ch][f] = view.getInt8(off) * scale;
      }
    }
    return channels;
  }

  throw new Error(
    `AIFF: unsupported sample format (${bitsPerSample}-bit, compression=${compression})`,
  );
}

function readFourCC(bytes: Uint8Array, offset: number): string {
  return String.fromCharCode(
    bytes[offset],
    bytes[offset + 1],
    bytes[offset + 2],
    bytes[offset + 3],
  );
}

// AIFF stores sample rate as a 10-byte IEEE 754 extended-precision float
// (big-endian, with an explicit integer bit in the mantissa MSB).
function readExtendedFloat(view: DataView, offset: number): number {
  const sign = view.getUint8(offset) & 0x80 ? -1 : 1;
  const exponent = view.getUint16(offset, false) & 0x7fff;
  const hi = view.getUint32(offset + 2, false);
  const lo = view.getUint32(offset + 6, false);
  if (exponent === 0 && hi === 0 && lo === 0) return 0;
  if (exponent === 0x7fff) return sign * Infinity; // shouldn't happen for real rates
  const mantissa = hi * 0x100000000 + lo;
  return sign * mantissa * Math.pow(2, exponent - 16383 - 63);
}
