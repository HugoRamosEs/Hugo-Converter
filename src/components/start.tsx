import type { ReactNode } from 'react'
import { Scene, type Side } from './scene'

interface Props {
  /** Tabs on top of the card. Without them their place stays empty, so the card is in the same spot in every tool. */
  tabs?: ReactNode
  heading: ReactNode
  about: ReactNode
  /** What the drawing shows before and after. */
  scene: { from: Side; to: Side }
  /** Button over the drawing. */
  control?: ReactNode
  dragging?: boolean
  /** Small text under the card. */
  note: ReactNode
  /** What starts the work: a button or a field. */
  children: ReactNode
}

/** First screen of every tool. */
export function Start({ tabs, heading, about, scene, control, dragging, note, children }: Readonly<Props>) {
  return (
    <div className="mx-auto my-auto w-full max-w-6xl px-3 py-6 sm:px-6 md:py-4 short:pt-3 short:pb-10">
      <div className="md:min-h-12 short:min-h-0">{tabs}</div>
      <div data-dragging={dragging || undefined} className="start-card md:min-h-[min(40.5rem,100dvh-11.3rem)] md:grid-cols-[1.2fr_1fr] lg:min-h-[min(34.25rem,100dvh-11.3rem)] short:min-h-0">
        <div className="flex min-w-0 flex-col justify-center px-5 py-6 sm:px-10 md:py-[clamp(1.25rem,3.5dvh,2rem)] xl:px-16 short:py-6">
          <h1 className="text-[min(2rem,8.2vw)] leading-[1.08] font-extrabold tracking-tight md:text-4xl lg:text-5xl lg:leading-[1.05] short:text-2xl">{heading}</h1>
          <p className="text-muted mt-3 text-base text-pretty sm:mt-4 sm:text-lg short:mt-1">{about}</p>
          <div className="mt-6 short:mt-4">{children}</div>
        </div>
        <div className="relative grid min-w-0">
          <Scene key={scene.from.art + scene.to.art + scene.to.label} from={scene.from} to={scene.to} />
          {control}
        </div>
      </div>
      <div className="text-muted mt-4 text-sm text-pretty">{note}</div>
    </div>
  )
}

/** Colour behind the start card. It slides away when the work begins, or leaves a band for the link. */
export const Field = ({ size }: Readonly<{ size: 'full' | 'band' | 'none' }>) => <div className="field" data-size={size} aria-hidden="true" />
