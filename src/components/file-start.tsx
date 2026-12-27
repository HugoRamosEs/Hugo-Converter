import { FolderOpen, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { FileButton } from './file-button'
import { Start, type Mode } from './start'

interface Props<T extends string> {
  name: string
  text: { choose: string; hint: string }
  modes: readonly Mode<T>[]
  value: T
  onChange: (value: T) => void
  accept: string
  dragging: boolean
  error?: string
  onFiles: (files: File[]) => void
}

/** First screen of the tools that work with files. */
export function FileStart<T extends string>({ name, text, modes, value, onChange, accept, dragging, error, onFiles }: Readonly<Props<T>>) {
  const { t } = useI18n()
  const note = (
    <p className="flex items-start gap-2">
      <ShieldCheck className="text-brand-ink size-5 shrink-0" aria-hidden="true" />
      {t.files.private}
    </p>
  )
  return (
    <Start name={name} legend={t.files.modes} modes={modes} value={value} onChange={onChange} dragging={dragging} note={note}>
      <FileButton accept={accept} onFiles={onFiles} className="button button-primary button-large press max-sm:w-full">
        <FolderOpen className="size-5" aria-hidden="true" />
        {text.choose}
      </FileButton>
      <p className="text-muted mt-4 text-sm pointer-coarse:hidden">{dragging ? t.files.drop : text.hint}</p>
      <p role="alert" className="text-danger mt-3 font-medium empty:hidden">
        {error}
      </p>
    </Start>
  )
}
