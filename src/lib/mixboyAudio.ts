export const MIXBOY_AUDIO_PROTOCOL = "mixboy-audio-v1" as const;
export const MIXBOY_CANONICAL_ORIGIN = "https://mix.boy.dev";
export const MIXBOY_SOURCE_ID = "kitboy";
export const MIXBOY_SOURCE_NAME = "Kit";

export const MIXBOY_ALLOWED_ORIGINS = new Set([
  MIXBOY_CANONICAL_ORIGIN,
  "http://localhost:5177",
  "http://127.0.0.1:5177",
]);

export type MixboyOutput = "local" | "mixboy";
export type MixboyStatus =
  | "local"
  | "waiting"
  | "connecting"
  | "connected"
  | "silent";

export interface MixboyAudioSnapshot {
  output: MixboyOutput;
  status: MixboyStatus;
}

interface MixboyEnvelope {
  protocol: typeof MIXBOY_AUDIO_PROTOCOL;
  type: string;
  sessionId: string;
  sourceId?: string;
  sourceName?: string;
  description?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit | null;
  reason?: string;
}

interface PeerBinding {
  target: Window;
  origin: string;
  sessionId: string;
}

interface OutputAttachment {
  context: AudioContext;
  output: AudioNode;
  capture: MediaStreamAudioDestinationNode | null;
  track: MediaStreamTrack | null;
  sender: RTCRtpSender | null;
  localConnected: boolean;
}

type SnapshotListener = () => void;
type PeerConnectionConstructor = new (
  configuration?: RTCConfiguration,
) => RTCPeerConnection;

const INITIAL_SNAPSHOT: MixboyAudioSnapshot = {
  output: "local",
  status: "local",
};

function validSessionId(value: unknown): value is string {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{1,128}$/.test(value);
}

function isDescription(value: unknown): value is RTCSessionDescriptionInit {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<RTCSessionDescriptionInit>;
  return (candidate.type === "offer" || candidate.type === "answer") &&
    typeof candidate.sdp === "string";
}

function isCandidate(value: unknown): value is RTCIceCandidateInit | null {
  if (value === null) return true;
  if (!value || typeof value !== "object") return false;
  return typeof (value as RTCIceCandidateInit).candidate === "string";
}

function asEnvelope(value: unknown): MixboyEnvelope | null {
  if (!value || typeof value !== "object") return null;
  const message = value as Partial<MixboyEnvelope>;
  if (
    message.protocol !== MIXBOY_AUDIO_PROTOCOL ||
    typeof message.type !== "string" ||
    !validSessionId(message.sessionId)
  ) {
    return null;
  }
  return message as MixboyEnvelope;
}

