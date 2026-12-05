// Build an MPC .xpm drum program for modern standalone MPCs (One/Live/X/Key).
//
// Format is reverse-engineered; structure mirrors what real MPC kits emit
// (cross-referenced with BlackCursive/mpckitcreator's template and known-good
// kits like the Marco Polo Pad Thai expansion).
//
// Quirks worth knowing:
//   * <ProgramPads> body is JSON embedded in XML — quotes must be HTML-escaped.
//   * <Platform> must be "OSX" (or "Linux") for real hardware.
//   * <SliceEnd> must equal the sample's frame count for the active layer —
//     a zero value makes the MPC load the kit silently.
//   * Empty layers within a loaded instrument are <Active>True</Active> with
//     empty <SampleName> and <SliceLoopCrossFadeLength>-1.
//   * Booleans are "True"/"False"; floats need decimals ("1.000000" not "1").
//   * Banks A–H = 128 pads = 128 instrument slots. We emit an <Instrument>
//     for every pad that has a sample; unloaded pads are skipped entirely
//     (instruments are referenced by their `number` attribute, not position).

import { escapeXml } from "./sanitize";
import type { PadSettings } from "./types";
import { TOTAL_PADS } from "./types";

export interface InstrumentEntry {
  // 1-indexed position; 1..16 = bank A, 17..32 = bank B, etc.
  number: number;
  sampleName: string;
  sampleFrames: number;
  settings: PadSettings;
}

export interface BuildXpmInput {
  programName: string;
  // Length 128 (TOTAL_PADS); entries are null for empty pads.
  // colors come from settings.color (used in the ProgramPads JSON blob too).
  instruments: (InstrumentEntry | null)[];
}

// Default MIDI note per pad (cycled across banks). The MPC actually uses
// flat note assignments per bank but the kit will load with any reasonable
// mapping — these match the BlackCursive template for bank A and repeat.
const BANK_A_NOTES = [
  37, 36, 42, 82,
  40, 38, 46, 44,
  48, 47, 45, 43,
  49, 55, 51, 53,
];

export function buildXpm({ programName, instruments }: BuildXpmInput): string {
  if (instruments.length !== TOTAL_PADS) {
    throw new Error(`instruments must have exactly ${TOTAL_PADS} entries`);
  }

  const instrumentXml = instruments
    .map((inst) => (inst ? renderInstrument(inst) : null))
    .filter(Boolean)
    .join("\n");

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    ``,
    `<MPCVObject>`,
    `  <Version>`,
    `    <File_Version>2.1</File_Version>`,
    `    <Application>MPC-V</Application>`,
    `    <Application_Version>3.8.0.25</Application_Version>`,
    `    <Platform>Linux</Platform>`,
    `  </Version>`,
    `  <Program type="Drum">`,
    `    <ProgramName>${escapeXml(programName)}</ProgramName>`,
    `    <ProgramPads-v2.10>${renderProgramPadsJson(instruments)}</ProgramPads-v2.10>`,
    `    <CueBusEnable>False</CueBusEnable>`,
    `    <AudioRoute>`,
    `      <AudioRoute>2</AudioRoute>`,
    `      <AudioRouteSubIndex>0</AudioRouteSubIndex>`,
    `      <AudioRouteChannelBitmap>3</AudioRouteChannelBitmap>`,
    `      <InsertsEnabled>True</InsertsEnabled>`,
    `    </AudioRoute>`,
    `    <Send1>0.000000</Send1>`,
    `    <Send2>0.000000</Send2>`,
    `    <Send3>0.000000</Send3>`,
    `    <Send4>0.000000</Send4>`,
    `    <Volume>0.710000</Volume>`,
    `    <Mute>False</Mute>`,
    `    <Solo>False</Solo>`,
    `    <Pan>0.500000</Pan>`,
    `    <AutomationFilter>1</AutomationFilter>`,
    `    <Pitch>0.000000</Pitch>`,
    `    <TuneCoarse>0</TuneCoarse>`,
    `    <TuneFine>0</TuneFine>`,
    `    <Mono>False</Mono>`,
    `    <Program_Polyphony>0</Program_Polyphony>`,
    `    <PortamentoTime>0.000000</PortamentoTime>`,
    `    <PortamentoLegato>False</PortamentoLegato>`,
    `    <PortamentoQuantized>False</PortamentoQuantized>`,
    `    <Program.Xfader.Route>0</Program.Xfader.Route>`,
    `    <Instruments>`,
    instrumentXml,
    `    </Instruments>`,
    `    <PadNoteMap>`,
    renderPadNoteMap(),
    `    </PadNoteMap>`,
    `    <PadGroupMap>`,
    renderPadGroupMap(),
    `    </PadGroupMap>`,
    `  </Program>`,
    `</MPCVObject>`,
    ``,
  ].join("\n");
}

