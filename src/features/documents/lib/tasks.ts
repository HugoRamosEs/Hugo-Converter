export const OUTPUTS = ['pdf', 'docx', 'doc'] as const
export type DocumentFormat = (typeof OUTPUTS)[number]

/** Finds out what a file is, whatever its name says. */
export interface InspectTask {
  type: 'inspect'
  file: File
}
export interface Inspected {
  format: DocumentFormat
  /** True when it asks for a password. */
  locked: boolean
  /** Only known for PDF files that are not locked. */
  pages?: number
}

/** Changes the format of a file, its password or both. */
export interface ConvertTask {
  type: 'convert'
  file: File
  from: DocumentFormat
  to: DocumentFormat
  /** Password that opens the file. */
  password?: string
  /** Password for the new file. */
  newPassword?: string
}

/** Turns several PDF files into one. */
export interface JoinTask {
  type: 'join'
  files: Blob[]
  newPassword?: string
}

export type DocumentTask = InspectTask | ConvertTask | JoinTask
export type DocumentResult = Inspected | Blob

export interface Progress {
  /** True while the Word engine downloads, which only happens once. */
  engine: boolean
  /** From 0 to 1. */
  value: number
}

export const MIME: Record<DocumentFormat, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  doc: 'application/msword',
}
