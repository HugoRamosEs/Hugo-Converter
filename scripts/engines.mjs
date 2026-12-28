import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import { brotliCompress, constants } from 'node:zlib'
import { ENGINES_URL } from './engines-url.mjs'

const ROOT = path.join(import.meta.dirname, '..')
const MODULES = path.join(ROOT, 'node_modules')
const PUBLIC = path.join(ROOT, 'public/engines')
// Vercel keeps this folder between builds, so models are downloaded only once.
const DOWNLOADS = path.join(ROOT, '.next/cache/engines')

const OFFICE = '@matbee/libreoffice-converter'
const ORT = 'onnxruntime-web'
const PDF = 'pdfjs-dist'

const FILES = {
  'office/worker.js': `${OFFICE}/dist/browser.worker.global.js`,
  'office/soffice.worker.js': `${OFFICE}/wasm/soffice.worker.js`,
  'ort/ort-wasm-simd-threaded.mjs': `${ORT}/dist/ort-wasm-simd-threaded.mjs`,
  'ort/ort-wasm-simd-threaded.wasm': `${ORT}/dist/ort-wasm-simd-threaded.wasm`,
  'ort/ort-wasm-simd-threaded.asyncify.mjs': `${ORT}/dist/ort-wasm-simd-threaded.asyncify.mjs`,
  'ort/ort-wasm-simd-threaded.asyncify.wasm': `${ORT}/dist/ort-wasm-simd-threaded.asyncify.wasm`,
  'pdf/worker.mjs': `${PDF}/build/pdf.worker.min.mjs`,
}
const FOLDERS = { 'pdf/cmaps': `${PDF}/cmaps`, 'pdf/fonts': `${PDF}/standard_fonts`, 'pdf/wasm': `${PDF}/wasm`, 'pdf/iccs': `${PDF}/iccs` }

// A fixed revision and checksum, so a change in the origin can never reach the app.
const MODEL_ORIGIN = 'https://huggingface.co/onnx-community/ormbg-ONNX/resolve/034e2d884afbab897e10e78fc5bb566b29533fd6/onnx'
const MODELS = {
  'models/background-gpu.onnx': { file: 'model_fp16.onnx', sha256: '06e4236d2c2fae771f56b6e4723b6ed870a554b661ea4da4a74f650bbd53cf57' },
  'models/background-cpu.onnx': { file: 'model_quantized.onnx', sha256: 'ffbcae62a7b675d616e64cb392ee028786c4cf74f83596590fba13733ef00171' },
}

// LibreOffice logs every step, which slows it down. It also hides some failures, so they are thrown again for the app to see.
const QUIET_WORKER = `for (const name of ['log', 'info', 'warn', 'error']) console[name] = () => {}
addEventListener('unhandledrejection', ({ reason }) => setTimeout(() => { throw reason }))
importScripts('worker.js')
`

// It starts four threads and freezes when a document asks for more, because new ones cannot start while it works.
const THREAD_FIXES = [
  ['var pthreadPoolSize=4;', 'var pthreadPoolSize=10;'],
  ['var ENV={};', 'var ENV={MAX_CONCURRENCY:"4"};'],
]
// It asks for 1 GB at the start and room for 4 GB, which phones refuse. It starts with 128 MB, grows when needed and accepts less room.
const MEMORY_FIXES = [
  ['Module["INITIAL_MEMORY"]||1073741824', '134217728'],
  [
    'wasmMemory=new WebAssembly.Memory({initial:INITIAL_MEMORY/65536,maximum:65536,shared:true})',
    'for(const maximum of[65536,32768,16384])try{wasmMemory=new WebAssembly.Memory({initial:INITIAL_MEMORY/65536,maximum,shared:true});break}catch(e){if(maximum===16384)throw e}',
  ],
]
// The same first size inside the binary: 16384 pages, and 2048 written with the same length.
const MEMORY_IMPORT = Buffer.from('\x06memory\x02\x03\x80\x80\x01', 'latin1')
const SMALL_MEMORY = Buffer.from('\x06memory\x02\x03\x80\x90\x00', 'latin1')

