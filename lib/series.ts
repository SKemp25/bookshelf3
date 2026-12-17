/**
 * Series: which series a book belongs to, its number, and what comes next.
 *
 * No single free source knows every series, so the server asks several
 * (Wikidata, Open Library, Google Books) and this file merges what they say.
 * The reader can also fix a book's series by hand; their fix always wins.
 */

/** One book in a series, as a source reports it. */
export type SeriesBook = {
  title: string
  /** Its number in the series, when a source says. */
  position: number | null
  /** Publication date ("2013", "2013-01-03"), or "" when unknown. */
  date: string
}

export type SeriesList = {
  name: string
  books: SeriesBook[]
  /** How many separate sources listed this series (more agreement, more trust). */
  sources?: number
}

/** What the reader set for one book: its series and number, or "not in a series". */
export type SeriesFix = { name: string; position: number | null } | { none: true }

/** One row of the series box. */
export type SeriesEntry = SeriesBook & {
  /** The id used for read / want lists, when this book is on the shelf. */
  bookId: string | null
  /** Not published yet. */
  upcoming: boolean
}

/** A shelf book's place in its series. */
export type BookSeries = {
  name: string
  position: number | null
  /**
   * How many books the series has. Only given when every number is known, none is
   * missing, and at least two sources list the series: one source alone often
   * stops a few books short.
   */
  total: number | null
  entries: SeriesEntry[]
}

type ShelfBook = { title: string; author: string; publishedDate?: string }

const bookIdOf = (b: ShelfBook) => `${b.title}-${b.author}`

/** Compares titles loosely: "The Cuckoo's Calling: A Cormoran Strike Novel" = "Cuckoo's Calling". */
export function titleKey(title: string): string {
  return title
    .toLowerCase()
    .replace(/\s*[:(\[].*$/, "")
    .replace(/&/g, "and")
    .replace(/^(the|a|an)\s+/, "")
    .replace(/[^a-z0-9]+/g, "")
}

/** Compares series names loosely: "The Slough House series" = "Slough House". */
export function seriesKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/^(the|a)\s+/, "")
    .replace(/\b(series|novels?|books?|trilogy|quartet|saga|sequence|mysteries|mystery|thrillers?)\b/g, "")
    .replace(/[^a-z0-9]+/g, "")
}

function toPosition(value: unknown): number | null {
  const n = typeof value === "number" ? value : parseFloat(String(value ?? ""))
  return Number.isFinite(n) && n > 0 && n < 1000 ? n : null
}

function yearOf(date: string): number {
  return parseInt(date, 10) || 0
}

function isPlaceholderTitle(title: string): boolean {
  return /^\s*(untitled|tba|tbc|tbd|book\s*\d+)\b/i.test(title) || !title.trim()
}

/** Wikidata SPARQL rows: bLabel, seriesLabel, ord, date. */
export function parseWikidata(json: any): SeriesList[] {
  const rows: any[] = json?.results?.bindings ?? []
  const lists: SeriesList[] = []
  for (const row of rows) {
    const name = row?.seriesLabel?.value
    const title = row?.bLabel?.value
    // Unlabelled items come back as their id ("Q123"); skip them
    if (!name || !title || /^Q\d+$/.test(name) || /^Q\d+$/.test(title)) continue
    lists.push({ name, books: [{ title, position: toPosition(row?.ord?.value), date: String(row?.date?.value ?? "").slice(0, 10) }] })
  }
  return mergeSeries(lists)
}

/** Open Library search docs with series_name / series_position / first_publish_year. */
export function parseOpenLibrary(json: any): SeriesList[] {
  const docs: any[] = json?.docs ?? []
  const lists: SeriesList[] = []
  for (const doc of docs) {
    const names: unknown[] = Array.isArray(doc?.series_name) ? doc.series_name : []
    const positions: unknown[] = Array.isArray(doc?.series_position) ? doc.series_position : []
    if (!doc?.title) continue
    names.forEach((name, i) => {
      if (typeof name !== "string" || !name.trim()) return
      lists.push({
        name,
        books: [{ title: String(doc.title), position: toPosition(positions[i]), date: doc.first_publish_year ? String(doc.first_publish_year) : "" }],
      })
    })
  }
  return mergeSeries(lists)
}

/**
 * Google Books volumes with volumeInfo.seriesInfo, plus the names from its series lookup
 * (seriesId → title).
 */
