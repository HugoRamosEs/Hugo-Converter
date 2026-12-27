import CFB from 'cfb'
import { AppError } from '../../../lib/errors.ts'
import type { Inspected } from './tasks.ts'

const startsWith = (data: Uint8Array, bytes: number[]): boolean => bytes.every((byte, index) => data[index] === byte)

const PDF = [0x25, 0x50, 0x44, 0x46]
const ZIP = [0x50, 0x4b, 0x03, 0x04]
const COMPOUND = [0xd0, 0xcf, 0x11, 0xe0]
// Place and value of the mark that Word leaves in old files with a password.
const FLAGS_OFFSET = 11
const ENCRYPTED = 1

/** Reads what a file really is. PDF files need a second look to know if they are locked. */
export function identify(data: Uint8Array): Omit<Inspected, 'pages'> {
  // Some programs write a few bytes before the start of a PDF.
  const isPdf = data.subarray(0, 1024).some((_, index) => startsWith(data.subarray(index, index + PDF.length), PDF))
  if (isPdf) return { format: 'pdf', locked: false }
  if (startsWith(data, ZIP)) return { format: 'docx', locked: false }
  if (!startsWith(data, COMPOUND)) throw new AppError('unreadable')

  const file = CFB.read(data, { type: 'array' })
  if (file.FullPaths.some((path) => path.endsWith('/EncryptedPackage'))) return { format: 'docx', locked: true }
  const document = CFB.find(file, 'WordDocument')
  if (!document) throw new AppError('unreadable')
  if ((document.content[FLAGS_OFFSET]! & ENCRYPTED) === ENCRYPTED) throw new AppError('old_password')
  return { format: 'doc', locked: false }
}
