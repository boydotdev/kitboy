import { describe, expect, it, vi } from "vitest";
import {
  MIXBOY_AUDIO_PROTOCOL,
  MIXBOY_SOURCE_ID,
  MIXBOY_SOURCE_NAME,
  MixboyAudioRouter,
} from "./mixboyAudio";

interface FakeScopeHarness {
  scope: Window;
  dispatch(data: unknown, origin: string, source: Window): void;
  open: ReturnType<typeof vi.fn>;
}

class FakePeerConnection {
  static instances: FakePeerConnection[] = [];
  connectionState: RTCPeerConnectionState = "new";
  iceConnectionState: RTCIceConnectionState = "new";
  signalingState: RTCSignalingState = "stable";
  localDescription: RTCSessionDescription | null = null;
  remoteDescription: RTCSessionDescription | null = null;
  onicecandidate: ((event: RTCPeerConnectionIceEvent) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;
  onnegotiationneeded: (() => void) | null = null;
  readonly addTrack = vi.fn(() => (
    { id: `sender-${this.senders.length}` } as unknown as RTCRtpSender
  ));
  readonly removeTrack = vi.fn();
  readonly addIceCandidate = vi.fn(() => Promise.resolve());
  readonly createOffer = vi.fn(() => Promise.resolve({
    type: "offer" as const,
    sdp: "source-offer",
  }));
  readonly setLocalDescription = vi.fn((description: RTCSessionDescriptionInit) => {
    this.localDescription = {
      ...description,
      toJSON: () => ({ type: description.type, sdp: description.sdp ?? "" }),
    } as RTCSessionDescription;
    this.signalingState = "have-local-offer";
    return Promise.resolve();
  });
  readonly setRemoteDescription = vi.fn((description: RTCSessionDescriptionInit) => {
    this.remoteDescription = description as RTCSessionDescription;
    this.signalingState = "stable";
    return Promise.resolve();
  });
  readonly close = vi.fn(() => {
    this.connectionState = "closed";
  });
  private readonly senders: RTCRtpSender[] = [];

  constructor() {
    FakePeerConnection.instances.push(this);
    this.addTrack.mockImplementation(() => {
      const sender = { id: `sender-${this.senders.length}` } as unknown as RTCRtpSender;
      this.senders.push(sender);
      return sender;
    });
  }
}

function fakeScope(
  opener: Window | null = null,
  search = "",
  parent: Window | null = null,
): FakeScopeHarness {
  const events = new EventTarget();
  const open = vi.fn(() => null);
  const scope = {
    location: {
      origin: "https://kit.boy.dev",
      search,
    },
    crypto: window.crypto,
    opener,
    open,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    RTCPeerConnection: FakePeerConnection,
  } as unknown as Window;
  Object.defineProperty(scope, "parent", { value: parent ?? scope });
  return {
    scope,
    open,
    dispatch(data, origin, source) {
      events.dispatchEvent(new MessageEvent("message", { data, origin, source }));
    },
  };
}

function fakeOutput(name: string) {
  const track = { id: `${name}-track`, stop: vi.fn() } as unknown as MediaStreamTrack;
  const stream = {
    getAudioTracks: () => [track],
  } as unknown as MediaStream;
  const capture = { stream } as MediaStreamAudioDestinationNode;
  const destination = { id: `${name}-speakers` } as unknown as AudioDestinationNode;
  const context = {
    destination,
    createMediaStreamDestination: vi.fn(() => capture),
  } as unknown as AudioContext;
  const connect = vi.fn();
  const disconnect = vi.fn();
  const output = {
    connect,
    disconnect,
  } as unknown as AudioNode;
  return { capture, connect, context, destination, disconnect, output, stream, track };
}

async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("MixboyAudioRouter", () => {
  it("groups every audio master on one authenticated peer and never falls back after failure", async () => {
    FakePeerConnection.instances = [];
    const mixer = { postMessage: vi.fn() } as unknown as Window;
    const harness = fakeScope(mixer);
    const router = new MixboyAudioRouter(harness.scope);
    const workbench = fakeOutput("workbench");
    const chopStar = fakeOutput("chop-star");
    const detachWorkbench = router.attach(workbench.context, workbench.output);
    const detachChopStar = router.attach(chopStar.context, chopStar.output);

    expect(workbench.connect).toHaveBeenCalledWith(workbench.destination);
    expect(workbench.connect).toHaveBeenCalledWith(workbench.capture);
    expect(chopStar.connect).toHaveBeenCalledWith(chopStar.destination);
    expect(chopStar.connect).toHaveBeenCalledWith(chopStar.capture);

    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:connect",
      sessionId: "wrong-origin-session",
    }, "https://attacker.example", mixer);
    expect(FakePeerConnection.instances).toHaveLength(0);

    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:connect",
      sessionId: "session-1",
    }, "https://mix.boy.dev", mixer);
    await settle();

