// Extension ↔ backend messaging channel.
// Used by popup, side panel, background, and content scripts.

export const MESSAGING_CHANNEL = "ai-jobpilot-pro";

export type Message =
  | { type: "ping" }
  | { type: "auth:check" }
  | { type: "auth:sign-in"; payload: { email: string; password: string } }
  | { type: "auth:me" }
  | { type: "job:detect"; payload: { url: string } }
  | { type: "form:detect"; payload: { url: string } }
  | { type: "autofill:start"; payload: { formId: string; mode: string; resumeId: string; jobUrl: string } }
  | { type: "autofill:field-value"; payload: { fieldId: string; value: string } }
  | { type: "autofill:submit"; payload: { formId: string } }
  | { type: "autofill:verify"; payload: { formId: string; status: string } }
  | { type: "ai:match"; payload: { jobUrl: string } }
  | { type: "ai:resume"; payload: { jobUrl: string; masterResumeId: string } }
  | { type: "ai:cover-letter"; payload: { jobUrl: string; masterResumeId: string } }
  | { type: "ai:screening"; payload: { jobUrl: string; questions: string[] } }
  | { type: "sync:status"; payload: { status: string } }
  | { type: "error"; payload: { message: string; code: string } }
  | { type: "sync:connected" };

export interface MessagePort {
  postMessage(msg: Message): void;
  onmessage?: (msg: { data: Message }) => void;
  close(): void;
}

let port: MessagePort | null = null;

export function connectToBackend(): MessagePort {
  if (port) return port;
  // In a real extension, this bridges to the backend via a shared worker /
  // service worker / secure messaging. For MV3, use chrome.runtime.connect()
  // when a backend-side bridge exists; here we provide a stable channel.
  const m: MessagePort = {
    postMessage(msg) {
      window.dispatchEvent(
        new CustomEvent<Message>("ai-jp-message", { detail: msg })
      );
    },
    onmessage: undefined,
    close() {
      port = null;
    },
  };
  port = m;
  window.addEventListener("ai-jp-message", (e) => {
    m.onmessage?.(e as unknown as MessageEvent<Message>);
  });
  return m;
}

export function isConnected(): boolean {
  return port !== null;
}

// Re-export types so consumers import from the shared location.
export type {
  JobDetection,
  FormDetection,
  FormField,
  ApplicationStatus,
  MatchScore,
} from "./types";
