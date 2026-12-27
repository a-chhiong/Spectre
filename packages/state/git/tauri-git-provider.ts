import type { GitExecResult, GitTransportOptions } from '../../core/git/types';
import type { GitCliTransport } from './git-provider';
import { CliGitProvider, type FileOpsHook } from './cli-git-provider';

interface TauriGitExecResponse {
  stdout: string;
  stderr: string;
  exit_code: number;
  duration_ms: number;
}

export class TauriGitTransport implements GitCliTransport {
  async exec(cwd: string, args: string[], opts: GitTransportOptions = {}): Promise<GitExecResult> {
    const { invoke } = await import('@tauri-apps/api/core');
    const res = await invoke<TauriGitExecResponse>('git_exec', {
      cwd,
      args,
      stdin: opts.stdin ?? null,
      optionalLocks: Boolean(opts.optionalLocks)
    });
    return {
      stdout: res.stdout,
      stderr: res.stderr,
      exitCode: res.exit_code,
      durationMs: res.duration_ms
    };
  }

  async openNativeTerminal(cwd: string): Promise<void> {
    const { invoke } = await import('@tauri-apps/api/core');
    await invoke('open_native_terminal', { cwd });
  }
}

export function createTauriGitProvider(cwd: string, fileOps?: FileOpsHook): CliGitProvider {
  return new CliGitProvider(new TauriGitTransport(), cwd, fileOps);
}
