import type { GitExecResult, GitTransportOptions } from '../../../../packages/core/git/types';
import type { GitCliTransport } from '../../../../packages/state/git/git-provider';
import { CliGitProvider } from '../../../../packages/state/git/cli-git-provider';
import { postToHost } from './bridge';

type PendingResolver = (payload: unknown) => void;
const pending = new Map<string, PendingResolver>();
let reqSeq = 0;

function nextId(): string {
  return `git-${++reqSeq}-${Date.now()}`;
}

export function handleVsCodeGitMessage(message: Record<string, unknown>): boolean {
  const type = message.type;
  const id = typeof message.requestId === 'string' ? message.requestId : null;
  if (!id || !pending.has(id)) return false;

  if (type === 'git-exec-result') {
    const resolve = pending.get(id)!;
    pending.delete(id);
    resolve(message.result);
    return true;
  }
  if (type === 'git-read-file-result') {
    const resolve = pending.get(id)!;
    pending.delete(id);
    resolve(message.content ?? null);
    return true;
  }
  if (type === 'git-write-file-result') {
    const resolve = pending.get(id)!;
    pending.delete(id);
    resolve(Boolean(message.ok));
    return true;
  }
  if (type === 'git-delete-file-result') {
    const resolve = pending.get(id)!;
    pending.delete(id);
    resolve(Boolean(message.ok));
    return true;
  }
  return false;
}

class VsCodeGitTransport implements GitCliTransport {
  async exec(_cwd: string, args: string[], opts: GitTransportOptions = {}): Promise<GitExecResult> {
    const requestId = nextId();
    return new Promise<GitExecResult>((resolve) => {
      pending.set(requestId, (payload) => {
        resolve(
          (payload as GitExecResult) || {
            stdout: '',
            stderr: 'Empty response from VS Code Git host.',
            exitCode: 1,
            durationMs: 0
          }
        );
      });
      postToHost({
        type: 'git-exec',
        requestId,
        args,
        stdin: opts.stdin,
        optionalLocks: Boolean(opts.optionalLocks)
      });
    });
  }

  async openNativeTerminal(): Promise<void> {
    postToHost({ type: 'git-open-terminal' });
  }
}

export function createVsCodeGitProvider(cwd: string): CliGitProvider {
  return new CliGitProvider(new VsCodeGitTransport(), cwd, {
    readText: async (relPath) => {
      const requestId = nextId();
      return new Promise<string | null>((resolve) => {
        pending.set(requestId, (val) => resolve(typeof val === 'string' ? val : null));
        postToHost({ type: 'git-read-file', requestId, path: relPath });
      });
    },
    writeText: async (relPath, content) => {
      const requestId = nextId();
      await new Promise<boolean>((resolve) => {
        pending.set(requestId, (val) => resolve(Boolean(val)));
        postToHost({ type: 'git-write-file', requestId, path: relPath, content });
      });
    },
    deletePath: async (relPath) => {
      const requestId = nextId();
      await new Promise<boolean>((resolve) => {
        pending.set(requestId, (val) => resolve(Boolean(val)));
        postToHost({ type: 'git-delete-file', requestId, path: relPath });
      });
    }
  });
}
