import { baseName, safeName } from '../../../lib/format.ts'
import type { DocumentFormat, Inspected } from './tasks.ts'

export interface Settings {
  output: DocumentFormat
  /** Makes one document with every file. */
  join: boolean
  /** Name of that document. Empty for the usual one. */
  name: string
  protect: boolean
  password: string
}

/** What will be done with the files. */
export type Action = 'convert' | 'protect' | 'join' | 'nothing'

export const ACCEPTED = '.pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const isWord = ({ name }: File): boolean => /\.docx?$/i.test(name)
export const isDocument = ({ name }: File): boolean => /\.(pdf|docx?)$/i.test(name)

/** The usual wish: Word to PDF, one PDF to Word and several PDF files in one. */
export function suggested(formats: DocumentFormat[]): Settings {
  const several = formats.length > 1
  const hasPdf = formats.includes('pdf')
  return { output: hasPdf && !several ? 'docx' : 'pdf', join: hasPdf && several, name: '', protect: false, password: '' }
}

/** The password of the old format can be broken in seconds. */
export const canProtect = (output: DocumentFormat): boolean => output !== 'doc'

export function actionFor(files: Inspected[], { output, join, protect }: Settings): Action {
  if (join && files.length > 1) return 'join'
  if (files.some(({ format }) => format !== output)) return 'convert'
  if (protect && canProtect(output)) return 'protect'
  // Files that ask for a password are saved without it.
  return files.some(({ locked }) => locked) ? 'convert' : 'nothing'
}

/** Word files change of format in the Word engine. The rest of the work does not need it. */
export function needsEngine(files: Inspected[], settings: Settings): boolean {
  const { output } = settings
  if (output === 'doc' && actionFor(files, settings) === 'join') return true
  return files.some(({ format }) => (format === 'pdf' ? output === 'doc' : format !== output))
}

export const outputName = (name: string, format: DocumentFormat): string => `${safeName(baseName(name))}.${format}`

/** Name of a joined document, which may be written with its ending. */
export const joinedName = ({ name, output }: Settings, usual: string): string => `${safeName(name.trim().replace(/\.(pdf|docx?)$/i, '') || usual)}.${output}`
