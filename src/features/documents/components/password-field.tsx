import { Eye, EyeOff } from 'lucide-react'
import { useState } from 'react'
import { useI18n } from '@/i18n/provider'

interface Props {
  label: string
  value: string
  invalid?: boolean
  onChange: (value: string) => void
}

/** Password that can be read while it is typed, so no second field is needed to check it. */
export function PasswordField({ label, value, invalid, onChange }: Readonly<Props>) {
  const { t } = useI18n()
  const [visible, setVisible] = useState(false)
  const Icon = visible ? EyeOff : Eye
  const action = visible ? t.documents.hide : t.documents.show
  return (
    <label className="block text-sm font-medium">
      {label}
      <span className="relative mt-1.5 block">
        <input
          type={visible ? 'text' : 'password'}
          value={value}
          aria-invalid={invalid}
          autoComplete="new-password"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
          className="text-field pr-12 aria-invalid:border-error"
        />
        <button type="button" onClick={() => setVisible(!visible)} aria-label={action} title={action} className="icon-button absolute top-0 right-0">
          <Icon className="size-5" aria-hidden="true" />
        </button>
      </span>
    </label>
  )
}
