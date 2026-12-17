import { NextRequest, NextResponse } from "next/server"
import { addCompanions, foldSameSeries, mergeSeries, parseGoogle, parseCompanions, parseHints, parseOpenLibrary, parseWikidata, type SeriesList } from "@/lib/series"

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

/**
 * Google Books: some volumes carry a series id and number (a second call gives the names),
 * and many more say it in their subtitle or blurb ("Cormoran Strike Book 8",
 * "the third installment in the Women of Troy series").
 */
// Companion pairs found in the last Google lookup, per author (kept apart so a real series wins)
async function fromGoogle(author: string, companions: SeriesList[] = []): Promise<SeriesList[]> {
  const search = (orderBy: string) => {
    const url = new URL("https://www.googleapis.com/books/v1/volumes")
    url.searchParams.set("q", `inauthor:"${author}"`)
    url.searchParams.set("maxResults", "40")
    url.searchParams.set("printType", "books")
    url.searchParams.set("orderBy", orderBy)
    return googleJson(url).catch(() => null)
  }
  const [relevant, newest] = await Promise.all([search("relevance"), search("newest")])
  const items: any[] = [...(relevant?.items ?? []), ...(newest?.items ?? [])].filter((item: any) =>
    (item?.volumeInfo?.authors ?? []).some((n: string) => n.toLowerCase() === author.toLowerCase()),
  )
  const plain = items.map((i) => ({
    title: i?.volumeInfo?.title,
    subtitle: i?.volumeInfo?.subtitle,
    description: i?.volumeInfo?.description,
    publishedDate: i?.volumeInfo?.publishedDate,
  }))
  const hints = parseHints(plain)
  companions.push(...parseCompanions(plain).map((list) => ({ ...list, sources: 1 })))
  const ids = [...new Set(items.map((i) => i?.volumeInfo?.seriesInfo?.volumeSeries?.[0]?.seriesId).filter(Boolean))] as string[]
  if (ids.length === 0) return hints
  const seriesUrl = new URL("https://www.googleapis.com/books/v1/series/get")
  for (const id of ids.slice(0, 10)) seriesUrl.searchParams.append("series_id", id)
  const seriesData = await googleJson(seriesUrl).catch(() => null)
  const names = new Map<string, string>()
  for (const s of seriesData?.series ?? []) if (s?.seriesId && s?.title) names.set(s.seriesId, s.title)
  // One provider, so it counts as one source however many ways it said so
  return mergeSeries(parseGoogle(items, names), hints).map((list) => ({ ...list, sources: 1 }))
}

const settle = (p: Promise<SeriesList[]>) => p.catch(() => [] as SeriesList[])

export async function GET(request: NextRequest) {
  const author = (request.nextUrl.searchParams.get("author") || "").trim()
  if (!author || author.length > 120) {
    return NextResponse.json({ error: "Provide an author." }, { status: 400 })
  }
  const companions: SeriesList[] = []
  const [wikidata, openLibrary, google] = await Promise.all([
    settle(fromWikidata(author)),
    settle(fromOpenLibrary(author)),
    settle(fromGoogle(author, companions)),
  ])
  // Blurbs sometimes shorten a name ("the Strike series"), so join near-duplicates
  const series = addCompanions(foldSameSeries(mergeSeries(wikidata, openLibrary, google)), companions)
  return NextResponse.json(
    { author, series },
    { headers: { "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800" } },
  )
}
