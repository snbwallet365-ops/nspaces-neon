// @ts-nocheck
/**
 * Universal file reader for the chat composer.
 *
 * Runs entirely in the browser so nothing is uploaded anywhere until the
 * message is sent. Every file becomes an Attachment with:
 *   - kind: what it is (image | pdf | zip | doc | sheet | text | audio | video | other)
 *   - text: extracted text the model can read (may be empty for pure media)
 *   - dataUrl: a downscaled preview for images (also used as vision input)
 *   - note: a plain sentence explaining what was and was not read
 */

export type FileKind = "image" | "pdf" | "zip" | "doc" | "sheet" | "text" | "audio" | "video" | "other";

export interface Attachment {
  id: string;
  name: string;
  size: number;
  mime: string;
  kind: FileKind;
  text: string;
  dataUrl?: string;
  pages?: number;
  entries?: number;
  note?: string;
}

export const MAX_FILE_BYTES = 40 * 1024 * 1024;
export const MAX_TEXT_CHARS = 60000;

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|ts|tsx|js|jsx|mjs|cjs|html|htm|css|scss|py|rb|go|rs|java|kt|swift|c|cc|cpp|h|hpp|cs|php|sql|xml|yml|yaml|toml|ini|env|log|sh|bat|ps1|svg|vue|svelte)$/i;
const SKIP_DIRS = /(^|\/)(node_modules|\.git|\.next|dist|build|__MACOSX|\.DS_Store)(\/|$)/i;

const uid = () => "f_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export function kindOf(name: string, mime: string): FileKind {
  const n = name.toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|avif|heic|heif)$/.test(n)) return "image";
  if (mime === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (/zip|compressed/.test(mime) || /\.(zip|jar|apk|ipa|docx|xlsx|pptx)$/.test(n)) {
    if (/\.docx$/.test(n)) return "doc";
    if (/\.xlsx$/.test(n)) return "sheet";
    if (/\.pptx$/.test(n)) return "doc";
    return "zip";
  }
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|ogg|flac|aac)$/.test(n)) return "audio";
  if (mime.startsWith("video/") || /\.(mp4|mov|webm|mkv|avi)$/.test(n)) return "video";
  if (mime.startsWith("text/") || TEXT_EXT.test(n) || /json|xml|javascript|typescript/.test(mime)) return "text";
  return "other";
}

