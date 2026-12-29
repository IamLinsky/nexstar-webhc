// One-at-a-time queue for mount operations, where STOP jumps the queue.
// Every operation awaits its own bus request before the next starts, so the bus never holds
// more than one waiting request: a STOP waits at most for the one in flight.
import { Cancelled } from './types';

type Job = { fn: () => Promise<unknown>; resolve: (v: any) => void; reject: (e: unknown) => void };

export class Lane {
  private jobs: Job[] = [];
  private running = false;

  run<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.jobs.push({ fn, resolve, reject });
      this.pump();
    });
  }

  /** Cancel everything waiting and run `fn` next. */
  urgent<T>(fn: () => Promise<T>): Promise<T> {
    for (const j of this.jobs.splice(0)) j.reject(new Cancelled());
    return new Promise<T>((resolve, reject) => {
      this.jobs.unshift({ fn, resolve, reject });
      this.pump();
    });
  }

  cancelAll() {
    for (const j of this.jobs.splice(0)) j.reject(new Cancelled());
  }

  private async pump() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.jobs.length) {
        const j = this.jobs.shift()!;
        try {
          j.resolve(await j.fn());
        } catch (e) {
          j.reject(e);
        }
      }
    } finally {
      this.running = false;
    }
  }
}
