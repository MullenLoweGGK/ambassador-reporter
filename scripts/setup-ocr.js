/**
 * setup-ocr.js
 *
 * Copies Tesseract WASM + worker files from node_modules into /public/tesseract/
 * and downloads the English language model into /public/tessdata/.
 *
 * Run automatically via `postinstall` or manually with `npm run setup:ocr`.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");

const ROOT = path.resolve(__dirname, "..");

// ── 1. WASM core + worker ──────────────────────────────────────────────────

const TESSERACT_DEST = path.join(ROOT, "public", "tesseract");
const CORE_SRC = path.join(ROOT, "node_modules", "tesseract.js-core");
const WORKER_SRC = path.join(
  ROOT,
  "node_modules",
  "tesseract.js",
  "dist",
  "worker.min.js"
);

fs.mkdirSync(TESSERACT_DEST, { recursive: true });

// Copy all WASM variants
const coreFiles = fs
  .readdirSync(CORE_SRC)
  .filter((f) => f.startsWith("tesseract-core") && (f.endsWith(".wasm") || f.endsWith(".wasm.js")));

let copied = 0;
for (const file of coreFiles) {
  const dest = path.join(TESSERACT_DEST, file);
  if (!fs.existsSync(dest)) {
    fs.copyFileSync(path.join(CORE_SRC, file), dest);
    copied++;
  }
}

// Copy worker script
const workerDest = path.join(TESSERACT_DEST, "worker.min.js");
if (!fs.existsSync(workerDest)) {
  fs.copyFileSync(WORKER_SRC, workerDest);
  copied++;
}

if (copied > 0) {
  console.log(`[setup-ocr] Copied ${copied} Tesseract asset(s) → public/tesseract/`);
} else {
  console.log("[setup-ocr] Tesseract WASM assets already present, skipping.");
}

// ── 2. Language model ──────────────────────────────────────────────────────

const TESSDATA_DIR = path.join(ROOT, "public", "tessdata");
const LANG_FILE = path.join(TESSDATA_DIR, "eng.traineddata.gz");
const LANG_URL =
  "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz";

fs.mkdirSync(TESSDATA_DIR, { recursive: true });

if (fs.existsSync(LANG_FILE) && fs.statSync(LANG_FILE).size > 100_000) {
  console.log("[setup-ocr] Language model already present, skipping download.");
  process.exit(0);
}

console.log("[setup-ocr] Downloading eng.traineddata.gz (~2.8 MB)…");

function download(url, dest, redirects = 0) {
  if (redirects > 5) {
    console.error("[setup-ocr] Too many redirects. Download manually:");
    console.error(`  curl -L "${LANG_URL}" -o public/tessdata/eng.traineddata.gz`);
    process.exit(1);
  }

  const file = fs.createWriteStream(dest);
  https
    .get(url, (res) => {
      if (res.statusCode === 301 || res.statusCode === 302) {
        file.close();
        fs.unlinkSync(dest);
        return download(res.headers.location, dest, redirects + 1);
      }
      if (res.statusCode !== 200) {
        file.close();
        fs.unlinkSync(dest);
        console.error(
          `[setup-ocr] Download failed (HTTP ${res.statusCode}). Run manually:\n  curl -L "${LANG_URL}" -o public/tessdata/eng.traineddata.gz`
        );
        process.exit(1);
      }
      res.pipe(file);
      file.on("finish", () => {
        file.close();
        const size = (fs.statSync(dest).size / 1024 / 1024).toFixed(1);
        console.log(`[setup-ocr] Downloaded eng.traineddata.gz (${size} MB) → public/tessdata/`);
      });
    })
    .on("error", (err) => {
      fs.unlink(dest, () => {});
      console.error(
        `[setup-ocr] Network error: ${err.message}\nRun manually:\n  curl -L "${LANG_URL}" -o public/tessdata/eng.traineddata.gz`
      );
      process.exit(1);
    });
}

download(LANG_URL, LANG_FILE);
