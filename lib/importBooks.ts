/**
 * "Bring in my books": reads the book lists people download from Audible and
 * Kindle (through Amazon's "Request your data" page) and turns them into a
 * simple list of books. Everything here runs in the reader's browser; the
 * file is never sent anywhere.
 *
 * Amazon doesn't document these files and changes them from time to time, so
 * the reading is deliberately forgiving: it looks for columns that sound like
 * a title, an author, a finished flag and a date, whatever they are called.
 */

export type ImportSource = "audible" | "kindle"

export type FoundBook = {
  /** Stable key for this list: ASIN when the file has one, else title + author */
  key: string
  title: string
  /** Empty when the file has no author (Amazon's Kindle list); looked up later */
  author: string
  source: ImportSource
  /** The file says it was finished (Audible's library does) */
  finished: boolean
  /** "2024-03" when the file gives a purchase or added date */
  acquired?: string
  asin?: string
}

/** What is saved with the reader's data for each book they kept */
export type ImportedBook = {
  /** The shelf's book id: `${title}-${author}` */
  id: string
  title: string
  author: string
  source: ImportSource
  acquired?: string
  importedAt: string
}

export const SOURCE_LABEL: Record<ImportSource, string> = {
  audible: "Audible",
  kindle: "Kindle",
}

// ---------------------------------------------------------------------------
// CSV

/** Splits CSV text into rows of cells (handles quotes, commas and line breaks inside quotes) */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ""
  let inQuotes = false
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (inQuotes) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          cell += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ",") {
      row.push(cell)
      cell = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && s[i + 1] === "\n") i++
      row.push(cell)
      if (row.some((c) => c.trim() !== "")) rows.push(row)
      row = []
      cell = ""
    } else {
      cell += ch
    }
  }
  row.push(cell)
  if (row.some((c) => c.trim() !== "")) rows.push(row)
  return rows
}

type Columns = {
  title: number
  author: number
  asin: number
  finished: number
  date: number
  kind: number
}

const squash = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "")

function findColumn(headers: string[], names: string[]): number {
  const squashed = headers.map(squash)
  for (const name of names) {
    const i = squashed.indexOf(name)
    if (i >= 0) return i
  }
  return -1
}

function columnsOf(headers: string[]): Columns {
  return {
    title: findColumn(headers, ["title", "producttitle", "productname", "booktitle", "name", "contenttitle"]),
    author: findColumn(headers, ["author", "authors", "authorname", "authornames", "primaryauthor", "authorlf", "creator", "creators", "contributor", "contributors"]),
    asin: findColumn(headers, ["asin", "productasin", "bookasin", "contentasin"]),
    finished: findColumn(headers, ["isfinished", "finished", "listeningstatus", "readstatus", "status", "exclusiveshelf", "percentcomplete", "percentread", "progress"]),
    date: findColumn(headers, [
      "purchasedate", "dateadded", "dateacquired", "acquireddate", "orderdate", "datepurchased",
      "purchasedatetime", "acquisitiondate", "librarydateadded", "creationdate",
    ]),
    kind: findColumn(headers, ["contenttype", "productgroup", "itemtype", "category", "format", "binding", "mediatype", "producttype", "digitalordertype"]),
  }
}

function isFinishedValue(value: string): boolean {
  const v = value.trim().toLowerCase()
  if (!v) return false
  if (["true", "yes", "y", "1", "finished", "read", "complete", "completed"].includes(v)) return true
  const pct = parseFloat(v.replace("%", ""))
  if (!Number.isNaN(pct) && /%|\d/.test(v) && pct >= 95 && pct <= 100) return true
  return false
}

function monthOf(value: string): string | undefined {
  const m = value.match(/(\d{4})[-/.](\d{1,2})/)
  if (m) {
    const month = Number(m[2])
    if (month >= 1 && month <= 12) return `${m[1]}-${String(month).padStart(2, "0")}`
  }
  // US style 3/14/2024
  const us = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/)
  if (us) {
    const month = Number(us[1])
    if (month >= 1 && month <= 12) return `${us[3]}-${String(month).padStart(2, "0")}`
  }
  return undefined
}

