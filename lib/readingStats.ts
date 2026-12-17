/**
 * Numbers for the "My reading" page, worked out from what is already saved:
 * read books, finished dates (month only), ratings and the book list.
 */

import { MONTHS, type ReadDate } from "./readDates.ts"

export type Rating = "loved" | "liked" | "didnt-like"
export type Period = "year" | "all"

export interface StatsBook {
  title: string
  author: string
  authors?: string[]
  publishedDate?: string
  pageCount?: number
  thumbnail?: string
}

export interface StatsInput {
  books: StatsBook[]
  readBooks: string[]
  wantToReadBooks: string[]
  bookRatings: Record<string, Rating>
  readDates: Record<string, ReadDate>
}

export interface ReadItem {
  id: string
  title: string
  author: string
  pageCount?: number
  thumbnail?: string
  date: ReadDate | null
  rating: Rating | null
}

export interface Bar {
  label: string
  fullLabel: string
  count: number
}

export interface ReadingStats {
  booksRead: number
  previousYearRead: number
  loved: number
  pages: number
  booksWithPages: number
  authors: number
  newAuthors: string[]
  bars: Bar[]
  busiest: Bar | null
  lovedBooks: ReadItem[]
  topAuthors: { name: string; count: number }[]
  ratings: { loved: number; liked: number; notForMe: number }
  longest: ReadItem | null
  shortest: ReadItem | null
  wantToRead: number
  comingUp: { title: string; author: string; date: Date }[]
}

/** The same id the bookshelf uses for a book. */
export function bookIdOf(book: StatsBook): string {
  return `${book.title}-${book.author || (book.authors && book.authors[0]) || "Unknown"}`
}

/** Splits "Title-Author" back up when the book itself is no longer in the list. */
function fromId(id: string): { title: string; author: string } {
  const cut = id.lastIndexOf("-")
  return cut > 0 ? { title: id.slice(0, cut), author: id.slice(cut + 1) } : { title: id, author: "" }
}

/** Sort key so later reads come first; undated reads go last. */
function dateKey(d: ReadDate | null): number {
  if (!d) return -1
  if ("before" in d) return (d.before - 1) * 12
  return d.year * 12 + (d.month ?? 0)
}

/** Parses Google Books dates ("2027", "2027-03", "2027-03-04"). */
export function parsePublished(value?: string): Date | null {
  if (!value) return null
  const m = /^(\d{4})(?:-(\d{2}))?(?:-(\d{2}))?/.exec(value)
  if (!m) return null
  return new Date(Number(m[1]), m[2] ? Number(m[2]) - 1 : 0, m[3] ? Number(m[3]) : 1)
}

export function readItems(input: StatsInput): ReadItem[] {
  const byId = new Map(input.books.map((b) => [bookIdOf(b), b]))
  return input.readBooks.map((id) => {
    const book = byId.get(id)
    const named = book ? { title: book.title, author: book.author } : fromId(id)
    return {
      id,
      ...named,
      pageCount: book?.pageCount && book.pageCount > 0 ? book.pageCount : undefined,
      thumbnail: book?.thumbnail,
      date: input.readDates[id] ?? null,
      rating: input.bookRatings[id] ?? null,
    }
  })
}

function inYear(d: ReadDate | null, year: number): boolean {
  return !!d && !("before" in d) && d.year === year
}

/** The year a book was read in, if known; "before" dates count as earlier than that year. */
function yearOf(d: ReadDate | null): number | null {
  if (!d) return null
  return "before" in d ? null : d.year
}

