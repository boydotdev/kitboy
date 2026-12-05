import { decodeAudio } from "./audio";
import { sampleSourceToPadSample } from "./groups";
import {
  DEFAULT_PAD_SETTINGS,
  TOTAL_PADS,
  type Group,
  type PadState,
  type SampleSource,
} from "./types";

export interface FactoryKitDefinition {
  id: string;
  name: string;
  pads: readonly FactoryKitPad[];
}

interface FactoryKitPad {
  asset: string;
  group: string;
}

export interface LoadedFactoryKit {
  name: string;
  pads: (PadState | null)[];
  groups: Group[];
}

const GROUP_COLORS = [
  0xee2208,
  0x33cccc,
  0xeeee00,
  0x9933cc,
  0x33cc33,
  0xee7700,
  0x3377ee,
  0xee33aa,
] as const;

const pad = (asset: string, group: string): FactoryKitPad => ({ asset, group });

export const FACTORY_KITS: readonly FactoryKitDefinition[] = [
  {
    id: "citrus-static",
    name: "Citrus Static",
    pads: [
      pad("KICK_1", "KICK"), pad("SNARE_1", "SNARE"), pad("HAT_1", "HAT"), pad("KICK_2", "KICK"),
      pad("KICK_3", "KICK"), pad("SNARE_2", "SNARE"), pad("HAT_2", "HAT"), pad("SNARE_3", "SNARE"),
      pad("KICK_4", "KICK"), pad("SNARE_4", "SNARE"), pad("SHAKER_1", "SHAKER"), pad("RIM_1", "RIM"),
      pad("KICK_5", "KICK"), pad("SNARE_5", "SNARE"), pad("SHAKER_2", "SHAKER"), pad("RIM_2", "RIM"),
    ],
  },
  {
    id: "velvet-circuit",
    name: "Velvet Circuit",
    pads: [
      pad("KICK_1", "KICK"), pad("SNARE_1", "SNARE"), pad("HAT_1", "HAT"), pad("TOM_1", "TOM"),
      pad("KICK_2", "KICK"), pad("SNARE_2", "SNARE"), pad("HAT_2", "HAT"), pad("TOM_2", "TOM"),
      pad("KICK_3", "KICK"), pad("SNARE_3", "SNARE"), pad("HAT_3", "HAT"), pad("PERC_1", "PERC"),
      pad("KICK_4", "KICK"), pad("SNARE_4", "SNARE"), pad("HAT_4", "HAT"), pad("PERC_2", "PERC"),
    ],
  },
  {
    id: "midnight-relay",
    name: "Midnight Relay",
    pads: [
      pad("KICK_1", "KICK"), pad("SNARE_1", "SNARE"), pad("HAT_1", "HAT"), pad("PERC_1", "PERC"),
      pad("KICK_2", "KICK"), pad("SNARE_2", "SNARE"), pad("HAT_2", "HAT"), pad("PERC_2", "PERC"),
      pad("KICK_3", "KICK"), pad("SNARE_3", "SNARE"), pad("HAT_3", "HAT"), pad("FILL_1", "FILL"),
      pad("KICK_4", "KICK"), pad("SNARE_4", "SNARE"), pad("HAT_4", "HAT"), pad("FILL_2", "FILL"),
    ],
  },
] as const;

export function factoryKitById(id: string): FactoryKitDefinition | undefined {
  return FACTORY_KITS.find((kit) => kit.id === id);
}

export async function loadFactoryKit(
  definition: FactoryKitDefinition,
  context: BaseAudioContext,
): Promise<LoadedFactoryKit> {
  const sources = await Promise.all(
    definition.pads.map(async ({ asset }) => {
      const response = await fetch(`/factory-kits/${definition.id}/${asset}.wav`);
      if (!response.ok) throw new Error(`Factory sample ${asset} is unavailable`);
      const arrayBuffer = await response.arrayBuffer();
      const buffer = await decodeAudio(arrayBuffer, context);
      return {
        id: `factory-${definition.id}-${asset.toLowerCase()}`,
        name: asset,
        bytes: new Uint8Array(arrayBuffer),
        buffer,
        sampleFrames: buffer.length,
      } satisfies SampleSource;
    }),
  );

  const groups: Group[] = [];
  const groupByName = new Map<string, Group>();
  for (const { group: name } of definition.pads) {
    if (groupByName.has(name)) continue;
    const group: Group = {
      id: `factory-${definition.id}-${name.toLowerCase()}`,
      name,
      color: GROUP_COLORS[groups.length % GROUP_COLORS.length],
      samplePool: [],
    };
    groups.push(group);
    groupByName.set(name, group);
  }

  const pads: (PadState | null)[] = new Array(TOTAL_PADS).fill(null);
  definition.pads.forEach(({ group: groupName }, index) => {
    const group = groupByName.get(groupName)!;
    const source = sources[index];
    group.samplePool.push(source);
    pads[index] = {
      sample: sampleSourceToPadSample(source),
      settings: { ...DEFAULT_PAD_SETTINGS, color: group.color },
      groupId: group.id,
    };
  });

  return { name: definition.name, pads, groups };
}
