import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { FileButton } from '@/components/file-button'
import { FileSheet } from '@/components/file-sheet'
import { useI18n } from '@/i18n/provider'
import { fill, plural } from '@/i18n/text'
import { formatBytes } from '@/lib/format'
import type { Doc, DocumentStore } from '../lib/document-store'
import { ACCEPTED } from '../lib/plan'
import { PasswordField } from './password-field'

interface Props {
  store: DocumentStore
  documents: Doc[]
  /** Shows the buttons that change the order, which only matters when joining. */
  ordered: boolean
  disabled: boolean
  onAdd: (files: File[]) => void
}

export function DocumentList({ store, documents, ordered, disabled, onAdd }: Readonly<Props>) {
  const { t } = useI18n()
  return (
    <div className="flex flex-col gap-4">
      <ol aria-label={t.documents.list} className="bg-paper border-line divide-line divide-y rounded-xl border">
        {documents.map((doc, index) => (
          <DocumentRow key={doc.id} store={store} doc={doc} position={ordered ? { first: index === 0, last: index === documents.length - 1 } : undefined} disabled={disabled} />
        ))}
      </ol>
      {!disabled && (
        <div className="flex flex-wrap gap-2">
          <FileButton accept={ACCEPTED} onFiles={onAdd} className="button bg-paper border-line press border">
            <Plus className="size-5" aria-hidden="true" />
            {t.files.add}
          </FileButton>
          <button type="button" onClick={() => store.clear()} className="button button-plain press">
            <Trash2 className="size-4" aria-hidden="true" />
            {t.files.clear}
          </button>
        </div>
      )}
    </div>
  )
}

interface RowProps {
  store: DocumentStore
  doc: Doc
  position?: { first: boolean; last: boolean }
  disabled: boolean
}

function DocumentRow({ store, doc: { id, file, info, password, error }, position, disabled }: Readonly<RowProps>) {
  const { t, locale } = useI18n()
  const text = t.documents
  const extension = info?.format ?? file.name.split('.').at(-1)!.toLowerCase()
  const { name } = file
  return (
    <li className="appear flex flex-col gap-3 p-3 sm:p-4">
      <div className="flex items-center gap-3 sm:gap-4">
        <FileSheet label={extension.toUpperCase()} className={`w-10 shrink-0 sm:w-12 ${info || error ? '' : 'animate-pulse'}`} />
        <div className="min-w-0 grow">
          <p className="line-clamp-2 leading-snug font-semibold wrap-anywhere">{name}</p>
          <p className="text-muted flex flex-wrap gap-x-4 text-sm whitespace-nowrap tabular-nums">
            <span>{formatBytes(file.size, locale)}</span>
            {info?.pages && <span>{plural(text.pages, info.pages)}</span>}
          </p>
        </div>
        {!disabled && (
          <div className="flex shrink-0 sm:gap-1">
            {position && (
              <>
                <RowButton label={fill(text.up, { name })} disabled={position.first} onClick={() => store.move(id, -1)}>
                  <ArrowUp className="size-5" aria-hidden="true" />
                </RowButton>
                <RowButton label={fill(text.down, { name })} disabled={position.last} onClick={() => store.move(id, 1)}>
                  <ArrowDown className="size-5" aria-hidden="true" />
                </RowButton>
              </>
            )}
            <RowButton label={fill(t.files.remove, { name })} onClick={() => store.remove(id)}>
              <X className="size-5" aria-hidden="true" />
            </RowButton>
          </div>
        )}
      </div>
      {info?.locked && (
        <fieldset disabled={disabled}>
          <PasswordField label={text.locked} value={password} invalid={error === 'password'} onChange={(value) => store.unlock(id, value)} />
        </fieldset>
      )}
      <p role="alert" className="text-danger text-sm font-medium empty:hidden">
        {error && t.errors[error]}
      </p>
    </li>
  )
}

interface RowButtonProps {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}

function RowButton({ label, disabled, onClick, children }: Readonly<RowButtonProps>) {
  return (
    <button type="button" disabled={disabled} onClick={onClick} aria-label={label} title={label} className="icon-button press max-sm:w-9">
      {children}
    </button>
  )
}
