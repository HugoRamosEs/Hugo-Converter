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
  file: Blob
  from: DocumentFormat
  to: DocumentFormat
  /** Password that opens the file. */
  password?: string
  /** Password for the new file. */
  newPassword?: string
}

/** Turns several files into one. They all are PDF or DOCX. */
export interface JoinTask {
  type: 'join'
  files: Blob[]
  to: DocumentFormat
  newPassword?: string
}

/** Starts the Word engine before it is needed, so the wait is shorter. */
export interface PrepareTask {
  type: 'prepare'
}

export interface PageSize {
  width: number
  height: number
}

/** Measures the pages of a PDF. The key tells one file from another. */
export interface MeasureTask {
  type: 'measure'
  key: string
  file: Blob
}

/** Paints a page of a PDF with that many pixels of width. */
export interface PaintTask {
  type: 'paint'
  key: string
  file: Blob
  number: number
  width: number
}

export type DocumentTask = InspectTask | ConvertTask | JoinTask | PrepareTask | MeasureTask | PaintTask
export type DocumentResult = Inspected | Blob | PageSize[] | ImageBitmap | undefined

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
