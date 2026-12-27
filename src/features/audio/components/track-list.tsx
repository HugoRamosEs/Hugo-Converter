import { CircleCheck, TriangleAlert } from 'lucide-react'
import { ProgressBar } from '@/components/progress-bar'
import { useI18n } from '@/i18n/provider'
import { formatDuration } from '@/lib/format'
import type { Track } from '@/lib/types'
import type { Item } from '../lib/queue'
import { Cover } from './cover'

interface Props {
  tracks: Track[]
  items: ReadonlyMap<string, Item>
  selected: ReadonlySet<string>
  onSelect: (selected: ReadonlySet<string>) => void
  /** True once a download has started, so the selection cannot change. */
  locked: boolean
}

export function TrackList({ tracks, items, selected, onSelect, locked }: Readonly<Props>) {
  const { t } = useI18n()
  const available = tracks.filter((track) => !track.unavailable)
  const all = selected.size === available.length

  const toggle = (id: string) => {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    onSelect(next)
  }

  return (
    <div className="-mx-3">
      {!locked && (
        <label className="press hover:bg-base-content/6 flex h-12 cursor-pointer items-center gap-4 rounded-box px-3 font-semibold">
          <input
            type="checkbox"
            className="checkbox checkbox-primary"
            checked={all}
            ref={(input) => {
              if (input) input.indeterminate = !all && selected.size > 0
            }}
            onChange={() => onSelect(new Set(all ? [] : available.map(({ id }) => id)))}
          />
          {t.result.selectAll}
        </label>
      )}
      <ul>
        {tracks.map((track, index) => (
          <li key={`${track.id}-${index}`} className="row" style={{ '--i': Math.min(index, 12) } as React.CSSProperties}>
            <Row track={track} item={items.get(track.id)} checked={selected.has(track.id)} locked={locked} onToggle={() => toggle(track.id)} />
          </li>
        ))}
      </ul>
    </div>
  )
}

interface RowProps {
  track: Track
  item?: Item
  checked: boolean
  locked: boolean
  onToggle: () => void
}

function Row({ track, item, checked, locked, onToggle }: Readonly<RowProps>) {
  const { t } = useI18n()
  const waiting = item?.state === 'active' && item.blocked && t.platforms.busy
  const note = track.unavailable ? t.result.unavailable : item?.error && t.errors[item.error]
  return (
    <label className={`flex items-center gap-3 rounded-box px-3 py-2 sm:gap-4 ${track.unavailable || (locked && !item) ? 'opacity-60' : ''} ${locked ? '' : 'cursor-pointer press hover:bg-base-content/6'}`}>
      {locked ? (
        <span className="grid size-6 shrink-0 place-items-center">
          <RowState item={item} />
        </span>
      ) : (
        <input type="checkbox" className="checkbox checkbox-primary" checked={checked} disabled={track.unavailable} onChange={onToggle} />
      )}
      <span className="relative size-13 shrink-0 overflow-hidden rounded-md">
        <Cover src={track.cover} className="size-full" />
        {/* Thin bar over the cover, like the one of a half-watched video. */}
        {item?.state === 'active' && (
          <ProgressBar value={item.progress} label={t.download.progress} className="absolute inset-x-0 bottom-0 h-1.5 bg-black/60" />
        )}
      </span>
      <span className="min-w-0 grow">
        <span className={`block truncate font-semibold ${item?.state === 'active' ? 'text-brand' : ''}`}>{track.title || t.result.untitled}</span>
        <span className={`block text-sm ${item?.error ? 'text-error' : 'text-base-content/75 truncate'}`}>{note || waiting || track.artist}</span>
      </span>
      {track.duration > 0 && <span className="text-base-content/75 text-sm tabular-nums">{formatDuration(track.duration)}</span>}
    </label>
  )
}

function RowState({ item }: Readonly<{ item?: Item }>) {
  const { t } = useI18n()
  if (item?.state === 'done') return <CircleCheck className="pop fill-success text-base-100 size-6" aria-label={t.download.done} />
  if (item?.state === 'error') return <TriangleAlert className="pop text-error size-5" aria-label={t.download.error} />
  if (item?.state !== 'active') return null
  return (
    <span className="playing" role="img" aria-label={t.download.active}>
      <i />
      <i />
      <i />
    </span>
  )
}