// Empty PadGroupMap (every pad in mute group 0 = "no mute group"). The MPC
// expects this element to exist for Type-5 programs even when no pads share
// a mute group — without it, some firmware revisions appear to ignore the
// per-pad color values in <ProgramPads>.
function renderPadGroupMap(): string {
  const rows: string[] = [];
  for (let i = 0; i < TOTAL_PADS; i++) {
    rows.push(`      <PadGroup number="${i + 1}"><Group>0</Group></PadGroup>`);
  }
  return rows.join("\n");
}

function renderPadNoteMap(): string {
  const rows: string[] = [];
  for (let i = 0; i < TOTAL_PADS; i++) {
    const note = BANK_A_NOTES[i % 16];
    rows.push(`      <PadNote number="${i + 1}"><Note>${note}</Note></PadNote>`);
  }
  return rows.join("\n");
}

// <ProgramPads> body is JSON embedded in XML — quotes must be HTML-escaped.
// pads.valueN holds each pad's color (0 = no color). Slots beyond TOTAL_PADS
// also exist in the schema but stay at zero.
function renderProgramPadsJson(instruments: (InstrumentEntry | null)[]): string {
  const padValues: Record<string, number> = {};
  for (let i = 0; i < 128; i++) {
    const inst = i < TOTAL_PADS ? instruments[i] : null;
    padValues[`value${i}`] = inst ? inst.settings.color : 0;
  }

  // Inner JSON root key matches the wrapping tag — firmware 3.x is strict
  // about this. B0ss-M/XPM-version-2 documents the same convention.
  const obj = {
    "ProgramPads-v2.10": {
      Universal: { value0: false },
      Type: { value0: 5 },
      universalPad: 32512,
      pads: padValues,
      UnusedPads: { value0: 1 },
    },
  };

  return JSON.stringify(obj, null, 4)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function f(n: number): string {
  return n.toFixed(6);
}

function renderInstrument(inst: InstrumentEntry): string {
  const { number, sampleName, sampleFrames, settings } = inst;
  return [
    `      <Instrument number="${number}">`,
    `        <CueBusEnable>False</CueBusEnable>`,
    `        <AudioRoute>`,
    `          <AudioRoute>0</AudioRoute>`,
    `          <AudioRouteSubIndex>0</AudioRouteSubIndex>`,
    `          <AudioRouteChannelBitmap>3</AudioRouteChannelBitmap>`,
    `          <InsertsEnabled>True</InsertsEnabled>`,
    `        </AudioRoute>`,
    `        <Send1>0.000000</Send1>`,
    `        <Send2>0.000000</Send2>`,
    `        <Send3>0.000000</Send3>`,
    `        <Send4>0.000000</Send4>`,
    `        <Volume>${f(settings.volume)}</Volume>`,
    `        <Mute>False</Mute>`,
    `        <Solo>False</Solo>`,
    `        <Pan>${f(settings.pan)}</Pan>`,
    `        <AutomationFilter>1</AutomationFilter>`,
    `        <TuneCoarse>${settings.tuneCoarse}</TuneCoarse>`,
    `        <TuneFine>${settings.tuneFine}</TuneFine>`,
    `        <Mono>True</Mono>`,
    `        <Polyphony>1</Polyphony>`,
    `        <FilterKeytrack>0.000000</FilterKeytrack>`,
    `        <LowNote>0</LowNote>`,
    `        <HighNote>127</HighNote>`,
    `        <IgnoreBaseNote>False</IgnoreBaseNote>`,
    `        <ZonePlay>1</ZonePlay>`,
    `        <MuteGroup>0</MuteGroup>`,
    `        <MuteTarget1>0</MuteTarget1>`,
    `        <MuteTarget2>0</MuteTarget2>`,
    `        <MuteTarget3>0</MuteTarget3>`,
    `        <MuteTarget4>0</MuteTarget4>`,
    `        <SimultTarget1>0</SimultTarget1>`,
    `        <SimultTarget2>0</SimultTarget2>`,
    `        <SimultTarget3>0</SimultTarget3>`,
    `        <SimultTarget4>0</SimultTarget4>`,
    `        <LfoPitch>0.000000</LfoPitch>`,
    `        <LfoCutoff>0.000000</LfoCutoff>`,
    `        <LfoVolume>0.000000</LfoVolume>`,
    `        <LfoPan>0.000000</LfoPan>`,
    `        <OneShot>${settings.oneShot ? "True" : "False"}</OneShot>`,
    `        <FilterType>2</FilterType>`,
    `        <Cutoff>1.000000</Cutoff>`,
    `        <Resonance>0.000000</Resonance>`,
    `        <FilterEnvAmt>0.000000</FilterEnvAmt>`,
    `        <AfterTouchToFilter>0.000000</AfterTouchToFilter>`,
    `        <VelocityToStart>0.000000</VelocityToStart>`,
    `        <VelocityToFilterAttack>0.000000</VelocityToFilterAttack>`,
    `        <VelocityToFilter>0.000000</VelocityToFilter>`,
    `        <VelocityToFilterEnvelope>0.000000</VelocityToFilterEnvelope>`,
    `        <FilterAttack>0.000000</FilterAttack>`,
    `        <FilterDecay>0.047244</FilterDecay>`,
    `        <FilterSustain>1.000000</FilterSustain>`,
    `        <FilterRelease>0.000000</FilterRelease>`,
    `        <FilterHold>0.000000</FilterHold>`,
    `        <FilterDecayType>True</FilterDecayType>`,
    `        <FilterADEnvelope>True</FilterADEnvelope>`,
    `        <VolumeHold>0.000000</VolumeHold>`,
    `        <VolumeDecayType>True</VolumeDecayType>`,
    `        <VolumeADEnvelope>True</VolumeADEnvelope>`,
    `        <VolumeAttack>0.000000</VolumeAttack>`,
    `        <VolumeDecay>0.047244</VolumeDecay>`,
    `        <VolumeSustain>1.000000</VolumeSustain>`,
    `        <VolumeRelease>0.000000</VolumeRelease>`,
    `        <VelocityToPitch>0.000000</VelocityToPitch>`,
    `        <VelocityToVolumeAttack>0.000000</VelocityToVolumeAttack>`,
    `        <VelocitySensitivity>1.000000</VelocitySensitivity>`,
    `        <VelocityToPan>0.000000</VelocityToPan>`,
    `        <LFO>`,
    `          <Type>Sine</Type>`,
    `          <Rate>0.500000</Rate>`,
    `          <Sync>0</Sync>`,
    `          <Reset>False</Reset>`,
    `        </LFO>`,
    `        <WarpTempo>120.000000</WarpTempo>`,
    `        <BpmLock>True</BpmLock>`,
    `        <WarpEnable>False</WarpEnable>`,
    `        <StretchPercentage>100</StretchPercentage>`,
    `        <Layers>`,
    renderLayer(1, sampleName, sampleFrames),
    renderLayer(2, "", 0),
    renderLayer(3, "", 0),
    renderLayer(4, "", 0),
    `        </Layers>`,
    `      </Instrument>`,
  ].join("\n");
}

function renderLayer(number: number, sampleName: string, sampleFrames: number): string {
  const hasSample = sampleName !== "";
  const sliceEnd = hasSample ? sampleFrames : 0;
  const sliceLoopXfade = hasSample ? 0 : -1;
  return [
    `          <Layer number="${number}">`,
    `            <Active>True</Active>`,
    `            <Volume>1.000000</Volume>`,
    `            <Pan>0.500000</Pan>`,
    `            <Pitch>0.000000</Pitch>`,
    `            <TuneCoarse>0</TuneCoarse>`,
    `            <TuneFine>0</TuneFine>`,
    `            <VelStart>0</VelStart>`,
    `            <VelEnd>127</VelEnd>`,
    `            <SampleStart>0</SampleStart>`,
    `            <SampleEnd>0</SampleEnd>`,
    `            <Loop>False</Loop>`,
    `            <LoopStart>0</LoopStart>`,
    `            <LoopEnd>0</LoopEnd>`,
    `            <LoopCrossfadeLength>0</LoopCrossfadeLength>`,
    `            <LoopTune>0</LoopTune>`,
    `            <Mute>False</Mute>`,
    `            <RootNote>0</RootNote>`,
    `            <KeyTrack>False</KeyTrack>`,
    `            <SampleName>${escapeXml(sampleName)}</SampleName>`,
    `            <SampleFile></SampleFile>`,
    `            <SliceIndex>129</SliceIndex>`,
    `            <Direction>0</Direction>`,
    `            <Offset>0</Offset>`,
    `            <SliceStart>0</SliceStart>`,
    `            <SliceEnd>${sliceEnd}</SliceEnd>`,
    `            <SliceLoopStart>0</SliceLoopStart>`,
    `            <SliceLoop>0</SliceLoop>`,
    `            <SliceLoopCrossFadeLength>${sliceLoopXfade}</SliceLoopCrossFadeLength>`,
    `          </Layer>`,
  ].join("\n");
}