/** Kindle rows that aren't books (apps, music, video) are left out when the file says what each row is */
function isBookKind(value: string, source: ImportSource): boolean {
  const v = value.toLowerCase()
  if (!v.trim()) return true
  if (/podcast/.test(v)) return false
  if (source === "audible") return true
  return /book|kindle|ebook|e-book|audio/.test(v)
}

// ---------------------------------------------------------------------------
// Titles and authors

/** Takes shop wording off a title: "(Kindle Edition)", "(Unabridged)", ": A Novel", "(Series Book 3)" */
export function cleanImportedTitle(raw: string): string {
  let t = raw.replace(/\s+/g, " ").trim()
  const noise = /\s*[([]\s*(kindle edition|kindle|ebook|e-book|unabridged|abridged|audible audio edition|audiobook|[^)\]]*\b(book|volume|vol\.?)\s*\d+[^)\]]*|[^)\]]*#\s*\d+[^)\]]*)\s*[)\]]\s*$/i
  for (let i = 0; i < 4 && noise.test(t); i++) t = t.replace(noise, "").trim()
  t = t.replace(/\s*[:-]\s*a novel\s*$/i, "").trim()
  t = t.replace(/\s*,\s*a novel\s*$/i, "").trim()
  return t || raw.trim()
}

/** "Miller, Madeline" → "Madeline Miller"; "Jane Doe, John Roe" → "Jane Doe" */
export function firstAuthor(raw: string): string {
  let v = raw.replace(/\s+/g, " ").trim()
  if (!v) return ""
  v = v.split(/;|\s&\s|\band\b(?=\s+[A-Z])/)[0].trim()
  if (v.includes(",")) {
    const parts = v.split(",").map((p) => p.trim()).filter(Boolean)
    if (parts.length === 2 && !/\s/.test(parts[0]) && parts[1].split(" ").length <= 2 && !/^(jr|sr|ii|iii|phd)\.?$/i.test(parts[1])) {
      v = `${parts[1]} ${parts[0]}`
    } else {
      v = parts[0]
    }
  }
  return v.replace(/^by\s+/i, "").trim()
}

/** Lower case, no punctuation, no leading "the"/"a", no subtitle: for matching titles */
export function titleKey(title: string): string {
  return cleanImportedTitle(title)
    .toLowerCase()
    .split(/[:(]/)[0]
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]/g, " ")
    .replace(/^\s*(the|a|an)\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
}

/** Name words in order, so "Kate Atkinson" and "Atkinson, Kate" match */
export function authorKey(author: string): string {
  return author
    .toLowerCase()
    .replace(/[^a-z ]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1)
    .sort()
    .join(" ")
}

export function sameBook(a: { title: string; author: string }, b: { title: string; author: string }): boolean {
  return titleKey(a.title) === titleKey(b.title) && authorKey(a.author) === authorKey(b.author)
}

// ---------------------------------------------------------------------------
// Reading files

/** Books from one CSV file; empty when the file has no title column */
export function booksFromCsv(text: string, source: ImportSource): FoundBook[] {
  const rows = parseCsv(text)
  if (rows.length < 2) return []
  const cols = columnsOf(rows[0])
  if (cols.title < 0) return []
  const found: FoundBook[] = []
  for (const row of rows.slice(1)) {
    const rawTitle = (row[cols.title] || "").trim()
    if (!rawTitle) continue
    if (cols.kind >= 0 && !isBookKind(row[cols.kind] || "", source)) continue
    const title = cleanImportedTitle(rawTitle)
    const author = cols.author >= 0 ? firstAuthor(row[cols.author] || "") : ""
    const asin = cols.asin >= 0 ? (row[cols.asin] || "").trim() || undefined : undefined
    found.push({
      key: asin || `${titleKey(title)}|${authorKey(author)}`,
      title,
      author,
      source,
      finished: cols.finished >= 0 ? isFinishedValue(row[cols.finished] || "") : false,
      acquired: cols.date >= 0 ? monthOf(row[cols.date] || "") : undefined,
      asin,
    })
  }
  return found
}

