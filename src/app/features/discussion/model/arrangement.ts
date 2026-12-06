import type { Guide, GuideBlock, Transcript } from './study.model';

/** A guide block placed on the timeline (seconds). */
export interface PlacedBlock {
  code: string;
  title: string;
  tone: number;
  start: number;
  end: number;
  /** Planned length from the guide. */
  minutes: number;
  /** True when every question of the block is done. */
  done: boolean;
  /**
   * True while the discussion has not reached the block. It takes no time on the timeline
   * (start = end): its planned minutes are only a rough guess, and laid out they would squeeze
   * what really happened.
   */
  planned: boolean;
}

/**
 * Where the guide's blocks sit on the timeline. A reached block starts where the moderator opened
 * its first question and ends where the next reached block starts (or the discussion's end).
 * Blocks not reached yet follow in guide order without a duration, all at the end of the last
 * reached block (0:00 before the discussion): the timeline shows them as letters only.
 */
export function arrangeBlocks(guide: Guide | null, transcript: Transcript): PlacedBlock[] {
  if (!guide) return [];
  const blockOf = new Map(guide.blocks.flatMap((b) => b.questions.map((q) => [q.key, b.code])));
  const reachedAt = new Map<string, number>();
  for (const badge of transcript.badges) {
    const code = blockOf.get(badge.questionKey);
    if (code && !reachedAt.has(code)) reachedAt.set(code, badge.start);
  }

  const reached = guide.blocks
    .filter((b) => reachedAt.has(b.code))
    .sort((a, b) => reachedAt.get(a.code)! - reachedAt.get(b.code)!);
  const placed: PlacedBlock[] = reached.map((block, i) => {
    const start = reachedAt.get(block.code)!;
    const next = reached[i + 1];
    const end = next ? reachedAt.get(next.code)! : Math.max(transcript.duration, start + 1);
    return { ...describe(block, transcript), start, end, planned: false };
  });

  const time = placed.at(-1)?.end ?? 0;
  for (const block of guide.blocks) {
    if (reachedAt.has(block.code)) continue;
    placed.push({ ...describe(block, transcript), start: time, end: time, planned: true });
  }
  return placed;
}

function describe(block: GuideBlock, transcript: Transcript) {
  return {
    code: block.code,
    title: block.title,
    tone: block.tone,
    minutes: block.minutes,
    done: block.questions.length > 0 && block.questions.every((q) => transcript.done.has(q.key)),
  };
}

/** The block the discussion is in at `time`: the last reached one that started, if any. */
export function blockAt(blocks: PlacedBlock[], time: number): PlacedBlock | undefined {
  let found: PlacedBlock | undefined;
  for (const block of blocks) {
    if (!block.planned && block.start <= time && (!found || block.start >= found.start)) found = block;
  }
  return found;
}