function makeSessionId(scope: Window): string {
  if (typeof scope.crypto?.randomUUID === "function") return scope.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  scope.crypto?.getRandomValues?.(bytes);
  if (bytes.some((value) => value !== 0)) {
    return Array.from(bytes, (value) => value.toString(16).padStart(2, "0")).join("");
  }
  return `session-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function serializedCandidate(candidate: RTCIceCandidate): RTCIceCandidateInit {
  if (typeof candidate.toJSON === "function") return candidate.toJSON();
  return {
    candidate: candidate.candidate,
    sdpMid: candidate.sdpMid,
    sdpMLineIndex: candidate.sdpMLineIndex,
    usernameFragment: candidate.usernameFragment,
  };
}

function serializedDescription(
  description: RTCSessionDescription | RTCSessionDescriptionInit,
): RTCSessionDescriptionInit {
  const sessionDescription = description as RTCSessionDescription;
  if (typeof sessionDescription.toJSON === "function") return sessionDescription.toJSON();
  return { type: description.type, sdp: description.sdp ?? "" };
}

/**
 * Owns Kit's one application-level Mix peer. The persistent Web Audio output
 * contributes a single MediaStream track, so every pad hit stays grouped on
 * one mixer channel.
 */
export class MixboyAudioRouter {
  private readonly scope: Window;
  private readonly listeners = new Set<SnapshotListener>();
  private readonly attachments = new Set<OutputAttachment>();
  private readonly queuedRemoteCandidates: Array<RTCIceCandidateInit | null> = [];
  private snapshot: MixboyAudioSnapshot = INITIAL_SNAPSHOT;
  private peer: RTCPeerConnection | null = null;
  private binding: PeerBinding | null = null;
  private expectedTarget: Window | null = null;
  private expectedSessionId: string | null = null;
  private established = false;
  private negotiating = false;
  private negotiationQueued = false;

  constructor(scope: Window = window) {
    this.scope = scope;
    this.scope.addEventListener("message", this.handleMessage);

    const query = new URLSearchParams(this.scope.location.search);
    const dockSession = query.get("mixboy") === "1" ? query.get("session") : null;
    if (validSessionId(dockSession)) this.expectedSessionId = dockSession;
  }

  getSnapshot = (): MixboyAudioSnapshot => this.snapshot;

  subscribe = (listener: SnapshotListener): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  attach(context: AudioContext, output: AudioNode): () => void {
    const attachment: OutputAttachment = {
      context,
      output,
      capture: null,
      track: null,
      sender: null,
      localConnected: false,
    };

    if (this.shouldMonitorLocally()) this.connectLocal(attachment);

    if (typeof context.createMediaStreamDestination === "function") {
      try {
        const capture = context.createMediaStreamDestination();
        output.connect(capture);
        attachment.capture = capture;
        attachment.track = capture.stream.getAudioTracks()[0] ?? null;
      } catch {
        // Local playback remains useful in browsers without a capture-capable
        // Web Audio implementation. A MixBoy connection simply has no track.
      }
    }

    this.attachments.add(attachment);
    if (this.peer) {
      this.addAttachmentToPeer(attachment, this.peer);
    }

    return () => {
      if (!this.attachments.delete(attachment)) return;
      const peer = this.peer;
      if (peer && attachment.sender) {
        try {
          peer.removeTrack(attachment.sender);
        } catch {
          // The peer may already be closing.
        }
      }
      attachment.sender = null;
      this.disconnectLocal(attachment);
      if (attachment.capture) {
        try {
          output.disconnect(attachment.capture);
        } catch {
          // The node may already have been disconnected by its owner.
        }
      }
      attachment.track?.stop();
    };
  }

  selectLocal = (): void => {
    this.postDisconnect("local-selected");
    this.closePeer();
    this.binding = null;
    this.expectedTarget = null;
    this.expectedSessionId = null;
    this.established = false;
    for (const attachment of this.attachments) this.connectLocal(attachment);
    this.setSnapshot({ output: "local", status: "local" });
  };

  selectMixboy = (): void => {
    const preserveSilence = this.snapshot.output === "mixboy" && this.established;
    this.postDisconnect("new-session");
    this.closePeer();
    this.binding = null;
    this.established = preserveSilence;
    for (const attachment of this.attachments) {
      if (preserveSilence) this.disconnectLocal(attachment);
      else this.connectLocal(attachment);
    }

    const sessionId = makeSessionId(this.scope);
    this.expectedSessionId = sessionId;
    this.setSnapshot({ output: "mixboy", status: "waiting" });

    const url = new URL(`${MIXBOY_CANONICAL_ORIGIN}/`);
    url.searchParams.set("source", MIXBOY_SOURCE_ID);
    url.searchParams.set("sourceOrigin", this.scope.location.origin);
    url.searchParams.set("session", sessionId);
    this.expectedTarget = this.scope.open(url.toString(), "mixboy");
  };

  destroy(): void {
    this.scope.removeEventListener("message", this.handleMessage);
    this.postDisconnect("source-unloaded");
    this.closePeer();
    for (const attachment of this.attachments) {
      this.disconnectLocal(attachment);
      if (attachment.capture) {
        try {
          attachment.output.disconnect(attachment.capture);
        } catch {
          // Already disconnected.
        }
      }
      attachment.track?.stop();
    }
    this.attachments.clear();
    this.listeners.clear();
  }

  private setSnapshot(next: MixboyAudioSnapshot): void {
    if (next.output === this.snapshot.output && next.status === this.snapshot.status) return;
    this.snapshot = next;
    for (const listener of this.listeners) listener();
  }

  private shouldMonitorLocally(): boolean {
    return this.snapshot.output === "local" || !this.established;
  }

  private connectLocal(attachment: OutputAttachment): void {
    if (attachment.localConnected) return;
    try {
      attachment.output.connect(attachment.context.destination);
      attachment.localConnected = true;
    } catch {
      // A closed context or output node cannot be reconnected.
    }
  }

  private disconnectLocal(attachment: OutputAttachment): void {
    if (!attachment.localConnected) return;
    try {
      attachment.output.disconnect(attachment.context.destination);
    } catch {
      // The graph owner may already have disconnected every output.
    }
    attachment.localConnected = false;
  }

  private isKnownTarget(source: MessageEventSource | null): source is Window {
    if (!source) return false;
    if (this.binding?.target === source || this.expectedTarget === source) return true;
    if (this.scope.parent !== this.scope && this.scope.parent === source) return true;
    return Boolean(this.scope.opener && this.scope.opener === source);
  }

  private handleMessage = (event: MessageEvent<unknown>): void => {
    const message = asEnvelope(event.data);
    if (!message || !MIXBOY_ALLOWED_ORIGINS.has(event.origin)) return;
    if (!this.isKnownTarget(event.source)) return;

    if (message.type === "mixboy:connect") {
      if (this.expectedSessionId && message.sessionId !== this.expectedSessionId) return;
      void this.acceptConnection(event.source, event.origin, message.sessionId);
      return;
    }

    const binding = this.binding;
    if (
      !binding ||
      event.source !== binding.target ||
      event.origin !== binding.origin ||
      message.sessionId !== binding.sessionId ||
      message.sourceId !== MIXBOY_SOURCE_ID
    ) {
      return;
    }

    if (message.type === "mixboy:answer" && isDescription(message.description)) {
      void this.acceptAnswer(message.description);
    } else if (message.type === "mixboy:ice" && isCandidate(message.candidate)) {
      void this.acceptRemoteCandidate(message.candidate);
    } else if (message.type === "mixboy:disconnect") {
      this.handleEstablishedFailure();
    }
  };

  private async acceptConnection(
    target: Window,
    origin: string,
    sessionId: string,
  ): Promise<void> {
    const sameBinding = this.binding?.target === target &&
      this.binding.origin === origin &&
      this.binding.sessionId === sessionId;
    if (sameBinding && this.peer) {
      void this.negotiate();
      return;
    }

    this.closePeer();
    this.binding = { target, origin, sessionId };
    this.expectedTarget = target;
    this.expectedSessionId = sessionId;
    this.setSnapshot({ output: "mixboy", status: "connecting" });

    const PeerConnection = (this.scope as Window & {
      RTCPeerConnection?: PeerConnectionConstructor;
    }).RTCPeerConnection;
    if (typeof PeerConnection !== "function") {
      this.setSnapshot({
        output: "mixboy",
        status: this.established ? "silent" : "waiting",
      });
      return;
    }

    let peer: RTCPeerConnection;
    try {
      peer = new PeerConnection();
    } catch {
      this.setSnapshot({
        output: "mixboy",
        status: this.established ? "silent" : "waiting",
      });
      return;
    }
    this.peer = peer;
    for (const attachment of this.attachments) this.addAttachmentToPeer(attachment, peer);
    peer.onicecandidate = (event) => {
      if (this.peer !== peer) return;
      this.post({
        protocol: MIXBOY_AUDIO_PROTOCOL,
        type: "mixboy:ice",
        sessionId,
        sourceId: MIXBOY_SOURCE_ID,
        candidate: event.candidate ? serializedCandidate(event.candidate) : null,
      });
    };
    peer.onconnectionstatechange = () => this.handlePeerState(peer);
    peer.oniceconnectionstatechange = () => this.handlePeerState(peer);
    peer.onnegotiationneeded = () => { void this.negotiate(); };
    await this.negotiate();
  }

  private addAttachmentToPeer(
    attachment: OutputAttachment,
    peer: RTCPeerConnection,
  ): void {
    if (!attachment.track || attachment.sender) return;
    try {
      attachment.sender = peer.addTrack(
        attachment.track,
        attachment.capture?.stream ?? new MediaStream([attachment.track]),
      );
    } catch {
      attachment.sender = null;
    }
  }

  private async negotiate(): Promise<void> {
    const peer = this.peer;
    const binding = this.binding;
    if (!peer || !binding) return;
    if (this.negotiating || peer.signalingState !== "stable") {
      this.negotiationQueued = true;
      return;
    }

    this.negotiating = true;
    this.negotiationQueued = false;
    try {
      const offer = await peer.createOffer();
      if (this.peer !== peer || this.binding !== binding) return;
      await peer.setLocalDescription(offer);
      if (this.peer !== peer || this.binding !== binding) return;
      this.post({
        protocol: MIXBOY_AUDIO_PROTOCOL,
        type: "mixboy:offer",
        sessionId: binding.sessionId,
        sourceId: MIXBOY_SOURCE_ID,
        sourceName: MIXBOY_SOURCE_NAME,
        description: serializedDescription(peer.localDescription ?? offer),
      });
    } catch {
      if (this.peer === peer) this.handleEstablishedFailure();
    } finally {
      this.negotiating = false;
    }
  }

  private async acceptAnswer(description: RTCSessionDescriptionInit): Promise<void> {
    const peer = this.peer;
    if (!peer || description.type !== "answer") return;
    try {
      await peer.setRemoteDescription(description);
      if (this.peer !== peer) return;
      while (this.queuedRemoteCandidates.length) {
        await peer.addIceCandidate(this.queuedRemoteCandidates.shift() ?? null);
      }
      if (this.negotiationQueued) void this.negotiate();
    } catch {
      if (this.peer === peer) this.handleEstablishedFailure();
    }
  }

  private async acceptRemoteCandidate(candidate: RTCIceCandidateInit | null): Promise<void> {
    const peer = this.peer;
    if (!peer) return;
    if (!peer.remoteDescription) {
      this.queuedRemoteCandidates.push(candidate);
      return;
    }
    try {
      await peer.addIceCandidate(candidate);
    } catch {
      if (this.peer === peer) this.handleEstablishedFailure();
    }
  }

  private handlePeerState(peer: RTCPeerConnection): void {
    if (this.peer !== peer) return;
    const state = peer.connectionState;
    const iceState = peer.iceConnectionState;
    if (state === "connected" || iceState === "connected" || iceState === "completed") {
      this.established = true;
      for (const attachment of this.attachments) this.disconnectLocal(attachment);
      this.setSnapshot({ output: "mixboy", status: "connected" });
      return;
    }
    if (state === "failed" || state === "closed" || iceState === "failed" || iceState === "closed") {
      this.handleEstablishedFailure();
      return;
    }
    if (state === "disconnected" || iceState === "disconnected") {
      if (this.established) {
        for (const attachment of this.attachments) this.disconnectLocal(attachment);
        this.setSnapshot({ output: "mixboy", status: "silent" });
      }
    }
  }

  private handleEstablishedFailure(): void {
    const keepSilent = this.established;
    this.closePeer();
    if (keepSilent) {
      for (const attachment of this.attachments) this.disconnectLocal(attachment);
      this.setSnapshot({ output: "mixboy", status: "silent" });
    } else {
      for (const attachment of this.attachments) this.connectLocal(attachment);
      this.setSnapshot({ output: "mixboy", status: "waiting" });
    }
  }

  private post(message: MixboyEnvelope): void {
    const binding = this.binding;
    if (!binding) return;
    try {
      binding.target.postMessage(message, binding.origin);
    } catch {
      // A closed popup or removed iframe will surface through peer state too.
    }
  }

  private postDisconnect(reason: string): void {
    const binding = this.binding;
    if (!binding) return;
    this.post({
      protocol: MIXBOY_AUDIO_PROTOCOL,
      type: "mixboy:disconnect",
      sessionId: binding.sessionId,
      sourceId: MIXBOY_SOURCE_ID,
      reason,
    });
  }

  private closePeer(): void {
    const peer = this.peer;
    this.peer = null;
    this.negotiating = false;
    this.negotiationQueued = false;
    this.queuedRemoteCandidates.length = 0;
    for (const attachment of this.attachments) attachment.sender = null;
    if (!peer) return;
    peer.onicecandidate = null;
    peer.onconnectionstatechange = null;
    peer.oniceconnectionstatechange = null;
    peer.onnegotiationneeded = null;
    try {
      peer.close();
    } catch {
      // Already closed.
    }
  }
}

let defaultRouter: MixboyAudioRouter | null = null;

export function getMixboyAudioRouter(): MixboyAudioRouter {
  defaultRouter ??= new MixboyAudioRouter(window);
  return defaultRouter;
}

export function attachMixboyOutput(
  context: AudioContext,
  output: AudioNode,
): () => void {
  return getMixboyAudioRouter().attach(context, output);
}

export function resetMixboyAudioRouterForTests(): void {
  defaultRouter?.destroy();
  defaultRouter = null;
}