const TITLE_KEYS = ["title", "producttitle", "productname", "booktitle", "contenttitle"]
const AUTHOR_KEYS = ["author", "authors", "authorname", "authornames", "primaryauthor"]
const ASIN_KEYS = ["asin", "productasin", "contentasin"]

/** Books from a JSON file: any object with a title (and ideally an ASIN), however deep */
export function booksFromJson(text: string, source: ImportSource): FoundBook[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return []
  }
  const found: FoundBook[] = []
  const visit = (node: unknown, depth: number) => {
    if (depth > 8 || node == null || typeof node !== "object") return
    if (Array.isArray(node)) {
      node.forEach((n) => visit(n, depth + 1))
      return
    }
    const entries = Object.entries(node as Record<string, unknown>)
    const pick = (keys: string[]) => {
      const hit = entries.find(([k, v]) => keys.includes(squash(k)) && typeof v === "string" && v.trim())
      return hit ? String(hit[1]).trim() : ""
    }
    const rawTitle = pick(TITLE_KEYS)
    const asin = pick(ASIN_KEYS)
    if (rawTitle && asin) {
      const rawAuthor = entries.find(([k]) => AUTHOR_KEYS.includes(squash(k)))?.[1]
      const author = firstAuthor(Array.isArray(rawAuthor) ? String(rawAuthor[0] ?? "") : typeof rawAuthor === "string" ? rawAuthor : "")
      const title = cleanImportedTitle(rawTitle)
      found.push({ key: asin, title, author, source, finished: false, asin })
      return
    }
    entries.forEach(([, v]) => visit(v, depth + 1))
  }
  visit(data, 0)
  return found
}

/** One entry per book: ASIN first, then title + author. Keeps the finished flag and earliest date. */
export function mergeFound(lists: FoundBook[][]): FoundBook[] {
  const byKey = new Map<string, FoundBook>()
  const byTitle = new Map<string, FoundBook>()
  for (const book of lists.flat()) {
    const tKey = `${titleKey(book.title)}|${authorKey(book.author)}`
    const existing = byKey.get(book.key) || byTitle.get(tKey)
    if (existing) {
      existing.finished = existing.finished || book.finished
      if (!existing.author && book.author) existing.author = book.author
      if (book.acquired && (!existing.acquired || book.acquired < existing.acquired)) existing.acquired = book.acquired
      continue
    }
    const copy = { ...book }
    byKey.set(book.key, copy)
    byTitle.set(tKey, copy)
  }
  return Array.from(byKey.values()).filter((b) => titleKey(b.title).length > 0)
}

/** Files in an Amazon zip worth reading first, by name */
export function isLikelyBookListFile(path: string, source: ImportSource): boolean {
  const p = path.toLowerCase()
  if (source === "audible") return /library/.test(p) && p.endsWith(".csv")
  return /digital items|digital\.content\.ownership|ownership|kindle.*(library|ownership|unified)|digitalitems/.test(p)
}

/**
 * Reads every file the person dropped (CSV, JSON, or files taken out of a zip)
 * and returns one list. Files named like Amazon's book lists are used first;
 * other files are only used when those give nothing.
 */
export function booksFromFiles(files: { path: string; text: string }[], source: ImportSource): FoundBook[] {
  const read = (f: { path: string; text: string }) =>
    f.path.toLowerCase().endsWith(".json") ? booksFromJson(f.text, source) : booksFromCsv(f.text, source)
  const likely = files.filter((f) => isLikelyBookListFile(f.path, source))
  const fromLikely = mergeFound(likely.map(read))
  if (fromLikely.length > 0) return fromLikely
  return mergeFound(files.map(read))
}

/** Which app a file probably came from, by its name; null when it can't tell */
export function guessSource(fileName: string): ImportSource | null {
  const n = fileName.toLowerCase()
  if (n.includes("audible")) return "audible"
  if (n.includes("kindle") || n.includes("digital")) return "kindle"
  return null
}

// ---------------------------------------------------------------------------
// Zip files (Amazon sends Audible.zip / Kindle.zip)

type ZipEntry = { path: string; method: number; compressedSize: number; size: number; offset: number }

