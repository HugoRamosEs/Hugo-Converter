import type { Edits, Size } from './edits.ts'
import type { Settings } from './output.ts'

/** Reads a new picture. The answer holds a small copy for the screen. */
export interface OpenTask {
  type: 'open'
  file: Blob
}
export interface Opened {
  /** The picture in a format every browser can read again. */
  source: Blob
  size: Size
  preview: Blob
}

export interface ConvertTask {
  type: 'convert'
  source: Blob
  /** Original file, returned as it is when the result would not be better. */
  original: File
  edits: Edits
  mask?: Uint8Array<ArrayBuffer>
  settings: Settings
}
export interface Converted {
  file: Blob
}

export type ImageTask = OpenTask | ConvertTask
export type ImageResult = Opened | Converted

/** Finds the subject of a picture. With no picture, it only gets ready. */
export interface CutoutTask {
  picture?: { source: Blob; preview: Blob }
  /** Phones use the smaller model, which needs less memory. */
  gpu: boolean
}
export interface Cutout {
  mask: Uint8Array<ArrayBuffer>
  /** The small copy without its background. */
  preview: Blob
}
