declare module 'libheif-js/libheif-wasm/libheif-bundle.mjs' {
  interface HeifImage {
    get_width: () => number
    get_height: () => number
    display: (target: ImageData, done: (result: ImageData | null) => void) => void
  }
  interface Heif {
    HeifDecoder: new () => { decode: (data: Uint8Array) => HeifImage[] }
  }
  export default function load(): Heif | Promise<Heif>
}
