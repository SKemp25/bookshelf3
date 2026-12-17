"use client"

import { useEffect, useMemo, useState } from "react"
import { addCompanions, buildSeriesIndex, dropSubsetSeries, foldSameSeries, mergeSeries, parseCompanions, parseHints, type BookSeries, type SeriesFix, type SeriesList } from "@/lib/series"
import { knownSeriesFor } from "@/lib/knownSeries"

const CACHE_PREFIX = "bookshelf_series_v5_"
const CACHE_DAYS = 7

type Cached = { at: number; series: SeriesList[] }

function readCache(author: string): SeriesList[] | null {
  try {
    const raw = localStorage.getItem(CACHE_PREFIX + author.toLowerCase())
    if (!raw) return null
    const cached = JSON.parse(raw) as Cached
    if (!Array.isArray(cached?.series) || Date.now() - cached.at > CACHE_DAYS * 86400000) return null
    return cached.series
  } catch {
    return null
  }
}

function writeCache(author: string, series: SeriesList[]) {
  try {
    localStorage.setItem(CACHE_PREFIX + author.toLowerCase(), JSON.stringify({ at: Date.now(), series }))
  } catch {
    // Storage full: the lookup simply runs again next time
  }
}

/**
 * Looks up the series for each author on the shelf (kept for a week in the
 * browser) and works out every book's place in its series.
 */
export function useSeries(
  enabled: boolean,
  authors: string[],
  books: { title: string; author: string; publishedDate?: string; subtitle?: string; description?: string }[],
  fixes: Map<string, SeriesFix>,
): Map<string, BookSeries> {
  const [byAuthor, setByAuthor] = useState<Map<string, SeriesList[]>>(new Map())
  const authorKey = [...new Set(authors)].sort().join("|")

  useEffect(() => {
    if (!enabled || !authorKey) return
    let cancelled = false
    const names = authorKey.split("|")
    const fromCache = new Map<string, SeriesList[]>()
    const missing: string[] = []
    for (const name of names) {
      const cached = readCache(name)
      if (cached) fromCache.set(name, cached)
      else missing.push(name)
    }
    setByAuthor(new Map(fromCache))

    // A few at a time, so a long author list doesn't flood the server
    const queue = [...missing]
    const worker = async () => {
      while (!cancelled && queue.length > 0) {
        const name = queue.shift()!
        try {
          const resp = await fetch(`/api/series?author=${encodeURIComponent(name)}&v=5`)
          if (!resp.ok) continue
          const data = await resp.json()
          const series: SeriesList[] = Array.isArray(data?.series) ? data.series : []
          writeCache(name, series)
          if (!cancelled) setByAuthor((prev) => new Map(prev).set(name, series))
        } catch {
          // Offline or slow: try again on the next visit
        }
      }
    }
    void Promise.all([worker(), worker(), worker()])
    return () => {
      cancelled = true
    }
  }, [enabled, authorKey])

  return useMemo(() => {
    if (!enabled) return new Map<string, BookSeries>()
    // The shelf's own subtitles and blurbs can name a series the databases miss
    const withShelfHints = new Map(byAuthor)
    const byAuthorBooks = new Map<string, typeof books>()
    for (const b of books) byAuthorBooks.set(b.author, [...(byAuthorBooks.get(b.author) ?? []), b])
    for (const [author, list] of byAuthorBooks) {
      const hints = parseHints(list).map((l) => ({ ...l, sources: 0 }))
      const pairs = parseCompanions(list).map((l) => ({ ...l, sources: 0 }))
      // Built-in lists go first, so their names and numbers win
      const known = knownSeriesFor(author)
      if (hints.length > 0 || pairs.length > 0 || known.length > 0) {
        const merged = foldSameSeries(mergeSeries(known, byAuthor.get(author) ?? [], hints))
        withShelfHints.set(author, dropSubsetSeries(addCompanions(merged, pairs)))
      }
    }
    return buildSeriesIndex(books, withShelfHints, fixes)
  }, [enabled, books, byAuthor, fixes])
}
