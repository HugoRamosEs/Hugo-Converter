import type { ReactNode } from 'react'

interface Props {
  accept: string
  onFiles: (files: File[]) => void
  className: string
  children: ReactNode
}

/** Button that opens the file picker of the device. */
export function FileButton({ accept, onFiles, className, children }: Readonly<Props>) {
  return (
    <label className={`has-focus-visible:outline-base-content has-focus-visible:outline-2 has-focus-visible:outline-offset-2 ${className}`}>
      <input
        type="file"
        multiple
        accept={accept}
        className="sr-only"
        onChange={({ target }) => {
          const files = [...(target.files ?? [])]
          // Cleared so the same file can be chosen again.
          target.value = ''
          if (files.length) onFiles(files)
        }}
      />
      {children}
    </label>
  )
}
