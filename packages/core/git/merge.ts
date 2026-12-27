import type { GitConflictBlock, GitConflictData } from './types';
import { computeLineDiff, splitLines } from './diff';

interface HunkRegion {
  baseStart: number;
  baseEnd: number;
  lines: string[];
}

function extractChangedRegions(baseLines: string[], sideLines: string[]): HunkRegion[] {
  const ops = computeLineDiff(baseLines, sideLines);
  const regions: HunkRegion[] = [];

  let i = 0;
  let baseCursor = 0;
  while (i < ops.length) {
    if (ops[i].kind === 'ctx') {
      baseCursor++;
      i++;
      continue;
    }
    const baseStart = baseCursor;
    const replacement: string[] = [];
    while (i < ops.length && ops[i].kind !== 'ctx') {
      if (ops[i].kind === 'del') {
        baseCursor++;
      } else {
        replacement.push(ops[i].content);
      }
      i++;
    }
    regions.push({ baseStart, baseEnd: baseCursor, lines: replacement });
  }
  return regions;
}

function arraysEqual(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

export interface ThreeWayMergeResult {
  mergedText: string;
  hasConflicts: boolean;
  blocks: GitConflictBlock[];
  segments: GitConflictData['segments'];
}

/**
 * Performs a clean line-level 3-way merge using the common ancestor `baseText`.
 * Produces both auto-merged text (with standard conflict markers on overlaps)
 * and structured `blocks` + `segments` powering Spectre's 3-pane merge UI.
 */
export function computeThreeWayMerge(
  baseText: string,
  oursText: string,
  theirsText: string
): ThreeWayMergeResult {
  const baseLines = splitLines(baseText);
  const oursLines = splitLines(oursText);
  const theirsLines = splitLines(theirsText);

  const oursRegions = extractChangedRegions(baseLines, oursLines);
  const theirsRegions = extractChangedRegions(baseLines, theirsLines);

  const segments: GitConflictData['segments'] = [];
  const blocks: GitConflictBlock[] = [];
  const mergedLines: string[] = [];

  const pushCommon = (lines: string[]) => {
    if (lines.length === 0) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === 'common') {
      prev.lines.push(...lines);
    } else {
      segments.push({ kind: 'common', lines: [...lines] });
    }
    mergedLines.push(...lines);
  };

  let oi = 0;
  let ti = 0;
  let baseCursor = 0;
  let oursOffset = 0;
  let theirsOffset = 0;
  let conflictIdx = 0;

  while (oi < oursRegions.length || ti < theirsRegions.length) {
    const o = oursRegions[oi];
    const t = theirsRegions[ti];

    const nextStart = Math.min(
      o ? o.baseStart : Infinity,
      t ? t.baseStart : Infinity
    );
    if (nextStart > baseCursor) {
      const common = baseLines.slice(baseCursor, nextStart);
      pushCommon(common);
      baseCursor = nextStart;
    }

    // Only ours changed here (no overlap with theirs)
    if (o && (!t || o.baseEnd < t.baseStart || (o.baseEnd === t.baseStart && o.baseStart < t.baseStart))) {
      pushCommon(o.lines);
      oursOffset += o.lines.length - (o.baseEnd - o.baseStart);
      baseCursor = o.baseEnd;
      oi++;
      continue;
    }

    // Only theirs changed here (no overlap with ours)
    if (t && (!o || t.baseEnd < o.baseStart || (t.baseEnd === o.baseStart && t.baseStart < o.baseStart))) {
      pushCommon(t.lines);
      theirsOffset += t.lines.length - (t.baseEnd - t.baseStart);
      baseCursor = t.baseEnd;
      ti++;
      continue;
    }

    // Overlapping region — expand cluster across any chained overlaps.
    let clusterStart = Math.min(o!.baseStart, t!.baseStart);
    let clusterEnd = Math.max(o!.baseEnd, t!.baseEnd);
    const oGroup: HunkRegion[] = [];
    const tGroup: HunkRegion[] = [];

    while (true) {
      let advanced = false;
      while (oi < oursRegions.length && oursRegions[oi].baseStart <= clusterEnd) {
        oGroup.push(oursRegions[oi]);
        clusterEnd = Math.max(clusterEnd, oursRegions[oi].baseEnd);
        oi++;
        advanced = true;
      }
      while (ti < theirsRegions.length && theirsRegions[ti].baseStart <= clusterEnd) {
        tGroup.push(theirsRegions[ti]);
        clusterEnd = Math.max(clusterEnd, theirsRegions[ti].baseEnd);
        ti++;
        advanced = true;
      }
      if (!advanced) break;
    }

    const rebuildSide = (group: HunkRegion[]): string[] => {
      const out: string[] = [];
      let pos = clusterStart;
      for (const r of group) {
        if (r.baseStart > pos) out.push(...baseLines.slice(pos, r.baseStart));
        out.push(...r.lines);
        pos = r.baseEnd;
      }
      if (clusterEnd > pos) out.push(...baseLines.slice(pos, clusterEnd));
      return out;
    };

    const baseSlice = baseLines.slice(clusterStart, clusterEnd);
    const oursSlice = rebuildSide(oGroup);
    const theirsSlice = rebuildSide(tGroup);

    const oursLineStart = clusterStart + oursOffset + 1;
    const theirsLineStart = clusterStart + theirsOffset + 1;
    oursOffset += oursSlice.length - baseSlice.length;
    theirsOffset += theirsSlice.length - baseSlice.length;
    baseCursor = clusterEnd;

    if (arraysEqual(oursSlice, theirsSlice)) {
      pushCommon(oursSlice);
      continue;
    }

    const blockId = `cf-${conflictIdx++}`;
    const block: GitConflictBlock = {
      id: blockId,
      title: `Conflict ${conflictIdx} (line ${oursLineStart})`,
      baseLines: baseSlice,
      oursStart: oursLineStart,
      oursLines: oursSlice,
      theirsStart: theirsLineStart,
      theirsLines: theirsSlice,
      pickOrder: [],
      manualText: null
    };
    blocks.push(block);
    segments.push({ kind: 'conflict', blockId });

    mergedLines.push(
      '<<<<<<< HEAD',
      ...oursSlice,
      '=======',
      ...theirsSlice,
      '>>>>>>> MERGE_HEAD'
    );
  }

  if (baseCursor < baseLines.length) {
    pushCommon(baseLines.slice(baseCursor));
  }

  return {
    mergedText: mergedLines.length > 0 ? `${mergedLines.join('\n')}\n` : '',
    hasConflicts: blocks.length > 0,
    blocks,
    segments
  };
}

