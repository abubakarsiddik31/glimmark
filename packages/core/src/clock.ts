import type { GlimmarkDoc } from "./types";

/** A device clock this far ahead of ours is treated as wrong and does not move ours forward. */
const MAX_DRIFT_MS = 24 * 60 * 60 * 1000;

/**
 * Timestamps for edits that stay ordered even when device clocks disagree.
 *
 * Merging keeps the newest edit of each highlight, so a phone whose clock runs an hour slow would
 * lose to an older edit from a PC. This clock never hands out a time that is not later than every
 * edit it has seen (from this device or merged in from another), so an edit made after you saw the
 * other device's change always wins, whatever the clocks say.
 */
export class CausalClock {
  private last = 0;

  constructor(private readonly wall: () => number = Date.now) {}

  /** The timestamp for a new edit: the wall clock, but always later than anything seen so far. */
  tick(): number {
    this.last = Math.max(this.wall(), this.last + 1);
    return this.last;
  }

  /** Note a time from another device. Wildly future times are ignored. */
  observe(time: number): void {
    if (Number.isFinite(time) && time <= this.wall() + MAX_DRIFT_MS && time > this.last) {
      this.last = time;
    }
  }

  /** Note every edit time in a document. */
  observeDoc(doc: GlimmarkDoc): void {
    for (const a of Object.values(doc.annotations)) this.observe(a.updatedAt);
    for (const b of Object.values(doc.bookmarks)) this.observe(b.updatedAt);
    if (doc.readingPosition) this.observe(doc.readingPosition.updatedAt);
  }
}
