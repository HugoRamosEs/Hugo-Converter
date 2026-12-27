import createModule from '@neslinesli93/qpdf-wasm'
import { AppError } from '../../../lib/errors.ts'

const RESULT = '/result'

/** Runs one qpdf command on its own copy of the program, which ends after it. Nothing comes back when it fails. */
async function tryRun(files: Uint8Array[], args: (names: string[]) => string[]): Promise<Uint8Array<ArrayBuffer> | undefined> {
  const wasm = new URL('@neslinesli93/qpdf-wasm/dist/qpdf.wasm', import.meta.url).href
  const qpdf = await createModule({ locateFile: () => wasm, noInitialRun: true })
  const names = files.map((data, index) => {
    const name = `/${index}.pdf`
    qpdf.FS.writeFile(name, data)
    return name
  })
  qpdf.callMain(args(names))
  try {
    return new Uint8Array(qpdf.FS.readFile(RESULT))
  } catch {
    return undefined
  }
}

async function run(files: Uint8Array[], args: (names: string[]) => string[]): Promise<Uint8Array> {
  const result = await tryRun(files, args)
  if (!result) throw new AppError('unreadable')
  return result
}

const isEncrypted = (data: Uint8Array): boolean => new TextDecoder('latin1').decode(data).includes('/Encrypt')

interface Report {
  encrypt: { encrypted: boolean; ownerpasswordmatched: boolean; capabilities: { extract: boolean; modify: boolean } }
  pages: unknown[]
}

/** Says whether a PDF asks for a password, either to open it or to change it, and counts its pages. */
export async function inspectPdf(data: Uint8Array, password = ''): Promise<{ locked: boolean; pages?: number }> {
  const result = await tryRun([data], ([name]) => [`--password=${password}`, '--json', '--json-key=encrypt', '--json-key=pages', name!, RESULT])
  if (!result) {
    if (isEncrypted(data)) return { locked: true }
    throw new AppError('unreadable')
  }
  const { encrypt, pages } = JSON.parse(new TextDecoder().decode(result)) as Report
  // The author may let people read a file and not copy or change it. That needs the owner's password.
  const allowed = !encrypt.encrypted || encrypt.ownerpasswordmatched || (encrypt.capabilities.extract && encrypt.capabilities.modify)
  return { locked: !allowed, pages: pages.length }
}

/** Removes the password of a file, once it is known. */
export async function unlockPdf(data: Uint8Array, password: string): Promise<Uint8Array> {
  const { locked } = await inspectPdf(data, password)
  if (locked) throw new AppError('password')
  return run([data], ([name]) => [`--password=${password}`, '--decrypt', name!, RESULT])
}

export const joinPdfs = (files: Uint8Array[]): Promise<Uint8Array> =>
  run(files, (names) => ['--empty', '--object-streams=generate', '--pages', ...names.flatMap((name) => [name, '1-z']), '--', RESULT])

/** Encrypts a PDF with AES-256. The same password opens it and allows changes. */
export const protectPdf = (data: Uint8Array, password: string): Promise<Uint8Array> =>
  run([data], ([name]) => ['--encrypt', `--user-password=${password}`, `--owner-password=${password}`, '--bits=256', '--', name!, RESULT])