export function prettySize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/** Downscale an image so a phone photo does not become a 12 MB request. */
async function readImage(file: File): Promise<{ dataUrl: string; w: number; h: number }> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("This image format cannot be decoded here"));
      el.src = url;
    });
    const max = 1600;
    const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas is unavailable");
    ctx.drawImage(img, 0, 0, w, h);
    const keepPng = file.type === "image/png" && file.size < 600_000;
    return { dataUrl: canvas.toDataURL(keepPng ? "image/png" : "image/jpeg", 0.82), w, h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

let pdfReady: Promise<any> | null = null;
async function pdfjs() {
  if (!pdfReady) {
    pdfReady = (async () => {
      const lib: any = await import("pdfjs-dist");
      try {
        const worker: any = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
        lib.GlobalWorkerOptions.workerSrc = worker.default;
      } catch {
        lib.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${lib.version}/build/pdf.worker.min.mjs`;
      }
      return lib;
    })();
  }
  return pdfReady;
}

async function readPdf(file: File): Promise<{ text: string; pages: number; scanned: boolean }> {
  const lib = await pdfjs();
  const buf = await file.arrayBuffer();
  const doc = await lib.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages = doc.numPages;
  let out = "";
  const limit = Math.min(pages, 80);
  for (let p = 1; p <= limit; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();
    const line = content.items.map((it: any) => it.str).join(" ").replace(/\s+/g, " ").trim();
    if (line) out += `\n--- page ${p} ---\n${line}`;
    if (out.length > MAX_TEXT_CHARS) break;
  }
  return { text: out.trim(), pages, scanned: out.trim().length < 40 };
}

async function loadZip(file: File) {
  const mod: any = await import("jszip");
  const JSZip = mod.default || mod;
  return JSZip.loadAsync(await file.arrayBuffer());
}

function xmlText(xml: string): string {
  return xml
    .replace(/<w:p[ >]/g, "\n<w:p ")
    .replace(/<a:p[ >]/g, "\n<a:p ")
    .replace(/<\/w:tc>/g, "\t")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function readOffice(file: File, kind: FileKind): Promise<string> {
  const zip = await loadZip(file);
  const n = file.name.toLowerCase();
  if (n.endsWith(".docx")) {
    const f = zip.file("word/document.xml");
    return f ? xmlText(await f.async("string")) : "";
  }
  if (n.endsWith(".pptx")) {
    const slides = Object.keys(zip.files).filter((k) => /^ppt\/slides\/slide\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D/g, "")) - parseInt(b.replace(/\D/g, "")));
    let out = "";
    for (let i = 0; i < slides.length; i++) out += `\n--- slide ${i + 1} ---\n${xmlText(await zip.file(slides[i]).async("string"))}`;
    return out.trim();
  }
  if (n.endsWith(".xlsx")) {
    const shared = zip.file("xl/sharedStrings.xml");
    const strings = shared ? (await shared.async("string")).match(/<t[^>]*>([^<]*)<\/t>/g)?.map((s: string) => s.replace(/<[^>]+>/g, "")) ?? [] : [];
    const sheets = Object.keys(zip.files).filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort();
    let out = "";
    for (let i = 0; i < Math.min(sheets.length, 6); i++) {
      const xml = await zip.file(sheets[i]).async("string");
      const rows = xml.match(/<row[^>]*>[\s\S]*?<\/row>/g) || [];
      out += `\n--- sheet ${i + 1} ---\n`;
      for (const row of rows.slice(0, 400)) {
        const cells = (row.match(/<c [^>]*>[\s\S]*?<\/c>/g) || []).map((c: string) => {
          const v = (c.match(/<v>([^<]*)<\/v>/) || [])[1] ?? "";
          return /t="s"/.test(c) ? strings[parseInt(v, 10)] ?? "" : v;
        });
        out += cells.join(" | ") + "\n";
      }
    }
    return out.trim();
  }
  return "";
}

async function readZip(file: File): Promise<{ text: string; entries: number; read: number }> {
  const zip = await loadZip(file);
  const names = Object.keys(zip.files).filter((k) => !zip.files[k].dir && !SKIP_DIRS.test(k));
  let text = `Archive contents (${names.length} files):\n` + names.slice(0, 200).map((n) => `  ${n}`).join("\n");
  let read = 0;
  for (const name of names) {
    if (text.length > MAX_TEXT_CHARS) break;
    if (!TEXT_EXT.test(name)) continue;
    const entry = zip.file(name);
    if (!entry) continue;
    const body: string = await entry.async("string");
    if (/\u0000/.test(body.slice(0, 400))) continue;
    text += `\n\n=== ${name} ===\n${body.slice(0, 6000)}`;
    read++;
  }
  return { text, entries: names.length, read };
}

export async function readFile(file: File): Promise<Attachment> {
  const kind = kindOf(file.name, file.type || "");
  const base: Attachment = { id: uid(), name: file.name, size: file.size, mime: file.type || "application/octet-stream", kind, text: "" };

  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`${file.name} is ${prettySize(file.size)}. The limit is ${prettySize(MAX_FILE_BYTES)}.`);
  }
  if (file.size === 0) throw new Error(`${file.name} is empty.`);

  try {
    if (kind === "image") {
      const img = await readImage(file);
      return { ...base, dataUrl: img.dataUrl, note: `Image ${img.w}x${img.h}, sent as a picture the model can see.` };
    }
    if (kind === "pdf") {
      const r = await readPdf(file);
      return {
        ...base,
        text: r.text.slice(0, MAX_TEXT_CHARS),
        pages: r.pages,
        note: r.scanned
          ? `${r.pages} pages, but no selectable text. It looks scanned, so the text could not be read.`
          : `${r.pages} pages read.`,
      };
    }
    if (kind === "doc" || kind === "sheet") {
      const t = await readOffice(file, kind);
      return { ...base, text: t.slice(0, MAX_TEXT_CHARS), note: t ? "Document text read." : "Opened, but no text was found inside." };
    }
    if (kind === "zip") {
      const r = await readZip(file);
      return { ...base, text: r.text.slice(0, MAX_TEXT_CHARS), entries: r.entries, note: `Unpacked ${r.entries} files, read ${r.read} text files.` };
    }
    if (kind === "text") {
      const t = await file.text();
      return { ...base, text: t.slice(0, MAX_TEXT_CHARS), note: t.length > MAX_TEXT_CHARS ? "Long file, first part read." : "Read in full." };
    }
    if (kind === "audio" || kind === "video") {
      return { ...base, note: `${kind === "audio" ? "Audio" : "Video"} attached by name only. Its content is not transcribed here.` };
    }
    return { ...base, note: "Attached by name only. This format cannot be read in the browser." };
  } catch (e: any) {
    const msg = String(e?.message || "unreadable");
    if (kind === "zip" || kind === "doc" || kind === "sheet") throw new Error(`${file.name} could not be opened (${msg}). It may be corrupt or password protected.`);
    throw new Error(`${file.name}: ${msg}`);
  }
}

/** Text block handed to the model for one attachment. */
export function attachmentPrompt(a: Attachment): string {
  const head = `\n\n[Attached ${a.kind}: ${a.name}, ${prettySize(a.size)}${a.pages ? `, ${a.pages} pages` : ""}]`;
  if (a.kind === "image") return `${head}\n(The image is attached as a picture.)`;
  if (!a.text) return `${head}\n(${a.note || "No readable text."})`;
  return `${head}\n${a.text.slice(0, MAX_TEXT_CHARS)}`;
}