export function computeStats(input: StatsInput, period: Period, now: Date): ReadingStats {
  const thisYear = now.getFullYear()
  const all = readItems(input)
  const items = period === "year" ? all.filter((r) => inYear(r.date, thisYear)) : all

  const withPages = items.filter((r) => r.pageCount)
  const pages = withPages.reduce((sum, r) => sum + (r.pageCount || 0), 0)

  // Authors, most read first
  const authorCounts = new Map<string, number>()
  for (const r of items) if (r.author) authorCounts.set(r.author, (authorCounts.get(r.author) || 0) + 1)
  const topAuthors = [...authorCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, 5)

  // Authors read this year and never before (only reads with a known earlier date count as "before")
  const readBefore = new Set(all.filter((r) => r.date && !inYear(r.date, thisYear)).map((r) => r.author))
  const newAuthors =
    period === "year" ? [...new Set(items.map((r) => r.author))].filter((a) => a && !readBefore.has(a)) : []

  // Bars: months of this year, or one bar per year plus "Earlier" for undated and "a while ago"
  let bars: Bar[]
  if (period === "year") {
    bars = MONTHS.map((name, i) => ({
      label: name.slice(0, 3),
      fullLabel: name,
      count: items.filter((r) => r.date && "month" in r.date && r.date.month === i + 1).length,
    }))
  } else {
    const years = new Map<number, number>()
    let earlier = 0
    for (const r of items) {
      const y = yearOf(r.date)
      if (y === null) earlier++
      else years.set(y, (years.get(y) || 0) + 1)
    }
    const known = [...years.keys()].sort((a, b) => a - b)
    const first = known.length ? Math.max(known[0], thisYear - 7) : thisYear
    bars = []
    for (let y = first; y <= Math.max(thisYear, known[known.length - 1] ?? thisYear); y++) {
      bars.push({ label: String(y), fullLabel: String(y), count: years.get(y) || 0 })
    }
    // Years older than the chart shows go into "Earlier" with undated reads
    for (const y of known) if (y < first) earlier += years.get(y) || 0
    if (earlier > 0) bars.unshift({ label: "Earlier", fullLabel: "Earlier or no date", count: earlier })
  }
  const busiest = bars.reduce<Bar | null>((best, b) => (b.count > 0 && (!best || b.count > best.count) ? b : best), null)

  const byLength = [...withPages].sort((a, b) => (b.pageCount || 0) - (a.pageCount || 0))
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const readSet = new Set(input.readBooks)
  const comingUp = input.books
    .map((b) => ({ title: b.title, author: b.author, date: parsePublished(b.publishedDate), id: bookIdOf(b) }))
    .filter((b): b is { title: string; author: string; date: Date; id: string } => !!b.date && b.date > today && !readSet.has(b.id))
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, 3)
    .map(({ title, author, date }) => ({ title, author, date }))

  return {
    booksRead: items.length,
    previousYearRead: all.filter((r) => inYear(r.date, thisYear - 1)).length,
    loved: items.filter((r) => r.rating === "loved").length,
    pages,
    booksWithPages: withPages.length,
    authors: authorCounts.size,
    newAuthors,
    bars,
    busiest,
    lovedBooks: items.filter((r) => r.rating === "loved").sort((a, b) => dateKey(b.date) - dateKey(a.date)),
    topAuthors,
    ratings: {
      loved: items.filter((r) => r.rating === "loved").length,
      liked: items.filter((r) => r.rating === "liked").length,
      notForMe: items.filter((r) => r.rating === "didnt-like").length,
    },
    longest: byLength[0] ?? null,
    shortest: byLength.length > 1 ? byLength[byLength.length - 1] : null,
    wantToRead: input.wantToReadBooks.length,
    comingUp,
  }
}

/** Reading goals, one number per year, kept apart from the book data. */
export type Goals = Record<string, number>

export function goalsKey(user: string): string {
  return `bookshelf_reading_goals_${user}`
}

export function normalizeGoals(value: unknown): Goals {
  if (!value || typeof value !== "object") return {}
  const out: Goals = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (/^\d{4}$/.test(k) && Number.isInteger(v) && (v as number) > 0 && (v as number) <= 1000) out[k] = v as number
  }
  return out
}

/** "About 2 or 3 a month" style hint for a yearly goal. */
export function goalPace(goal: number): string {
  const perMonth = goal / 12
  if (perMonth < 1) return `About 1 every ${Math.round(12 / goal)} months`
  const low = Math.floor(perMonth)
  const high = Math.ceil(perMonth)
  return low === high ? `About ${low} a month` : `About ${low} or ${high} a month`
}
