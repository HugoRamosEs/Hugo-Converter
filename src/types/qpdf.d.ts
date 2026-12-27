declare module '@neslinesli93/qpdf-wasm' {
  interface Options {
    locateFile: () => string
    noInitialRun: boolean
  }
  interface Qpdf {
    callMain: (args: string[]) => number
    FS: {
      writeFile: (name: string, data: Uint8Array) => void
      readFile: (name: string) => Uint8Array
    }
  }
  export default function createModule(options: Options): Promise<Qpdf>
}
