# Third-party notices

Hugo Converter is released under the [MIT License](./LICENSE). The published app includes these third-party components:

| Component | License | Use |
| --- | --- | --- |
| [Next.js](https://github.com/vercel/next.js) | MIT | Web framework |
| [React](https://github.com/facebook/react) | MIT | User interface |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) | MIT | Styles |
| [Lucide](https://github.com/lucide-icons/lucide) | ISC | Icons |
| [Simple Icons](https://github.com/simple-icons/simple-icons) | CC0 1.0 | Platform logos |
| [Mediabunny](https://github.com/Vanilagy/mediabunny) | MPL 2.0 | Reading and writing audio and video |
| [@mediabunny/mp3-encoder](https://github.com/Vanilagy/mediabunny) | MPL 2.0 | MP3 encoder |
| [LAME](https://lame.sourceforge.io) | LGPL 2.0 | MP3 encoding engine, compiled to WebAssembly |
| [jSquash](https://github.com/jamsinclair/jSquash) | Apache 2.0 | Image encoders for the browser |
| [MozJPEG](https://github.com/mozilla/mozjpeg) | IJG and BSD 3-Clause | JPEG encoder |
| [libwebp](https://chromium.googlesource.com/webm/libwebp) | BSD 3-Clause | WebP encoder |
| [libavif](https://github.com/AOMediaCodec/libavif) and [libaom](https://aomedia.googlesource.com/aom) | BSD 2-Clause | AVIF encoder |
| [OxiPNG](https://github.com/oxipng/oxipng) | MIT | PNG compression |
| [resize](https://github.com/PistonDevelopers/resize) | MIT | Image resizing |
| [libheif-js](https://github.com/catdad-experiments/libheif-js) | LGPL 3.0 | Reading HEIC images |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime) | MIT | Running the background model |
| [ormbg](https://huggingface.co/schirrmacher/ormbg) | Apache 2.0 | Background removal model |
| [LibreOffice](https://www.libreoffice.org) | MPL 2.0 | Converting Word files |
| [libreoffice-document-converter](https://github.com/matbeedotcom/libreoffice-document-converter) | MPL 2.0 | LibreOffice for the browser |
| [PDF.js](https://github.com/mozilla/pdf.js) | Apache 2.0 | Reading PDF files |
| [qpdf](https://github.com/qpdf/qpdf) | Apache 2.0 | Joining and protecting PDF files |
| [qpdf-wasm](https://github.com/neslinesli93/qpdf-wasm) | ISC | qpdf for the browser |
| [docx](https://github.com/dolanmiu/docx) | MIT | Writing Word files |
| [fflate](https://github.com/101arrowz/fflate) | MIT | Opening and saving Word files |
| [js-cfb](https://github.com/SheetJS/js-cfb) | Apache 2.0 | Container of protected Word files |
| [noble-hashes](https://github.com/paulmillr/noble-hashes) | MIT | Hashes for passwords |
| [Mona Sans](https://github.com/github/mona-sans) | OFL 1.1 | Typeface |

Mediabunny, LAME and libheif are used without changes. LibreOffice includes the Carlito, Caladea, Liberation, DejaVu and other fonts, under open licenses. The build changes its loader, `soffice.js`, to start with more threads, and leaves out the files that only its other programs use. It also copies some of those fonts to measure the text of PDF files. See [`scripts/engines.mjs`](./scripts/engines.mjs).

The source code of every component is available at the links above.

YouTube, SoundCloud and Spotify are trademarks of their respective owners. This project is not affiliated with them.