export function parseGoogle(items: any[], seriesNames: Map<string, string>): SeriesList[] {
  const lists: SeriesList[] = []
  for (const item of items ?? []) {
    const info = item?.volumeInfo
    const series = info?.seriesInfo?.volumeSeries?.[0]
    const name = series?.seriesId ? seriesNames.get(series.seriesId) : undefined
    if (!name || !info?.title) continue
    const position = toPosition(series?.orderNumber) ?? toPosition(info.seriesInfo?.bookDisplayNumber)
    lists.push({ name, books: [{ title: String(info.title), position, date: String(info.publishedDate ?? "") }] })
  }
  return mergeSeries(lists)
}

const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15,
}
const ORDINAL = `(?:${Object.keys(ORDINAL_WORDS).map((w) => `[${w[0]}${w[0].toUpperCase()}]${w.slice(1)}`).join("|")}|\\d{1,2}(?:st|nd|rd|th))`
const KIND = "(?:installment|instalment|book|novel|volume|entry|title|outing|adventure|mystery)"
const GROUP = "(?:series|trilogy|quartet|quintet|saga|sequence|novels|mysteries|books|cycle)"
// "the third installment in the Women of Troy series", "the 7th book in the bestselling Cormoran Strike series"
const DESCRIPTION_HINT = new RegExp(
  `\\b(${ORDINAL})\\s+${KIND}\\s+(?:in|of|to|from)\\s+(?:the\\s+|her\\s+|his\\s+)?(?:(?:bestselling|acclaimed|award-winning|beloved|much-loved|internationally|celebrated|critically|hit|Booker|Prize-winning|#1)\\s+)*` +
    `([A-Z][\\w'’.-]*(?:\\s+(?:of|the|and|in|[A-Z][\\w'’.-]*)){0,5}?)\\s+${GROUP}\\b`,
)
// "(Women of Troy, #3)", "(Cormoran Strike Book 8)", "(A Three Pines Mystery, 2)"
const BRACKET_HINT = /\(\s*(?:an?\s+)?([^()#,\d]+?)\s*(?:,\s*|\s+)(?:#|book\s*|no\.?\s*|vol(?:ume)?\.?\s*)?(\d{1,2})\s*\)/i
// Subtitle "Cormoran Strike Book 8"
const SUBTITLE_HINT = /^(?:an?\s+)?(.+?)\s+(?:book|novel|mystery|thriller|#)\s*(\d{1,2})$/i
// Subtitle "A Slough House Novel", "A Cormoran Strike Novel" (series, no number)
const SUBTITLE_NAME_HINT = /^an?\s+(.+?)\s+(?:novel|mystery|thriller)$/i
// Blurb "the new novel in the Slough House series" (series, no number)
const DESCRIPTION_NAME_HINT = /\b(?:new|latest|next|newest)\s+(?:novel|book|installment|instalment|thriller|mystery)\s+in\s+(?:the\s+)?(?:(?:bestselling|acclaimed|award-winning|beloved|much-loved|hit)\s+)*([A-Z][\w'’.-]*(?:\s+(?:of|the|and|[A-Z][\w'’.-]*)){0,4}?)\s+(?:series|novels|mysteries|books|saga)\b/

function ordinalValue(word: string): number | null {
  const w = word.toLowerCase()
  if (w in ORDINAL_WORDS) return ORDINAL_WORDS[w]
  const n = parseInt(w, 10)
  return Number.isFinite(n) ? n : null
}

/**
 * Finds a series name and number in a book's own title, subtitle or blurb, for series
 * that the databases don't list (Pat Barker's Women of Troy, for example).
 */
export function seriesHint(book: { title?: string; subtitle?: string; description?: string }): { name: string; position: number | null } | null {
  const title = book.title ?? ""
  const subtitle = (book.subtitle ?? "").trim()
  const bracket = `${title} ${subtitle}`.match(BRACKET_HINT)
  if (bracket && !/^(a|the)?\s*novel$/i.test(bracket[1].trim())) return { name: bracket[1].trim(), position: toPosition(bracket[2]) }
  const sub = subtitle.match(SUBTITLE_HINT)
  if (sub) return { name: sub[1].trim(), position: toPosition(sub[2]) }
  // Blurbs often advertise another book ("Pre-order Clown Town, the ninth novel in the series"):
  // leave out sentences like that, and the author's name before the series name
  const blurb = (book.description ?? "")
    .slice(0, 800)
    .split(/(?<=[.!?*])\s+|\n+/)
    .filter((sentence) => !/pre-?order|coming soon|also available|don'?t miss|look out for|out now|available now/i.test(sentence))
    .join(" ")
    .replace(/\b[A-Z][\w.-]*(?:\s+[A-Z][\w.-]*)*['’]s\s+(?=[A-Z])/g, "")
  const desc = blurb.match(DESCRIPTION_HINT)
  if (desc) return { name: desc[2].trim(), position: ordinalValue(desc[1]) }
  const named = subtitle.match(SUBTITLE_NAME_HINT)
  if (named && !/^(new|great|major|gripping|thrilling|literary|historical|debut|stunning|novel)\b/i.test(named[1])) return { name: named[1].trim(), position: null }
  const descNamed = blurb.match(DESCRIPTION_NAME_HINT)
  if (descNamed) return { name: descNamed[1].trim(), position: null }
  return null
}

/** Series hints from an author's Google Books results, as series lists. */
export function parseHints(items: { title?: string; subtitle?: string; description?: string; publishedDate?: string }[]): SeriesList[] {
  // A title or subtitle ("Slough House Thriller 9") is surer than a blurb, so it goes first and its number wins
  const fromTitles: SeriesList[] = []
  const fromBlurbs: SeriesList[] = []
  for (const item of items) {
    if (!item.title) continue
    const titleOnly = seriesHint({ title: item.title, subtitle: item.subtitle })
    const hint = titleOnly ?? seriesHint(item)
    if (hint) (titleOnly ? fromTitles : fromBlurbs).push({ name: hint.name, books: [{ title: String(item.title), position: hint.position, date: String(item.publishedDate ?? "") }] })
  }
  return mergeSeries([...fromTitles, ...fromBlurbs])
}

const COMPANION = /\b(?:companion|sequel|follow-up|follow-on)\s+(?:novel\s+|volume\s+|book\s+)?to\b/i

/**
 * Two-book pairs that no database calls a series ("A God in Ruins", the companion to
 * "Life After Life"): a blurb that says "companion to" or "sequel to" one of the same
 * author's other titles. The pair is named after the earlier book.
 */
export function parseCompanions(items: { title?: string; description?: string; publishedDate?: string }[]): SeriesList[] {
  const titles = new Map<string, { title: string; date: string }>()
  for (const item of items) {
    if (!item.title || item.title.trim().length < 4) continue
    const key = titleKey(item.title)
    const date = String(item.publishedDate ?? "")
    const known = titles.get(key)
    if (!known || (date && (!known.date || yearOf(date) < yearOf(known.date)))) titles.set(key, { title: item.title.trim(), date })
  }
  const pairs: SeriesList[] = []
  for (const item of items) {
    if (!item.title || !item.description) continue
    const match = item.description.match(COMPANION)
    if (!match || match.index == null) continue
    const after = item.description.slice(match.index + match[0].length, match.index + match[0].length + 120).toLowerCase()
    const own = titleKey(item.title)
    let best: { title: string; date: string; at: number } | null = null
    for (const [key, other] of titles) {
      if (key === own) continue
      const at = after.indexOf(other.title.toLowerCase())
      if (at >= 0 && (!best || at < best.at)) best = { ...other, at }
    }
    if (!best) continue
    const mine = titles.get(own) ?? { title: item.title.trim(), date: String(item.publishedDate ?? "") }
    const [first, second] = dateValue(best.date) <= dateValue(mine.date) ? [best, mine] : [mine, best]
    pairs.push({
      name: first.title,
      books: [
        { title: first.title, position: 1, date: first.date },
        { title: second.title, position: 2, date: second.date },
      ],
    })
  }
  return mergeSeries(pairs)
}

/** Adds companion pairs, unless one of their books already sits in a real series. */
export function addCompanions(lists: SeriesList[], companions: SeriesList[]): SeriesList[] {
  const taken = new Set(lists.flatMap((l) => l.books.map((b) => titleKey(b.title))))
  const extra = companions.filter((c) => !c.books.some((b) => taken.has(titleKey(b.title))))
  return extra.length ? mergeSeries(lists, extra) : lists
}

/** Drops a list whose books all sit in an earlier list (a guessed pair inside a known trilogy). */
export function dropSubsetSeries(lists: SeriesList[]): SeriesList[] {
  const kept: SeriesList[] = []
  for (const list of lists) {
    const keys = list.books.map((b) => titleKey(b.title))
    const inside = kept.some((other) => {
      const otherKeys = new Set(other.books.map((b) => titleKey(b.title)))
      return keys.every((k) => otherKeys.has(k))
    })
    if (!inside) kept.push(list)
  }
  return kept
}

/**
 * The same series under two names ("Strike" from a blurb, "Cormoran Strike" from a database):
 * when one name ends or starts the other and they share a book, keep the longer list's name.
 */
export function foldSameSeries(lists: SeriesList[]): SeriesList[] {
  const result: SeriesList[] = []
  for (const list of [...lists].sort((a, b) => b.books.length - a.books.length)) {
    const key = seriesKey(list.name)
    const titles = new Set(list.books.map((b) => titleKey(b.title)))
    const host = result.find((other) => {
      const ok = seriesKey(other.name)
      const nameOverlap = ok.endsWith(key) || key.endsWith(ok) || ok.startsWith(key) || key.startsWith(ok)
      return nameOverlap && other.books.some((b) => titles.has(titleKey(b.title)))
    })
    if (host) {
      const merged = mergeSeries([host], [{ ...list, name: host.name }])[0]
      host.books = merged.books
      host.sources = Math.max(host.sources ?? 1, list.sources ?? 1)
    } else result.push({ ...list, books: list.books.map((b) => ({ ...b })) })
  }
  return result
}

/** Joins what several sources say: same series by loose name, same book by loose title. */
export function mergeSeries(...sources: SeriesList[][]): SeriesList[] {
  const byName = new Map<string, SeriesList>()
  for (const source of sources) {
    const countedHere = new Set<string>()
    for (const list of source) {
      const key = seriesKey(list.name)
      if (!key) continue
      let merged = byName.get(key)
      if (!merged) {
        // "Jackson Brodie series" reads better as "Jackson Brodie"
        merged = { name: list.name.trim().replace(/\s+(series|novels)$/i, "") || list.name.trim(), books: [], sources: 0 }
        byName.set(key, merged)
      }
      if (!countedHere.has(key)) {
        countedHere.add(key)
        merged.sources = (merged.sources ?? 0) + (list.sources ?? 1)
      }
      for (const book of list.books) {
        if (isPlaceholderTitle(book.title)) continue
        const tk = titleKey(book.title)
        const same = merged.books.find((b) => titleKey(b.title) === tk)
        if (!same) {
          merged.books.push({ ...book, title: book.title.trim() })
          continue
        }
        if (same.position == null && book.position != null) same.position = book.position
        // Keep the earliest known date (the first edition, not a reprint)
        if (book.date && (!same.date || (yearOf(book.date) && yearOf(book.date) < yearOf(same.date)))) same.date = book.date
      }
    }
  }
  return [...byName.values()].filter((list) => list.books.length > 0)
}

/**
 * In reading order: numbered books by number; an unnumbered book goes in by its
 * publication date (before the first numbered book published after it); unknowns last.
 */
export function orderBooks<T extends SeriesBook>(books: T[]): T[] {
  const numbered = books.filter((b) => b.position != null).sort((a, b) => a.position! - b.position!)
  const loose = books.filter((b) => b.position == null)
  const dated = loose.filter((b) => yearOf(b.date)).sort((a, b) => dateValue(a.date) - dateValue(b.date))
  const undated = loose.filter((b) => !yearOf(b.date))
  const result = [...numbered]
  for (const book of dated) {
    const at = result.findIndex((other) => other.position != null && yearOf(other.date) && dateValue(other.date) > dateValue(book.date))
    if (at === -1) result.push(book)
    else result.splice(at, 0, book)
  }
  return [...result, ...undated]
}

function dateValue(date: string): number {
  const t = new Date(/^\d{4}$/.test(date) ? `${date}-01-01` : date).getTime()
  return Number.isNaN(t) ? Date.UTC(yearOf(date), 0, 1) : t
}

function isUpcoming(date: string, today: Date): boolean {
  if (!date) return false
  const d = new Date(/^\d{4}$/.test(date) ? `${date}-12-31` : date)
  return !Number.isNaN(d.getTime()) && d.getTime() > today.getTime()
}

/** Applies the reader's fixes for one author's books to the series lists. */
function applyFixes(lists: SeriesList[], shelf: ShelfBook[], fixes: Map<string, SeriesFix>): SeriesList[] {
  let result: SeriesList[] = lists.map((l) => ({ ...l, books: l.books.map((b) => ({ ...b })) }))
  for (const book of shelf) {
    const fix = fixes.get(bookIdOf(book))
    if (!fix) continue
    const tk = titleKey(book.title)
    // Take the book out of whatever series the sources put it in
    result = result.map((l) => ({ ...l, books: l.books.filter((b) => titleKey(b.title) !== tk) })).filter((l) => l.books.length > 0)
    if ("none" in fix) continue
    const entry: SeriesBook = { title: book.title, position: fix.position, date: book.publishedDate ?? "" }
    const target = result.find((l) => seriesKey(l.name) === seriesKey(fix.name))
    if (target) target.books.push(entry)
    else result.push({ name: fix.name.trim(), books: [entry] })
  }
  return result
}

/**
 * Works out each shelf book's series. `byAuthor` holds what the server found for
 * each author; `fixes` holds the reader's own corrections (keyed like readBooks).
 */
export function buildSeriesIndex(
  shelf: ShelfBook[],
  byAuthor: Map<string, SeriesList[]>,
  fixes: Map<string, SeriesFix> = new Map(),
  today: Date = new Date(),
): Map<string, BookSeries> {
  const index = new Map<string, BookSeries>()
  const shelfByAuthor = new Map<string, ShelfBook[]>()
  for (const book of shelf) {
    const list = shelfByAuthor.get(book.author) ?? []
    list.push(book)
    shelfByAuthor.set(book.author, list)
  }

  for (const [author, books] of shelfByAuthor) {
    const lists = applyFixes(byAuthor.get(author) ?? [], books, fixes)
    const shelfByTitle = new Map(books.map((b) => [titleKey(b.title), b]))

    for (const list of lists) {
      // A shelf book's own date is the one the reader sees on its card
      const withShelf = list.books.map((b) => {
        const onShelf = shelfByTitle.get(titleKey(b.title))
        const date = onShelf?.publishedDate && yearOf(onShelf.publishedDate) ? onShelf.publishedDate : b.date
        return { ...b, title: onShelf?.title ?? b.title, date, bookId: onShelf ? bookIdOf(onShelf) : null, upcoming: isUpcoming(date, today) }
      })
      // A series nobody on the shelf belongs to stays hidden
      if (!withShelf.some((b) => b.bookId)) continue

      let entries = orderBooks(withShelf)
      // No numbers at all, but every date known: number them by publication order
      if (entries.length > 1 && entries.every((e) => e.position == null) && entries.every((e) => yearOf(e.date))) {
        entries = entries.map((e, i) => ({ ...e, position: i + 1 }))
      }
      const numbered = entries.filter((e) => e.position != null)
      const complete =
        numbered.length === entries.length && entries.every((e, i) => e.position === i + 1)
      const total = complete && entries.length > 1 && (list.sources ?? 1) >= 2 ? entries.length : null

      for (const entry of entries) {
        if (!entry.bookId || index.has(entry.bookId)) continue
        index.set(entry.bookId, { name: list.name, position: entry.position, total, entries })
      }
    }
  }
  return index
}

/**
 * The next book to read: the first one after the furthest book read that
 * hasn't been read yet. Null when the reader is up to date.
 */
export function nextInSeries(series: BookSeries, isRead: (bookId: string) => boolean): SeriesEntry | null {
  const readFlags = series.entries.map((e) => (e.bookId ? isRead(e.bookId) : false))
  const furthest = readFlags.lastIndexOf(true)
  if (furthest === -1) return null
  return series.entries.slice(furthest + 1).find((e, i) => !readFlags[furthest + 1 + i]) ?? null
}

/** "Book 2 of 9", "Book 2", or "" when the number is unknown. */
export function positionLabel(series: Pick<BookSeries, "position" | "total">): string {
  if (series.position == null) return ""
  const n = Number.isInteger(series.position) ? String(series.position) : series.position.toFixed(1)
  return series.total ? `Book ${n} of ${series.total}` : `Book ${n}`
}

export function normalizeSeriesFixes(value: unknown): Map<string, SeriesFix> {
  const map = new Map<string, SeriesFix>()
  if (!value || typeof value !== "object") return map
  for (const [id, fix] of Object.entries(value as Record<string, any>)) {
    if (fix?.none === true) map.set(id, { none: true })
    else if (typeof fix?.name === "string" && fix.name.trim()) map.set(id, { name: fix.name.trim(), position: toPosition(fix.position) })
  }
  return map
}