function zipEntries(bytes: Uint8Array): ZipEntry[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  // End of central directory: last 22 bytes plus up to 64 KB of comment
  let eocd = -1
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65535); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error("not-a-zip")
  let count = view.getUint16(eocd + 10, true)
  let dirOffset = view.getUint32(eocd + 16, true)
  // Zip64 (very large exports)
  if (dirOffset === 0xffffffff || count === 0xffff) {
    const locator = eocd - 20
    if (locator >= 0 && view.getUint32(locator, true) === 0x07064b50) {
      const z64 = Number(view.getBigUint64(locator + 8, true))
      count = Number(view.getBigUint64(z64 + 32, true))
      dirOffset = Number(view.getBigUint64(z64 + 48, true))
    }
  }
  const decoder = new TextDecoder()
  const entries: ZipEntry[] = []
  let p = dirOffset
  for (let n = 0; n < count && p + 46 <= bytes.length; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    let compressedSize = view.getUint32(p + 20, true)
    let size = view.getUint32(p + 24, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    let offset = view.getUint32(p + 42, true)
    const path = decoder.decode(bytes.subarray(p + 46, p + 46 + nameLen))
    // Zip64 sizes live in the extra field
    let e = p + 46 + nameLen
    const extraEnd = e + extraLen
    while (e + 4 <= extraEnd) {
      const id = view.getUint16(e, true)
      const len = view.getUint16(e + 2, true)
      if (id === 0x0001) {
        let q = e + 4
        if (size === 0xffffffff) { size = Number(view.getBigUint64(q, true)); q += 8 }
        if (compressedSize === 0xffffffff) { compressedSize = Number(view.getBigUint64(q, true)); q += 8 }
        if (offset === 0xffffffff) { offset = Number(view.getBigUint64(q, true)) }
      }
      e += 4 + len
    }
    entries.push({ path, method, compressedSize, size, offset })
    p = extraEnd + commentLen
  }
  return entries
}

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** The CSV and JSON files inside a zip, as text (nested zips are opened too) */
export async function textFilesFromZip(bytes: Uint8Array, depth = 0): Promise<{ path: string; text: string }[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  const out: { path: string; text: string }[] = []
  for (const entry of zipEntries(bytes)) {
    const lower = entry.path.toLowerCase()
    const wanted = lower.endsWith(".csv") || lower.endsWith(".json") || (lower.endsWith(".zip") && depth < 2)
    if (!wanted || entry.path.endsWith("/") || entry.size > 60 * 1024 * 1024) continue
    if (view.getUint32(entry.offset, true) !== 0x04034b50) continue
    const nameLen = view.getUint16(entry.offset + 26, true)
    const extraLen = view.getUint16(entry.offset + 28, true)
    const start = entry.offset + 30 + nameLen + extraLen
    const raw = bytes.subarray(start, start + entry.compressedSize)
    let data: Uint8Array
    if (entry.method === 0) data = raw
    else if (entry.method === 8) data = await inflateRaw(raw)
    else continue
    if (lower.endsWith(".zip")) {
      try {
        const inner = await textFilesFromZip(data, depth + 1)
        out.push(...inner.map((f) => ({ path: `${entry.path}/${f.path}`, text: f.text })))
      } catch {
        // not a readable zip: skip it
      }
      continue
    }
    out.push({ path: entry.path, text: decoder.decode(data) })
  }
  return out
}

// ---------------------------------------------------------------------------
// After the review

export type ReviewChoice = "read" | "owned" | "skip"

/** The shelf id the rest of the app uses for read marks, ratings and notes */
export function shelfId(title: string, author: string): string {
  return `${title}-${author}`
}

/** Authors worth suggesting to follow: most books first, ties by name */
export function authorCounts(books: { author: string }[]): { author: string; count: number }[] {
  const counts = new Map<string, { author: string; count: number }>()
  for (const b of books) {
    if (!b.author) continue
    const key = authorKey(b.author)
    const hit = counts.get(key)
    if (hit) hit.count++
    else counts.set(key, { author: b.author, count: 1 })
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.author.localeCompare(b.author))
}
