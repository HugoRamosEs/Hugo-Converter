import type { ReactNode } from 'react'
import type { Source } from '@/lib/types'
import { BRAND_PATHS } from './brand-icon'
import { FileSheet } from './file-sheet'

const HILLS = 'M22 208v-34l44-44 34 34 48-56 70 74v18a8 8 0 0 1-8 8H30a8 8 0 0 1-8-8Z'
const PERSON = 'M120 98a26 26 0 1 1 0 52 26 26 0 0 1 0-52Zm0 60c32 0 52 20 54 50H66c2-30 22-50 54-50Z'
const WAVE = [30, 62, 96, 48, 118, 80, 40, 104, 66, 28].map((height, index) => ({ height, x: 22 + index * 20.4 }))
const LINES = [120, 196, 180, 196, 92].map((width, index) => ({ width, y: 84 + index * 22 }))

const Photo = ({ id }: Readonly<{ id: string }>) => (
  <>
    <clipPath id={id}>
      <rect x="22" y="84" width="196" height="124" rx="8" />
    </clipPath>
    <g clipPath={`url(#${id})`} fill="currentColor">
      <rect x="22" y="84" width="196" height="124" opacity="0.2" />
      <circle cx="66" cy="116" r="15" />
      <path d={HILLS} opacity="0.85" />
    </g>
  </>
)

const Frame = () => <rect x="23" y="85" width="194" height="122" rx="8" fill="none" stroke="currentColor" strokeWidth="2.5" strokeDasharray="7 7" opacity="0.55" />

/** Drawings of what each mode does. */
const ART = {
  photo: <Photo id="scene-photo" />,
  photoAfter: <Photo id="scene-photo-after" />,
  smaller: (
    <>
      <Frame />
      <g transform="translate(9.6 90.8) scale(0.5625)">
        <Photo id="scene-smaller" />
      </g>
    </>
  ),
  cropped: (
    <>
      <Frame />
      <clipPath id="scene-square">
        <rect x="84" y="84" width="124" height="124" />
      </clipPath>
      <g clipPath="url(#scene-square)">
        <Photo id="scene-cropped" />
      </g>
      <path d="M100 82H82v18m110-18h18v18m0 92v18h-18m-92 0H82v-18" fill="none" stroke="currentColor" strokeWidth="6" />
    </>
  ),
  person: (
    <g fill="currentColor">
      <rect x="22" y="84" width="196" height="124" rx="8" opacity="0.3" />
      <path d={PERSON} />
    </g>
  ),
  cutout: (
    <>
      <pattern id="scene-squares" width="28" height="28" patternUnits="userSpaceOnUse" x="22" y="84">
        <path d="M0 0h14v28h14V14H0Z" fill="currentColor" opacity="0.18" />
      </pattern>
      <rect x="22" y="84" width="196" height="124" rx="8" fill="url(#scene-squares)" />
      <path d={PERSON} fill="currentColor" />
    </>
  ),
  text: LINES.map(({ width, y }) => <rect key={y} x="22" y={y} width={width} height={y > 84 ? 9 : 14} rx="4" fill="currentColor" opacity={y > 84 ? 0.4 : 0.9} />),
  parts: (
    <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round">
      {[22, 92, 162].map((x) => (
        <path key={x} d={`M${x + 2} 110h32l20 20v62h-52Z`} />
      ))}
    </g>
  ),
  lock: (
    <>
      <path d="M92 138v-18a28 28 0 0 1 56 0v18" fill="none" stroke="currentColor" strokeWidth="12" />
      <rect x="74" y="134" width="92" height="72" rx="12" fill="currentColor" />
    </>
  ),
  video: (
    <g fill="currentColor">
      <rect x="22" y="84" width="196" height="124" rx="8" opacity="0.25" />
      <path d="M98 116v60a5 5 0 0 0 8 4l46-30a5 5 0 0 0 0-8l-46-30a5 5 0 0 0-8 4Z" />
    </g>
  ),
  wave: WAVE.map(({ height, x }) => <rect key={x} x={x} y={146 - height / 2} width="12" height={height} rx="6" fill="currentColor" />),
  youtube: <Brand source="youtube" />,
  soundcloud: <Brand source="soundcloud" />,
  spotify: <Brand source="spotify" />,
} satisfies Record<string, ReactNode>

function Brand({ source }: Readonly<{ source: Source }>) {
  return <path d={BRAND_PATHS[source]} fill="currentColor" transform="translate(22 84) scale(5.2)" />
}

export interface Side {
  label: string
  art: keyof typeof ART
}

/** A sheet that goes from one format to another when it appears, and back while files are dragged over it. */
export function Scene({ from, to }: Readonly<{ from: Side; to: Side }>) {
  return (
    <div className="scene max-md:h-52 max-md:items-start md:min-h-96 short:min-h-0">
      <div className="scene-sheet max-md:mt-8 short:w-36" aria-hidden="true">
        <FileSheet label={from.label} filled={false}>
          {ART[from.art]}
        </FileSheet>
        <FileSheet label={to.label} className="scene-after">
          {ART[to.art]}
        </FileSheet>
        <span className="scene-line" />
      </div>
    </div>
  )
}
