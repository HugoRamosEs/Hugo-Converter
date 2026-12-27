import type { ReactNode } from 'react'
import { Segmented } from '@/components/segmented'
import { useI18n } from '@/i18n/provider'
import { canJoin, canProtect, type Settings } from '../lib/plan'
import { OUTPUTS } from '../lib/tasks'
import { PasswordField } from './password-field'

interface Props {
  settings: Settings
  count: number
  /** True when a PDF has to be rebuilt as a Word file. */
  fromPdf: boolean
  disabled: boolean
  onChange: (change: Partial<Settings>) => void
}

export function DocumentSettings({ settings, count, fromPdf, disabled, onChange }: Readonly<Props>) {
  const { t } = useI18n()
  const text = t.documents
  const { output, join, protect, password } = settings
  return (
    <fieldset disabled={disabled} className="card-surface flex flex-col gap-5 p-4 transition-opacity disabled:opacity-60 sm:p-5">
      <div className="flex flex-col gap-3">
        <p className="font-bold" aria-hidden="true">
          {text.output}
        </p>
        <Segmented name="document-output" legend={text.output} options={OUTPUTS.map((value) => ({ value, label: value.toUpperCase() }))} value={output} onChange={(value) => onChange({ output: value })} compact />
        <p className="text-base-content/75 text-sm text-pretty">{text.outputs[output]}</p>
        {fromPdf && <p className="text-base-content/75 text-sm text-pretty">{text.fromPdf}</p>}
      </div>

      {canJoin(output, count) && <Option label={text.join} hint={text.joinHint} checked={join} onChange={(value) => onChange({ join: value })} />}

      {canProtect(output) ? (
        <Option label={text.protect} hint={text.protectHint} checked={protect} onChange={(value) => onChange({ protect: value })}>
          <PasswordField label={text.password} value={password} onChange={(value) => onChange({ password: value })} />
          <p className="text-base-content/75 mt-2 text-sm text-pretty">{text.remember}</p>
        </Option>
      ) : (
        <p className="border-base-content/10 text-base-content/75 border-t pt-5 text-sm text-pretty">{text.noProtection}</p>
      )}
    </fieldset>
  )
}

interface OptionProps {
  label: string
  hint: string
  checked: boolean
  onChange: (checked: boolean) => void
  /** Shown while the option is on. */
  children?: ReactNode
}

function Option({ label, hint, checked, onChange, children }: Readonly<OptionProps>) {
  return (
    <div className="border-base-content/10 border-t pt-5">
      <label className="grid cursor-pointer grid-cols-[1fr_auto] items-center gap-x-4 gap-y-0.5">
        <span className="font-bold">{label}</span>
        <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} className="toggle toggle-lg bg-base-content/40 checked:bg-primary row-span-2 border-transparent text-white checked:border-transparent checked:text-white" />
        <span className="text-base-content/75 text-sm text-pretty">{hint}</span>
      </label>
      {checked && children && <div className="appear mt-4">{children}</div>}
    </div>
  )
}
