# Third-Party Notices

Spectre bundles or embeds the following third-party components:

- **PlantUML** (`@plantuml/core` `1.2026.10`, vendored browser runtime) — MIT. Includes the Wasm-free Graphviz bundle generated from Viz.js with Binaryen `wasm2js`. See `dist/webview/vendor/plantuml/LICENSE` and the notices below.
- **Swagger UI** (`swagger-ui-dist`) — Apache-2.0.
- **Mermaid** (`mermaid@11.15.0`) — MIT. Copyright (c) 2014 - 2022 Knut Sveidqvist and contributors.
- **DBML parser** (`@dbml/core`) — see package license.
- **marked**, **highlight.js**, **DOMPurify**, **Lit**, **RxJS**, **d3-zoom**, **js-yaml**, **yaml** — see their respective licenses.
- **TextMate grammars** — PlantUML grammar vendored from `jebbs/vscode-plantuml` (MIT); Mermaid grammar vendored from `bpruitt-goddard/vscode-mermaid-syntax-highlight` v1.8.1 (MIT); DBML grammar derived from `dbdiagram/dbdiagram-vscode`. See the notices below.

## PlantUML engine — `vendor/plantuml/*`

- **Source:** [plantuml/plantuml](https://github.com/plantuml/plantuml) via [`@plantuml/core`](https://www.npmjs.com/package/@plantuml/core) `1.2026.10` (`plantuml.js`, `themes.js`, `openiconic.js`, `emoji.js`)
- **Author:** Arnaud Roques and PlantUML contributors
- **License:** MIT

```text
MIT License

Copyright (c) 2009-2024, Arnaud Roques

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Viz.js / Graphviz — `vendor/plantuml/viz-global-nowasm.js`

- **Source:** Viz.js `3.24.0` ([mdaines/viz.js](https://github.com/mdaines/viz.js)), bundled as `viz-global.js` by `@plantuml/core` and translated to pure JavaScript with Binaryen (`wasm2js`)
- **Author:** Michael Daines
- **License:** MIT (Viz.js)

```text
Copyright (c) 2014-2018 Michael Daines

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
```

The Viz.js distribution contains Graphviz (https://www.graphviz.org, Eclipse Public License 2.0) and Expat (https://libexpat.github.io, MIT) in object code form.

The `@plantuml/core` distribution also includes or leverages third-party components listed in its upstream `LICENSE` file, including OpenIconic, Archi sprites, AWS PlantUML, PlantUML icon font sprites, ASCIIMathML, CafeUndZopfli, Brotli, puml-themes, and Twemoji.

## PlantUML TextMate grammar — `syntaxes/plantuml.tmLanguage`, `syntaxes/markdown-plantuml.tmLanguage.json`

- **Source:** [jebbs/vscode-plantuml](https://github.com/qjebbs/vscode-plantuml) (`syntaxes/plantuml.tmLanguage`, scope `source.wsd`)
- **Author:** jebbs
- **License:** MIT

```text
The MIT License (MIT)

Copyright (c) 2016 jebbs

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
associated documentation files (the "Software"), to deal in the Software without restriction, including
without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the
following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions
of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED
TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL
THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
DEALINGS IN THE SOFTWARE.
```

## Mermaid TextMate grammar — `syntaxes/mermaid.tmLanguage.json`, `syntaxes/markdown-mermaid.tmLanguage.json`

- **Source:** [bpruitt-goddard/vscode-mermaid-syntax-highlight](https://github.com/bpruitt-goddard/vscode-mermaid-syntax-highlight) (`v1.8.1`, scopes `source.mermaid` and `markdown.mermaid.codeblock`)
- **Author:** Brian Pruitt-Goddard
- **License:** MIT

```text
MIT License

Copyright (c) 2018 Brian Pruitt-Goddard

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