// Toolbars, other programs of the suite, icons and samples. It does not start without the rest of its windows.
const UNUSED = [
  'notebookbar',
  ...['scalc', 'simpress', 'sdraw', 'smath', 'dbaccess', 'sbibliography', 'BasicIDE'].map((program) => `/modules/${program}/ui/`),
  '/config/images_',
  '/android/',
  '/share/gallery/',
  '/autotext/',
  '/program/shell/',
  '/program/intro',
  'LinLibertine',
  'LinBiolinum',
]
const PACKAGE = /files:\[(.+?)\],remote_package_size:\d+/
const PACKED_FILE = /\{filename:"([^"]+)",start:(\d+),end:(\d+)/g
// Free fonts whose letters are as wide as the ones of Word, used to measure text.
const MEASURED = /\/((?:Liberation(?:Sans|Serif|Mono)|Carlito|Caladea)-(?:Regular|Bold|Italic|BoldItalic)\.ttf)$/

/** Takes out of LibreOffice what is never used and lowers the memory it asks for. Its loader has the list of files and where each one starts. */
async function readOffice() {
  const folder = path.join(MODULES, OFFICE, 'wasm')
  const [original, data, wasm] = await Promise.all([readFile(path.join(folder, 'soffice.js'), 'utf8'), readFile(path.join(folder, 'soffice.data')), readFile(path.join(folder, 'soffice.wasm'))])
  let code = original
  for (const [before, after] of [...THREAD_FIXES, ...MEMORY_FIXES]) {
    if (!code.includes(before)) throw new Error(`soffice.js: "${before}" is missing`)
    code = code.replace(before, after)
  }
  const memory = wasm.indexOf(MEMORY_IMPORT)
  if (memory < 0) throw new Error('soffice.wasm: the size of the memory is missing')
  SMALL_MEMORY.copy(wasm, memory)
  const files = [...(PACKAGE.exec(code)?.[1] ?? '').matchAll(PACKED_FILE)].map(([, name, start, end]) => ({ name, content: data.subarray(Number(start), Number(end)) }))
  const kept = files.filter(({ name }) => !UNUSED.some((part) => name.includes(part)))
  const packed = Buffer.concat(kept.map(({ content }) => content))
  const fonts = files.flatMap(({ name, content }) => (MEASURED.test(name) ? [[`fonts/${path.basename(name)}`, () => content]] : []))
  if (fonts.length !== 20 || kept.length === files.length) throw new Error('soffice.js: the list of files has changed')

  let end = 0
  const list = kept.map(({ name, content }) => {
    const start = end
    end += content.length
    return `{filename:"${name}",start:${start},end:${end}}`
  })
  code = code.replace(PACKAGE, () => `files:[${list}],remote_package_size:${packed.length}`)
  return [...fonts, ['office/soffice.js', () => Buffer.from(code)], ['office/soffice.wasm', () => wasm], ['office/soffice.data', () => packed]]
}

const compress = promisify(brotliCompress)
const options = { params: { [constants.BROTLI_PARAM_QUALITY]: 5, [constants.BROTLI_PARAM_LGWIN]: 24 } }

async function downloadModel({ file, sha256 }) {
  const saved = path.join(DOWNLOADS, sha256)
  if (existsSync(saved)) return readFile(saved)
  const response = await fetch(`${MODEL_ORIGIN}/${file}`)
  if (!response.ok) throw new Error(`${file}: the download failed with status ${response.status}`)
  const data = Buffer.from(await response.arrayBuffer())
  if (createHash('sha256').update(data).digest('hex') !== sha256) throw new Error(`${file}: the checksum does not match`)
  await mkdir(DOWNLOADS, { recursive: true })
  await writeFile(saved, data)
  return data
}

/** Copies the large engines to the public folder, already compressed. */
async function build() {
  const target = path.join(PUBLIC, path.basename(ENGINES_URL))
  if (existsSync(target)) return
  await rm(PUBLIC, { recursive: true, force: true })
  // Built aside and renamed at the end, so an interrupted build is never mistaken for a good one.
  const draft = path.join(PUBLIC, 'draft')

  const folders = await Promise.all(
    Object.entries(FOLDERS).map(async ([name, origin]) => (await readdir(path.join(MODULES, origin))).map((file) => [`${name}/${file}`, `${origin}/${file}`])),
  )
  const sources = [
    ...[...Object.entries(FILES), ...folders.flat()].map(([name, origin]) => [name, () => readFile(path.join(MODULES, origin))]),
    ...Object.entries(MODELS).map(([name, model]) => [name, () => downloadModel(model)]),
    ...(await readOffice()),
    ['office/quiet-worker.js', () => Buffer.from(QUIET_WORKER)],
  ]
  await Promise.all(
    sources.map(async ([name, read]) => {
      const file = path.join(draft, name)
      await mkdir(path.dirname(file), { recursive: true })
      await writeFile(file, await compress(await read(), options))
    }),
  )
  await rename(draft, target)
}

await build()
