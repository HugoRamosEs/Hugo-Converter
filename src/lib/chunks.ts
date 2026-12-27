const MB = 1024 ** 2

/** Largest piece the relay accepts in one request. */
export const MAX_CHUNK = 8 * MB

/** Small files use small pieces, so several download at once. Large ones save requests. */
export const chunkSizeOf = (size: number): number => (size <= 32 * MB ? 2 * MB : MAX_CHUNK)
