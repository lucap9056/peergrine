import type { ConnectionCodeDetail } from "#/types/connection";
import EventDispatcher from "#/utils/event-dispatcher";

type EventDefinitions = {
  DurationUpdated: { detail: { duration: number } };
  Expired: { detail: undefined };
};

export type ConnectionCodeEvent<T extends keyof EventDefinitions> =
  EventDefinitions[T];

export default class ConnectionCode extends EventDispatcher<EventDefinitions> {
  private static readonly getDuration = (exp: number): number => {
    return exp - Math.floor(Date.now() / 1000);
  };

  private _code: string;
  private _duration: number;
  private timer: NodeJS.Timeout;

  constructor({ code, exp }: ConnectionCodeDetail) {
    super();
    this._code = code;
    this._duration = ConnectionCode.getDuration(exp);

    this.timer = setInterval(() => {
      const duration = ConnectionCode.getDuration(exp);
      this._duration = duration;
      this.emit("DurationUpdated", { detail: { duration } });

      if (duration <= 0) {
        this.emit("Expired", { detail: undefined });
        clearInterval(this.timer);
      }
    }, 1000);
  }

  public get code(): string {
    return this._code;
  }

  public get duration(): number {
    return this._duration;
  }

  public remove() {
    clearInterval(this.timer);
    if (this._duration > 0) {
      this.emit("Expired", { detail: undefined });
    }
  }
}
