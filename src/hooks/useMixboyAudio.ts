import { useSyncExternalStore } from "react";
import {
  getMixboyAudioRouter,
  type MixboyAudioSnapshot,
} from "../lib/mixboyAudio";

const SERVER_SNAPSHOT: MixboyAudioSnapshot = { output: "local", status: "local" };

export function useMixboyAudio() {
  const router = getMixboyAudioRouter();
  const snapshot = useSyncExternalStore(
    router.subscribe,
    router.getSnapshot,
    () => SERVER_SNAPSHOT,
  );
  return {
    ...snapshot,
    selectLocal: router.selectLocal,
    selectMixboy: router.selectMixboy,
  };
}
