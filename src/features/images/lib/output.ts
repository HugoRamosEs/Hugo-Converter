import { baseName } from '../../../lib/format.ts'
import type { Size } from './edits.ts'

export const FORMATS = ['png', 'jpg', 'jpeg', 'webp', 'avif', 'ico', 'bmp'] as const
export type ImageFormat = (typeof FORMATS)[number]

export const QUALITIES = ['best', 'balanced', 'small'] as const
export type Quality = (typeof QUALITIES)[number]

export interface Settings {
  format: ImageFormat
  quality: Quality
  resize: 'original' | 'percent' | 'pixels'
  percent: number
  /** With the proportion locked only one side is set, and the other follows it. */
  width?: number
  height?: number
  keepRatio: boolean
}

export const DEFAULT_SETTINGS: Settings = { format: 'png', quality: 'best', resize: 'original', percent: 50, keepRatio: true }

/** Largest side that every encoder accepts. */
export const MAX_SIDE = 16_383
const ICON_SIZES = [16, 24, 32, 48, 64, 128, 256]

export const MIME: Record<ImageFormat, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
  ico: 'image/x-icon',
  bmp: 'image/bmp',
}

export const labelOf = (format: ImageFormat): string => (format === 'webp' ? 'WebP' : format.toUpperCase())

/** Formats that lose detail to save space, so their quality can be chosen. */
export const isLossy = (format: ImageFormat): boolean => ['jpg', 'jpeg', 'webp', 'avif'].includes(format)

/** True when the file will have the same pixels as the picture. A JPG only can when it comes from another JPG. */
export const isLossless = ({ format, quality }: Settings): boolean => quality === 'best' && ['webp', 'avif'].includes(format)

export const hasTransparency = (format: ImageFormat): boolean => !['jpg', 'jpeg', 'bmp'].includes(format)

const side = (value: number): number => Math.min(Math.max(Math.round(value), 1), MAX_SIDE)

/** Size asked for in the settings, for a picture that measures `size` after its edits. */
export function targetSize(size: Size, { resize, percent, width, height }: Settings): Size {
  if (resize === 'percent') return { width: side((size.width * percent) / 100), height: side((size.height * percent) / 100) }
  if (resize === 'original' || (!width && !height)) return size
  return {
    width: side(width || (height! * size.width) / size.height),
    height: side(height || (width! * size.height) / size.width),
  }
}

/** Sizes stored in an icon. It never holds a size larger than the picture. */
export function iconSizes({ width, height }: Size): number[] {
  const sizes = ICON_SIZES.filter((size) => size <= Math.max(width, height))
  return sizes.length ? sizes : [ICON_SIZES[0]!]
}

export const outputName = (name: string, format: ImageFormat): string => `${baseName(name) || 'image'}.${format}`
