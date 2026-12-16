import { NextRequest, NextResponse } from "next/server"
import { titleKey } from "@/lib/importBooks"

// Amazon's Kindle list has titles but no authors. This finds the author for a
// handful of titles at a time: Open Library first (no daily limit), then
// Google Books for the ones it doesn't know.
export const maxDuration = 60

const MAX_TITLES = 12
const CACHE_A_WEEK = { next: { revalidate: 60 * 60 * 24 * 7 } }

function bestMatch(title: string, candidates: { title: string; author: string }[]): string | null {
  const wanted = titleKey(title)
  if (!wanted) return null
  const exact = candidates.find((c) => c.author && titleKey(c.title) === wanted)
  if (exact) return exact.author
  const close = candidates.find((c) => {
    const k = titleKey(c.title)
    return c.author && k.length > 3 && (k.startsWith(wanted) || wanted.startsWith(k))
  })
  return close ? close.author : null
}

async function fromOpenLibrary(title: string): Promise<string | null> {
  try {
    const url = new URL("https://openlibrary.org/search.json")
    url.searchParams.set("title", title)
    url.searchParams.set("limit", "5")
    url.searchParams.set("fields", "title,author_name")
    const resp = await fetch(url.toString(), { ...CACHE_A_WEEK, signal: AbortSignal.timeout(8000) })
    if (!resp.ok) return null
    const data = await resp.json()
    const docs = Array.isArray(data?.docs) ? data.docs : []
    return bestMatch(
      title,
      docs.map((d: any) => ({ title: String(d?.title || ""), author: String(d?.author_name?.[0] || "") })),
    )
  } catch {
    return null
  }
}

async function fromGoogle(title: string): Promise<string | null> {
  try {
    const url = new URL("https://www.googleapis.com/books/v1/volumes")
    url.searchParams.set("q", `intitle:${title}`)
    url.searchParams.set("maxResults", "5")
    url.searchParams.set("printType", "books")
    const apiKey = process.env.GOOGLE_BOOKS_API_KEY
    if (apiKey) url.searchParams.set("key", apiKey)
    const resp = await fetch(url.toString(), { ...CACHE_A_WEEK, signal: AbortSignal.timeout(8000) })
    if (!resp.ok) return null
    const data = await resp.json()
    const items = Array.isArray(data?.items) ? data.items : []
    return bestMatch(
      title,
      items.map((i: any) => ({ title: String(i?.volumeInfo?.title || ""), author: String(i?.volumeInfo?.authors?.[0] || "") })),
    )
  } catch {
    return null
  }
}

export async function POST(request: NextRequest) {
  let titles: string[] = []
  try {
    const body = await request.json()
    titles = Array.isArray(body?.titles) ? body.titles.filter((t: unknown) => typeof t === "string").slice(0, MAX_TITLES) : []
  } catch {
    return NextResponse.json({ error: "Send { titles: [...] }" }, { status: 400 })
  }
  // Four at a time, so Open Library isn't flooded
  const authors: (string | null)[] = new Array(titles.length).fill(null)
  let next = 0
  const worker = async () => {
    while (next < titles.length) {
      const i = next++
      const title = titles[i].slice(0, 200)
      authors[i] = (await fromOpenLibrary(title)) || (await fromGoogle(title))
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  return NextResponse.json({ authors })
}
