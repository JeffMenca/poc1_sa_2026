/**
 * Node 22+ ships an experimental global `localStorage` that requires
 * `--localstorage-file`. jsdom's own in-memory implementation gets shadowed by
 * it once vitest copies window properties onto the global object, so it's
 * replaced here with a plain in-memory Storage before any test runs.
 */
class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

const storage = new MemoryStorage();
Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
Object.defineProperty(window, 'localStorage', { value: storage, configurable: true, writable: true });
