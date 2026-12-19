import { BehaviorSubject } from 'rxjs';

export interface ShimActiveFile {
  path: string;
  content?: string;
  type?: 'file' | 'dir';
  projectKey?: string;
}

/**
 * Minimal stand-in for the app's projectManager singleton. The shared
 * diagram-processor only reads activeFile$.value?.path when exporting an
 * inline diagram SVG.
 */
export const projectManager = {
  activeFile$: new BehaviorSubject<ShimActiveFile | null>({ path: '' })
};

export function setShimActiveFile(file: ShimActiveFile | null): void {
  projectManager.activeFile$.next(file);
}
