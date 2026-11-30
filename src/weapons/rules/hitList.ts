/** Fixed-capacity set of numeric ids; allocates only when created. */
export interface HitList {
  /** True if `id` was added since the last clear. */
  has(id: number): boolean;
  /** Adds `id`. RangeError when the list is full. */
  add(id: number): void;
  /** True when no more ids fit. */
  isFull(): boolean;
  /** Forgets every id. */
  clear(): void;
}

/** Creates a list holding up to `capacity` ids. RangeError unless an integer >= 1. */
export function createHitList(capacity: number): HitList {
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new RangeError(`Invalid hit list capacity: ${capacity}`);
  }
  const ids = new Array<number>(capacity).fill(0);
  let size = 0;
  return {
    has(id: number): boolean {
      for (let i = 0; i < size; i++) {
        if (ids[i] === id) return true;
      }
      return false;
    },
    add(id: number): void {
      if (size >= capacity) throw new RangeError('Hit list is full');
      ids[size] = id;
      size++;
    },
    isFull(): boolean {
      return size >= capacity;
    },
    clear(): void {
      size = 0;
    },
  };
}
