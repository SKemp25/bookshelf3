import { NextRequest, NextResponse } from "next/server"
import { mergeSeries, parseGoogle, parseOpenLibrary, parseWikidata, type SeriesList } from "@/lib/series"

// The three lookups run side by side; each has its own time limit
export const maxDuration = 30

const CACHE_A_DAY = { next: { revalidate: 60 * 60 * 24 } }
// Wikidata asks automated clients to say who they are
const HEADERS = { "User-Agent": "MyBookshelf/1.0 (reading tracker)", Accept: "application/json" }

function sparqlString(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"@en`
}

/** Every book by this author that Wikidata says is part of a series, with its number and date. */
async function fromWikidata(author: string): Promise<SeriesList[]> {
  // "J.K. Rowling" is "J. K. Rowling" on Wikidata, so try both spellings
  const spaced = author.replace(/\.(?=\S)/g, ". ")
  const names = [...new Set([author, spaced])].map(sparqlString).join(" ")
  const query = `SELECT ?bLabel ?seriesLabel ?ord ?date WHERE {
    VALUES ?name { ${names} }
    ?a rdfs:label|skos:altLabel ?name ; wdt:P31 wd:Q5 .
    ?b wdt:P50 ?a ; p:P179 ?st .
    ?st ps:P179 ?series .
    OPTIONAL { ?st pq:P1545 ?ord }
    OPTIONAL { ?b wdt:P577 ?date }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
  } LIMIT 300`
  const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(query)}`
  const resp = await fetch(url, { ...CACHE_A_DAY, headers: HEADERS, signal: AbortSignal.timeout(12000) })
  if (!resp.ok) return []
  return parseWikidata(await resp.json())
}

async function fromOpenLibrary(author: string): Promise<SeriesList[]> {
  const url = new URL("https://openlibrary.org/search.json")
  url.searchParams.set("author", author)
  url.searchParams.set("limit", "100")
  url.searchParams.set("fields", "title,author_name,series_name,series_position,first_publish_year")
  const resp = await fetch(url.toString(), { ...CACHE_A_DAY, signal: AbortSignal.timeout(10000) })
  if (!resp.ok) return []
  const data = await resp.json()
  // Open Library's author search also matches other people with similar names
  const wanted = author.toLowerCase()
  data.docs = (data?.docs ?? []).filter((d: any) => (d?.author_name ?? []).some((n: string) => n.toLowerCase() === wanted))
  return parseOpenLibrary(data)
}

async function googleJson(url: URL): Promise<any | null> {
  const key = process.env.GOOGLE_BOOKS_API_KEY
  if (!key) return null
  url.searchParams.set("key", key)
  const resp = await fetch(url.toString(), { ...CACHE_A_DAY, signal: AbortSignal.timeout(8000) })
  return resp.ok ? resp.json() : null
}

/** Google Books marks some volumes with a series id and number; a second call gives the series names. */
async function fromGoogle(author: string): Promise<SeriesList[]> {
  const url = new URL("https://www.googleapis.com/books/v1/volumes")
  url.searchParams.set("q", `inauthor:"${author}"`)
  url.searchParams.set("maxResults", "40")
  url.searchParams.set("printType", "books")
  const data = await googleJson(url)
  const items: any[] = (data?.items ?? []).filter((item: any) =>
    (item?.volumeInfo?.authors ?? []).some((n: string) => n.toLowerCase() === author.toLowerCase()),
  )
  const ids = [...new Set(items.map((i) => i?.volumeInfo?.seriesInfo?.volumeSeries?.[0]?.seriesId).filter(Boolean))] as string[]
  if (ids.length === 0) return []
  const seriesUrl = new URL("https://www.googleapis.com/books/v1/series/get")
  for (const id of ids.slice(0, 10)) seriesUrl.searchParams.append("series_id", id)
  const seriesData = await googleJson(seriesUrl)
  const names = new Map<string, string>()
  for (const s of seriesData?.series ?? []) if (s?.seriesId && s?.title) names.set(s.seriesId, s.title)
  return parseGoogle(items, names)
}

const settle = (p: Promise<SeriesList[]>) => p.catch(() => [] as SeriesList[])

export async function GET(request: NextRequest) {
  const author = (request.nextUrl.searchParams.get("author") || "").trim()
  if (!author || author.length > 120) {
    return NextResponse.json({ error: "Provide an author." }, { status: 400 })
  }
  const [wikidata, openLibrary, google] = await Promise.all([
    settle(fromWikidata(author)),
    settle(fromOpenLibrary(author)),
    settle(fromGoogle(author)),
  ])
  const series = mergeSeries(wikidata, openLibrary, google)
  return NextResponse.json(
    { author, series },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  )
}
