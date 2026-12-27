import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const read = (file) => readFileSync(path.join(import.meta.dirname, file), 'utf8')
const versionOf = (name) => JSON.parse(read(`../node_modules/${name}/package.json`)).version

const version = createHash('sha256')
  .update(read('engines.mjs'))
  .update(['@matbee/libreoffice-converter', 'onnxruntime-web', 'pdfjs-dist'].map(versionOf).join())
  .digest('hex')
  .slice(0, 10)

/** Address of the engines. It changes with their versions, so browsers can keep them for ever. */
export const ENGINES_URL = `/engines/${version}`
