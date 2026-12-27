import { FolderOpen, ShieldCheck } from 'lucide-react'
import { useI18n } from '@/i18n/provider'
import { FileButton } from './file-button'
import { FileSheet } from './file-sheet'

interface Props {
  text: { heading: string; about: string; choose: string; hint: string }
  /** Three formats, drawn as sheets that spread out when files are dragged over. */
  sheets: readonly [string, string, string]
  accept: string
  dragging: boolean
  error?: string
  onFiles: (files: File[]) => void
}

/** First screen of the tools that work with files. */
export function FileStart({ text, sheets, accept, dragging, error, onFiles }: Readonly<Props>) {
  const { t } = useI18n()
  return (
    <div className="mx-auto my-auto flex w-full max-w-3xl flex-col items-center gap-6 py-6 text-center short:py-3">
      <div data-dragging={dragging || undefined} className="drop-area flex w-full flex-col items-center px-5 py-10 sm:px-10 sm:py-14 short:py-6">
        <div className="sheets pop" aria-hidden="true">
          {sheets.map((label) => (
            <FileSheet key={label} label={label} />
          ))}
        </div>
        <h1 className="mt-7 text-[min(1.875rem,7.5vw)] leading-tight font-extrabold tracking-tight text-balance sm:mt-9 sm:text-[2.75rem] short:mt-3 short:text-2xl">{text.heading}</h1>
        <p className="text-base-content/80 mt-3 text-base text-balance sm:text-lg short:mt-1">{text.about}</p>
        <FileButton accept={accept} onFiles={onFiles} className="btn btn-primary press mt-7 h-14 px-8 text-base shadow-lg shadow-black/15 sm:mt-8 short:mt-4">
          <FolderOpen className="size-5" aria-hidden="true" />
          {text.choose}
        </FileButton>
        <p className="text-base-content/75 mt-4 text-sm pointer-coarse:hidden">{dragging ? t.files.drop : text.hint}</p>
        <p role="alert" className="text-error mt-3 font-medium empty:hidden">
          {error}
        </p>
      </div>
      <p className="text-base-content/80 text-sm text-balance">
        <ShieldCheck className="text-brand mr-2 inline size-5 align-[-0.3em]" aria-hidden="true" />
        {t.files.private}
      </p>
    </div>
  )
}