export function isConflictBlockResolved(block: GitConflictBlock): boolean {
  return block.manualText !== null || block.pickOrder.length > 0;
}

export function getConflictBlockOutputLines(block: GitConflictBlock): string[] {
  if (block.manualText !== null) {
    return splitLines(block.manualText);
  }
  const out: string[] = [];
  for (const side of block.pickOrder) {
    if (side === 'A') out.push(...block.oursLines);
    else if (side === 'B') out.push(...block.theirsLines);
  }
  return out;
}

/**
 * Assembles the final merged file text from structured 3-pane merge segments and
 * each block's order-preserving `pickOrder` (or manual edit text).
 */
export function assembleMergedOutput(data: GitConflictData): string {
  const byId = new Map(data.blocks.map((b) => [b.id, b]));
  const lines: string[] = [];
  for (const seg of data.segments) {
    if (seg.kind === 'common') {
      lines.push(...seg.lines);
    } else {
      const block = byId.get(seg.blockId);
      if (!block) continue;
      if (!isConflictBlockResolved(block)) {
        lines.push('<<<<<<< HEAD', ...block.oursLines, '=======', ...block.theirsLines, '>>>>>>> MERGE_HEAD');
      } else {
        lines.push(...getConflictBlockOutputLines(block));
      }
    }
  }
  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}
