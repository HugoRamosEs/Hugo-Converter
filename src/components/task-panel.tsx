import { CircleCheck, X } from 'lucide-react'
import type { ReactNode } from 'react'
import { useI18n } from '@/i18n/provider'
import { ProgressBar } from './progress-bar'

interface RunningProps {
  status: string
  /** From 0 to 1. */
  progress: number
  label: string
  onCancel: () => void
}

/** Progress of a task, with a button to stop it. */
export function TaskRunning({ status, progress, label, onCancel }: Readonly<RunningProps>) {
  const { t } = useI18n()
  return (
    <div className="appear flex items-center gap-4">
      <div className="min-w-0 grow">
        <p className="mb-2 flex justify-between gap-4 font-semibold tabular-nums">
          <span className="text-pretty">{status}</span>
          {/* At both ends nothing can be measured, so something else has to move. */}
          {progress > 0 && progress < 1 ? <span aria-hidden="true">{Math.round(progress * 100)}%</span> : <span className="spinner shrink-0" aria-hidden="true" />}
        </p>
        <ProgressBar value={progress} label={label} valueText={status} className="bg-sunken h-2 rounded-full" />
      </div>
      <button type="button" onClick={onCancel} aria-label={t.download.cancel} title={t.download.cancel} className="icon-button press shrink-0">
        <X className="size-6" aria-hidden="true" />
      </button>
    </div>
  )
}

interface DoneProps {
  status: string
  result: 'done' | 'partial' | 'failed'
  children: ReactNode
}

/** Result of a task and what can be done next. */
export function TaskDone({ status, result, children }: Readonly<DoneProps>) {
  return (
    <>
      <output className={`flex items-center gap-2 font-semibold text-pretty ${result === 'failed' ? 'text-danger' : ''}`}>
        {result === 'done' && <CircleCheck className="fill-success text-paper pop size-6 shrink-0" aria-hidden="true" />}
        {status}
      </output>
      <div className="flex flex-wrap gap-2 *:grow">{children}</div>
    </>
  )
}
