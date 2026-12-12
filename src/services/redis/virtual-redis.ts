export default class VirtualRedis {
  private storage = new Map<
    string,
    { value: string; expiresAt: number | null }
  >();
  private cleanupInterval: NodeJS.Timeout;

  constructor() {
    this.cleanupInterval = setInterval(
      () => this.backgroundCleanup(),
      10000,
    ).unref();
  }

  private isExpired(expiresAt: number | null): boolean {
    return expiresAt !== null && Date.now() > expiresAt;
  }

  private backgroundCleanup() {
    const now = Date.now();
    for (const [key, data] of this.storage.entries()) {
      if (data.expiresAt && now > data.expiresAt) {
        this.storage.delete(key);
      }
    }
  }

  async get(key: string): Promise<string | null> {
    const data = this.storage.get(key);
    if (!data) return null;

    if (this.isExpired(data.expiresAt)) {
      this.storage.delete(key);
      return null;
    }
    return data.value;
  }

  async set(
    key: string,
    value: string,
    mode?: "EX" | "PX",
    duration?: number | string,
    flag?: "NX" | "XX",
  ): Promise<"OK" | null> {
    const existedValue = this.storage.get(key);
    const exists = existedValue && !this.isExpired(existedValue.expiresAt);

    if (flag === "NX" && exists) return null;
    if (flag === "XX" && !exists) return null;

    let expiresAt: number | null = null;
    if (mode === "EX" && duration) {
      expiresAt = Date.now() + Number(duration) * 1000;
    } else if (mode === "PX" && duration) {
      expiresAt = Date.now() + Number(duration);
    }

    this.storage.set(key, { value, expiresAt });
    return "OK";
  }

  async del(key: string): Promise<number> {
    return this.storage.delete(key) ? 1 : 0;
  }

  async exists(key: string): Promise<number> {
    const data = this.storage.get(key);
    if (data && !this.isExpired(data.expiresAt)) {
      return 1;
    }
    if (data) this.storage.delete(key);
    return 0;
  }

  async quit(): Promise<"OK"> {
    clearInterval(this.cleanupInterval);
    return "OK";
  }
}