    const peer = FakePeerConnection.instances[0];
    expect(peer).toBeDefined();
    expect(peer?.addTrack).toHaveBeenCalledTimes(2);
    expect(peer?.addTrack).toHaveBeenNthCalledWith(1, workbench.track, workbench.stream);
    expect(peer?.addTrack).toHaveBeenNthCalledWith(2, chopStar.track, chopStar.stream);
    expect(mixer.postMessage).toHaveBeenCalledWith({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:offer",
      sessionId: "session-1",
      sourceId: MIXBOY_SOURCE_ID,
      sourceName: MIXBOY_SOURCE_NAME,
      description: { type: "offer", sdp: "source-offer" },
    }, "https://mix.boy.dev");

    const stranger = { postMessage: vi.fn() } as unknown as Window;
    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:answer",
      sessionId: "session-1",
      sourceId: MIXBOY_SOURCE_ID,
      description: { type: "answer", sdp: "forged-answer" },
    }, "https://mix.boy.dev", stranger);
    expect(peer?.setRemoteDescription).not.toHaveBeenCalled();

    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:answer",
      sessionId: "session-1",
      sourceId: MIXBOY_SOURCE_ID,
      description: { type: "answer", sdp: "mixer-answer" },
    }, "https://mix.boy.dev", mixer);
    await settle();
    expect(peer?.setRemoteDescription).toHaveBeenCalledWith({
      type: "answer",
      sdp: "mixer-answer",
    });

    if (peer) {
      peer.connectionState = "connected";
      peer.onconnectionstatechange?.();
    }
    expect(router.getSnapshot()).toEqual({ output: "mixboy", status: "connected" });
    expect(workbench.disconnect).toHaveBeenCalledWith(workbench.destination);
    expect(chopStar.disconnect).toHaveBeenCalledWith(chopStar.destination);

    const localConnectionsBeforeFailure = workbench.connect.mock.calls
      .filter(([target]) => target === workbench.destination).length;
    if (peer) {
      peer.connectionState = "failed";
      peer.onconnectionstatechange?.();
    }
    expect(router.getSnapshot()).toEqual({ output: "mixboy", status: "silent" });
    expect(workbench.connect.mock.calls
      .filter(([target]) => target === workbench.destination)).toHaveLength(
      localConnectionsBeforeFailure,
    );

    router.selectMixboy();
    expect(router.getSnapshot()).toEqual({ output: "mixboy", status: "waiting" });
    expect(workbench.connect.mock.calls
      .filter(([target]) => target === workbench.destination)).toHaveLength(
      localConnectionsBeforeFailure,
    );

    router.selectLocal();
    expect(router.getSnapshot()).toEqual({ output: "local", status: "local" });
    expect(workbench.connect).toHaveBeenLastCalledWith(workbench.destination);

    detachWorkbench();
    detachChopStar();
    router.destroy();
  });

  it("opens the canonical MixBoy handoff with the source origin and fresh session", () => {
    const harness = fakeScope();
    const openedMixer = { postMessage: vi.fn() } as unknown as Window;
    harness.open.mockReturnValue(openedMixer);
    const router = new MixboyAudioRouter(harness.scope);

    router.selectMixboy();

    expect(harness.open).toHaveBeenCalledTimes(1);
    const [rawUrl, target] = harness.open.mock.calls[0] as unknown as [string, string];
    const url = new URL(rawUrl);
    expect(url.origin).toBe("https://mix.boy.dev");
    expect(url.pathname).toBe("/");
    expect(url.searchParams.get("source")).toBe(MIXBOY_SOURCE_ID);
    expect(url.searchParams.get("sourceOrigin")).toBe("https://kit.boy.dev");
    expect(url.searchParams.get("session")).toMatch(/^[a-zA-Z0-9_-]+$/);
    expect(target).toBe("mixboy");
    expect(router.getSnapshot()).toEqual({ output: "mixboy", status: "waiting" });

    router.destroy();
  });

  it("accepts a Source Dock parent only for the session named in its iframe URL", async () => {
    FakePeerConnection.instances = [];
    const mixer = { postMessage: vi.fn() } as unknown as Window;
    const harness = fakeScope(null, "?mixboy=1&session=dock-session", mixer);
    const router = new MixboyAudioRouter(harness.scope);

    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:connect",
      sessionId: "another-session",
    }, "http://localhost:5177", mixer);
    expect(FakePeerConnection.instances).toHaveLength(0);

    harness.dispatch({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:connect",
      sessionId: "dock-session",
    }, "http://localhost:5177", mixer);
    await settle();

    expect(FakePeerConnection.instances).toHaveLength(1);
    expect(mixer.postMessage).toHaveBeenCalledWith(expect.objectContaining({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:offer",
      sessionId: "dock-session",
      sourceId: MIXBOY_SOURCE_ID,
    }), "http://localhost:5177");

    router.destroy();
  });
});
