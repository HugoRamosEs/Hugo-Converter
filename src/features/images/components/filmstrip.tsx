import { CopyCheck, Plus, Trash2, TriangleAlert, X } from 'lucide-react'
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
  onClear: () => void
  onApplyAll: () => void
}

/** Every picture that was added. */
export function Filmstrip({ pictures, activeId, disabled, onSelect, onRemove, onAdd, onClear, onApplyAll }: Readonly<Props>) {
  const { t } = useI18n()
  const active = pictures.find(({ id }) => id === activeId)
  return (
    <div className="bg-paper border-line flex flex-col gap-x-3 border-t px-3 py-2 sm:flex-row sm:items-center lg:px-5">
      <div className="flex min-w-0 items-center gap-1.5">
        <ul aria-label={t.images.list} className="strip flex min-w-0 gap-3 py-2 pr-3.5 pl-1">
          {pictures.map(({ id, file, opened, cutout, edits, error }) => (
            <li key={id} className="appear relative shrink-0">
              <button type="button" onClick={() => onSelect(id)} aria-label={file.name} aria-current={id === activeId} title={file.name} className="thumb press checker">
                {opened && <img src={edits.cutout && cutout ? cutout.url : opened.url} alt="" loading="lazy" decoding="async" className="size-full object-cover" />}
                {error && <TriangleAlert className="text-danger m-auto size-6" aria-hidden="true" />}
              </button>
              {!disabled && (
                <button type="button" onClick={() => onRemove(id)} aria-label={fill(t.files.remove, { name: file.name })} title={fill(t.files.remove, { name: file.name })} className="thumb-close press">
                  <X className="size-3.5" aria-hidden="true" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!disabled && (
          <div className="flex shrink-0 items-center gap-1">
            <FileButton accept={ACCEPTED} onFiles={onAdd} className="choice press size-17 text-xs">
              <span className="flex flex-col items-center gap-1 text-center leading-tight">
                <Plus className="size-5" aria-hidden="true" />
                {t.files.add}
              </span>
            </FileButton>
            <button type="button" onClick={onClear} aria-label={t.files.clear} title={t.files.clear} className="icon-button press">
              <Trash2 className="size-5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      {pictures.length > 1 && active && isEdited(active.edits) && !disabled && (
        <button type="button" onClick={onApplyAll} className="button press appear shrink-0 text-sm sm:ml-auto">
          <CopyCheck className="size-4" aria-hidden="true" />
          {t.images.applyAll}
        </button>
      )}
    </div>
  )
}
