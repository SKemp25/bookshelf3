// Apple Books (iTunes Search) lists announced books for pre-order with their
// release date. Google's search often leaves these out, so the book search asks
// Apple for an author's upcoming books and keeps only those.

export type UpcomingBook = {
  id: string
  title: string
  subtitle: string
  author: string
  authors: string[]
  publishedDate: string
  description: string
  thumbnail: string
  language: string
  isbn: string
  publisher: string
  categories: string[]
}

function nameKey(name: string): string {
  return name.toLowerCase().replace(/[,.]/g, " ").split(/\s+/).filter(Boolean).sort().join(" ")
}

function plain(html: string): string {
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>\s*/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&rsquo;|&lsquo;/g, "'")
    .trim()
}

export function upcomingFromAppleResults(results: unknown[], author: string, now: Date = new Date()): UpcomingBook[] {
  const today = now.toISOString().slice(0, 10)
  const wanted = nameKey(author)
  const books: UpcomingBook[] = []
  for (const raw of results) {
    const item = (raw || {}) as Record<string, unknown>
    const title = String(item.trackName || "").replace(/\s*\((a novel|a novella)\)\s*$/i, "").trim()
    const artist = String(item.artistName || "").trim()
    const date = String(item.releaseDate || "").slice(0, 10)
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date) || date <= today) continue
    // Only the exact author, never a namesake or a co-written listing
    if (nameKey(artist) !== wanted) continue
    const genres = Array.isArray(item.genres) ? item.genres.filter((g): g is string => typeof g === "string" && g !== "Books") : []
    books.push({
      id: `AB-${item.trackId || title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
      title,
      subtitle: "",
      author: artist,
      authors: [artist],
      publishedDate: date,
      description: typeof item.description === "string" ? plain(item.description) : "",
      thumbnail: String(item.artworkUrl100 || "").replace("100x100bb", "600x600bb"),
      language: "en",
      isbn: "",
      publisher: "",
      categories: genres,
    })
  }
  return books
}
