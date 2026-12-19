export interface VsCodeApi<TState = unknown> {
  postMessage(message: unknown): void;
  getState(): TState | undefined;
  setState(state: TState): void;
}

interface PendingRequest {
  resolve: (value: HostResponse) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export interface HostResponse {
  requestId?: string;
  ok?: boolean;
  error?: string;
  [key: string]: unknown;
}

let api: VsCodeApi | undefined;
let nextRequestId = 1;
const pendingRequests = new Map<string, PendingRequest>();

export function setVsCodeApi(next: VsCodeApi): void {
  api = next;
}

export function postToHost(message: Record<string, unknown>): void {
  if (!api) {
    console.warn('[Spectre] VS Code API is not initialised yet.');
    return;
  }
  api.postMessage(message);
}

export function requestHost<T extends HostResponse = HostResponse>(
  type: string,
  payload: Record<string, unknown> = {},
  timeoutMs = 30000
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const requestId = `req-${nextRequestId++}`;
    const timer = setTimeout(() => {
      pendingRequests.delete(requestId);
      reject(new Error(`Host request timed out: ${type}`));
    }, timeoutMs);
    pendingRequests.set(requestId, {
      resolve: (value) => resolve(value as T),
      reject,
      timer
    });
    postToHost({ type, requestId, ...payload });
  });
}

export function resolveHostRequest(message: HostResponse): void {
  if (!message || typeof message.requestId !== 'string') return;
  const request = pendingRequests.get(message.requestId);
  if (!request) return;
  pendingRequests.delete(message.requestId);
  clearTimeout(request.timer);
  if (message.ok === false) {
    request.reject(new Error(message.error || 'Host request failed.'));
  } else {
    request.resolve(message);
  }
}
