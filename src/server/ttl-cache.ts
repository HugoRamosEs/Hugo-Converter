/** Small time-limited cache that also shares requests in flight. */
export class TtlCache<T> {
  readonly #entries = new Map<string, { value: Promise<T>; expires: number }>()
  readonly #ttl: number
  readonly #max: number

  constructor(ttl: number, max = 200) {
    this.#ttl = ttl
    this.#max = max
  }

  get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.#entries.get(key)
    if (hit && hit.expires > Date.now()) return hit.value

    const value = load()
    this.#entries.delete(key)
    this.#entries.set(key, { value, expires: Date.now() + this.#ttl })
    if (this.#entries.size > this.#max) this.#entries.delete(this.#entries.keys().next().value!)
    // Failures are never cached, so the next call tries again.
    value.catch(() => this.delete(key, value))
    return value
  }

  /** Forgets a key. With a value, only if it is still the stored one. */
  delete(key: string, value?: Promise<T>): void {
    if (!value || this.#entries.get(key)?.value === value) this.#entries.delete(key)
  }
}
