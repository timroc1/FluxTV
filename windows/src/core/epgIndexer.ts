import { EpgProgram } from './types';

function firstIndexEndingAfter(sortedPrograms: EpgProgram[], thresholdMs: number): number {
  let lo = 0;
  let hi = sortedPrograms.length;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (sortedPrograms[mid].endTimeEpochMs <= thresholdMs) {
      lo = mid + 1;
    } else {
      hi = mid;
    }
  }
  return lo;
}

export function pruneProgramsWindow(programs: EpgProgram[], nowMs = Date.now()): EpgProgram[] {
  const minEnd = nowMs - 2 * 3_600_000;
  const maxStart = nowMs + 24 * 3_600_000;
  return programs.filter((p) => p.endTimeEpochMs > minEnd && p.startTimeEpochMs < maxStart);
}

export function buildEpgIndex(programs: EpgProgram[]): Map<string, EpgProgram[]> {
  const index = new Map<string, EpgProgram[]>();
  for (const prog of programs) {
    let list = index.get(prog.epgChannelId);
    if (!list) {
      list = [];
      index.set(prog.epgChannelId, list);
    }
    list.push(prog);
  }
  for (const list of index.values()) {
    if (list.length > 1) {
      list.sort((a, b) => a.startTimeEpochMs - b.startTimeEpochMs);
    }
  }
  return index;
}

export function findCurrentAndNext(
  sortedPrograms: EpgProgram[],
  nowMs: number
): [EpgProgram | null, EpgProgram | null] {
  if (!sortedPrograms.length) return [null, null];
  const idx = firstIndexEndingAfter(sortedPrograms, nowMs);
  if (idx >= sortedPrograms.length) return [null, null];

  const candidate = sortedPrograms[idx];
  if (candidate.startTimeEpochMs <= nowMs && nowMs < candidate.endTimeEpochMs) {
    return [candidate, sortedPrograms[idx + 1] ?? null];
  }
  return [null, candidate];
}

export function sliceEpgWindow(
  sortedPrograms: EpgProgram[],
  windowStartMs: number,
  windowEndMs: number
): EpgProgram[] {
  if (!sortedPrograms.length || windowEndMs <= windowStartMs) return [];
  const firstIdx = firstIndexEndingAfter(sortedPrograms, windowStartMs);
  if (firstIdx >= sortedPrograms.length) return [];

  const result: EpgProgram[] = [];
  for (let i = firstIdx; i < sortedPrograms.length; i++) {
    const p = sortedPrograms[i];
    if (p.startTimeEpochMs >= windowEndMs) break;
    result.push(p);
  }
  return result;
}

export function programProgressAt(prog: EpgProgram, nowMs: number): number {
  const duration = Math.max(1, prog.endTimeEpochMs - prog.startTimeEpochMs);
  return Math.max(0, Math.min(1, (nowMs - prog.startTimeEpochMs) / duration));
}

export function programRemainingMinAt(prog: EpgProgram, nowMs: number): number {
  const rem = Math.max(0, prog.endTimeEpochMs - nowMs);
  return Math.ceil(rem / 60_000);
}
