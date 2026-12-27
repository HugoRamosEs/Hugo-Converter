import { ClipboardPaste, Search, X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { BRANDS } from '@/components/brand-icon'
import { useI18n } from '@/i18n/provider'
import { fill } from '@/i18n/text'
import type { ErrorCode } from '@/lib/errors'
import { extractLink, parseLink } from '@/lib/links'
import type { Source } from '@/lib/types'

interface Props {
  source: Source
  value: string
  onChange: (value: string) => void
  onSearch: (value: string) => void
  onClear: () => void
  loading: boolean
  disabled: boolean
  error?: ErrorCode
}

export function LinkForm({ source, value, onChange, onSearch, onClear, loading, disabled, error }: Readonly<Props>) {
  const { t } = useI18n()
  const input = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (error) input.current?.focus()
  }, [error])

  // Leaving the field hides the phone keyboard and shows the link from its start.
  const search = (text: string) => {
    input.current?.blur()
    onSearch(text)
  }

  // A valid pasted link is searched at once, with no extra click.
  const receive = (text: string) => (parseLink(extractLink(text)) ? search(text) : onChange(text))

  const paste = async () => {
    try {
      receive(await navigator.clipboard.readText())
    } catch {
      input.current?.focus()
    }
  }

  const clear = () => {
    onClear()
    input.current?.focus()
  }

  const action = value ? { label: t.form.clear, run: clear, Icon: X } : { label: t.form.paste, run: paste, Icon: ClipboardPaste }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        search(value)
      }}
    >
      <label htmlFor="link" className="sr-only">
        {t.form.label}
      </label>
      <div className="field has-[input:focus-visible]:border-base-content flex h-14 items-center rounded-full border p-1 sm:h-15">
          <input
            ref={input}
            id="link"
            name="link"
            type="text"
            inputMode="url"
            enterKeyHint="search"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            placeholder={fill(t.platforms.placeholder, { platform: BRANDS[source].name })}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onPaste={(event) => {
              // Only a full replacement is searched; partial edits paste normally.
              const text = event.clipboardData.getData('text')
              if (value || !parseLink(extractLink(text))) return
              event.preventDefault()
              receive(text)
            }}
            aria-invalid={error !== undefined}
            aria-describedby={error && 'link-error'}
            className="placeholder:text-base-content/70 h-full min-w-0 grow truncate bg-transparent pl-4 text-base outline-none disabled:opacity-60 sm:pl-5 sm:text-lg"
          />
          <button type="button" onClick={action.run} disabled={disabled} aria-label={action.label} title={action.label} className="icon-button press shrink-0">
            <action.Icon key={action.label} className="pop size-5" aria-hidden="true" />
          </button>
          <button
            type="submit"
            disabled={loading || disabled}
            aria-label={loading ? t.form.searching : t.form.search}
            className="press bg-primary text-primary-content ml-1 grid h-full w-12 shrink-0 cursor-pointer place-items-center rounded-full font-semibold hover:brightness-110 disabled:cursor-default sm:w-30"
          >
            {loading ? <span className="loading loading-spinner loading-sm" aria-hidden="true" /> : <Search className="size-5 sm:hidden" aria-hidden="true" />}
            {!loading && <span className="max-sm:hidden">{t.form.search}</span>}
          </button>
      </div>
      <p id="link-error" role="alert" className="text-error mt-3 text-center font-medium text-balance empty:hidden">
        {error && t.errors[error]}
      </p>
    </form>
  )
}
