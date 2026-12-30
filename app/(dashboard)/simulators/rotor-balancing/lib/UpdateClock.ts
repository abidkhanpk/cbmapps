// Port of BalSim$UpdateClockClass (decompiled BalSim$UpdateClockClass.java):
// elapsed-time clock with simulated job-time additions. addTime() queues
// seconds that the 50 ms timer folds into AddedTime 13 s at a time, while
// getElapsedTime() already counts the full queued amount.
import { twoZerosFormat } from "./DecimalFormat";

export class UpdateClock {
  private StartTime: number;
  private ElapsedTime = 0;
  private AddedTime = 0;
  private TimeToAdd = 0;
  private StartedFlag = false;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private setClockLabel: (text: string) => void) {
    this.StartTime = Date.now();
  }

  isRunning(): boolean {
    return this.StartedFlag;
  }

  start(): void {
    this.StartTime = Date.now();
    this.AddedTime = 0;
    this.TimeToAdd = 0;
    this.StartedFlag = true;
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.actionPerformed(), 50);
  }

  stop(): void {
    this.StartedFlag = false;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private format(elapsed: number): string {
    return (
      twoZerosFormat(Math.trunc(elapsed / 3600)) +
      "h " +
      twoZerosFormat(Math.trunc(elapsed / 60) % 60) +
      "m " +
      twoZerosFormat(elapsed % 60) +
      "s"
    );
  }

  getElapsedTime(): string {
    if (!this.StartedFlag) {
      this.ElapsedTime = 0;
    } else {
      this.ElapsedTime =
        Math.trunc((Date.now() - this.StartTime) / 1000) +
        this.AddedTime +
        this.TimeToAdd;
    }
    return this.format(this.ElapsedTime);
  }

  addTime(sec: number): void {
    this.TimeToAdd += sec;
  }

  // UpdateClockClass.actionPerformed (50 ms Swing Timer)
  private actionPerformed(): void {
    if (this.TimeToAdd > 13) {
      this.TimeToAdd -= 13;
      this.AddedTime += 13;
    }
    this.ElapsedTime =
      Math.trunc((Date.now() - this.StartTime) / 1000) + this.AddedTime;
    this.setClockLabel(this.format(this.ElapsedTime));
  }
}
