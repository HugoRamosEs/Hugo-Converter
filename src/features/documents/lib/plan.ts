import { baseName, safeName } from '../../../lib/format.ts'
import type { DocumentFormat, Inspected } from './tasks.ts'

export interface Settings {
  output: DocumentFormat
  /** Makes one PDF with every file. */
  join: boolean
  protect: boolean
  password: string
}

/** What will be done with the files. */
export type Action = 'convert' | 'protect' | 'join' | 'nothing'

export const ACCEPTED = '.pdf,.docx,.doc,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document'

export const isDocument = ({ name }: File): boolean => /\.(pdf|docx?)$/i.test(name)

/** The usual wish: Word to PDF, one PDF to Word and several PDF files in one. */
export function suggested(formats: DocumentFormat[]): Settings {
  const several = formats.length > 1
  const hasPdf = formats.includes('pdf')
  return { output: hasPdf && !several ? 'docx' : 'pdf', join: hasPdf && several, protect: false, password: '' }
}

export const canJoin = (output: DocumentFormat, count: number): boolean => output === 'pdf' && count > 1
/** The password of the old format can be broken in seconds. */
export const canProtect = (output: DocumentFormat): boolean => output !== 'doc'

export function actionFor(files: Inspected[], { output, join, protect }: Settings): Action {
  if (join && canJoin(output, files.length)) return 'join'
  if (files.some(({ format }) => format !== output)) return 'convert'
  if (protect && canProtect(output)) return 'protect'
  // Files that ask for a password are saved without it.
  return files.some(({ locked }) => locked) ? 'convert' : 'nothing'
}

export const outputName = (name: string, format: DocumentFormat): string => `${safeName(baseName(name))}.${format}`
