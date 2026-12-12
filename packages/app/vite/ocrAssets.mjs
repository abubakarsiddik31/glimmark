import { createReadStream, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename } from "node:path";

const require = createRequire(import.meta.url);

/**
 * The files text recognition needs, served from the app's own origin under `<base>ocr/`:
 * the Tesseract worker, the three wasm cores (the browser picks the fastest it supports) and the
 * English model. Nothing is fetched from a third party and recognition works offline.
 */
function ocrFiles() {
  const core = (name) => require.resolve(`tesseract.js-core/${name}.wasm.js`);
  return [
    ["worker.min.js", require.resolve("tesseract.js/dist/worker.min.js")],
    ["core/tesseract-core-lstm.wasm.js", core("tesseract-core-lstm")],
    ["core/tesseract-core-simd-lstm.wasm.js", core("tesseract-core-simd-lstm")],
    ["core/tesseract-core-relaxedsimd-lstm.wasm.js", core("tesseract-core-relaxedsimd-lstm")],
    [
      "lang/eng.traineddata.gz",
      require.resolve("@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz"),
    ],
    ["LICENSE.tesseract.js.txt", require.resolve("tesseract.js/LICENSE.md")],
    ["LICENSE.tesseract.js-core.txt", require.resolve("tesseract.js-core/LICENSE")],
  ];
}

const TYPES = { ".js": "text/javascript", ".gz": "application/octet-stream", ".txt": "text/plain" };

/** Vite plugin: serve the recognition assets in dev and preview, and emit them in the build. */
export function glimmarkOcrAssets() {
  let base = "/";
  const files = ocrFiles();

  const serve = (req, res, next) => {
    const path = decodeURIComponent((req.url ?? "").split("?")[0]);
    const prefix = `${base.startsWith("/") ? base : "/"}ocr/`.replace(/\/{2,}/g, "/");
    if (!path.startsWith(prefix)) return next();
    const hit = files.find(([name]) => name === path.slice(prefix.length));
    if (!hit) return next();
    const ext = hit[0].slice(hit[0].lastIndexOf("."));
    res.setHeader("Content-Type", TYPES[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "public, max-age=3600");
    createReadStream(hit[1]).pipe(res);
  };

  return {
    name: "glimmark-ocr-assets",
    configResolved(config) {
      base = config.base;
    },
    configureServer(server) {
      server.middlewares.use(serve);
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve);
    },
    generateBundle() {
      for (const [name, file] of files) {
        this.emitFile({
          type: "asset",
          fileName: `ocr/${name}`,
          source: readFileSync(file),
          name: basename(name),
        });
      }
    },
  };
}
