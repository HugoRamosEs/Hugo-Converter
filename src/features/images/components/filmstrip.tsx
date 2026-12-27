import { CopyCheck, Plus, TriangleAlert, X } from 'lucide-react'
import { FileButton } from '@/components/file-button'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import { isEdited } from '../lib/edits'
import type { Picture } from '../lib/image-store'
import { ACCEPTED } from '../lib/readable'

interface Props {
  pictures: Picture[]
  activeId: string
  disabled: boolean
  onSelect: (id: string) => void
  onRemove: (id: string) => void
  onAdd: (files: File[]) => void
  onApplyAll: () => void
}

/** Every picture that was added. */
export function Filmstrip({ pictures, activeId, disabled, onSelect, onRemove, onAdd, onApplyAll }: Readonly<Props>) {
  const { t } = useI18n()
  const active = pictures.find(({ id }) => id === activeId)
  return (
    <div className="flex flex-col gap-2">
      <ul aria-label={t.images.list} className="strip -mx-1 flex gap-2.5 px-1 py-1.5">
        {pictures.map(({ id, file, opened, cutout, edits, error }) => (
          <li key={id} className="appear relative shrink-0">
            <button type="button" onClick={() => onSelect(id)} aria-label={file.name} aria-current={id === activeId} title={file.name} className="thumb press checker">
              {opened && <img src={edits.cutout && cutout ? cutout.url : opened.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
              {error && <TriangleAlert className="text-error m-auto size-6" aria-hidden="true" />}
            </button>
            {!disabled && (
              <button type="button" onClick={() => onRemove(id)} aria-label={fill(t.files.remove, { name: file.name })} title={fill(t.files.remove, { name: file.name })} className="thumb-close press">
                <X className="size-3.5" aria-hidden="true" />
              </button>
            )}
          </li>
        ))}
        {!disabled && (
          <li className="shrink-0">
            <FileButton accept={ACCEPTED} onFiles={onAdd} className="choice press size-18 text-xs">
              <span className="flex flex-col items-center gap-1 text-center leading-tight">
                <Plus className="size-5" aria-hidden="true" />
                {t.files.add}
              </span>
            </FileButton>
          </li>
        )}
      </ul>
      {pictures.length > 1 && active && isEdited(active.edits) && !disabled && (
        <button type="button" onClick={onApplyAll} className="btn btn-ghost btn-sm press appear self-start text-sm">
          <CopyCheck className="size-4" aria-hidden="true" />
          {t.images.applyAll}
        </button>
      )}
    </div>
  )
}
