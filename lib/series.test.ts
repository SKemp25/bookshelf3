import assert from "node:assert/strict"
import { describe, it, test } from "node:test"
import {
  dropSubsetSeries,
  addCompanions,
  parseCompanions,
  buildSeriesIndex,
  foldSameSeries,
  mergeSeries,
  parseHints,
  seriesHint,
  nextInSeries,
  parseGoogle,
  parseOpenLibrary,
  parseWikidata,
  positionLabel,
  titleKey,
  type SeriesList,
} from "./series.ts"
import { knownSeriesFor } from "./knownSeries.ts"

const today = new Date("2026-12-17")
const herron = (title: string, publishedDate: string) => ({ title, author: "Mick Herron", publishedDate })

const wikidata = {
  results: {
    bindings: [
      { bLabel: { value: "Dead Lions" }, seriesLabel: { value: "Slough House" }, ord: { value: "2" } },
      { bLabel: { value: "Slow Horses" }, seriesLabel: { value: "Slough House" }, ord: { value: "1" }, date: { value: "2010-01-01T00:00:00Z" } },
      { bLabel: { value: "Real Tigers" }, seriesLabel: { value: "Slough House" }, ord: { value: "3" } },
      { bLabel: { value: "Q12345" }, seriesLabel: { value: "Slough House" } },
    ],
  },
}

const openLibrary = {
  docs: [
    { title: "Slow Horses", series_name: ["Slough House"], series_position: ["1"], first_publish_year: 2010 },
    { title: "Dead Lions", series_name: ["The Slough House series"], series_position: ["2"], first_publish_year: 2013 },
    { title: "Real Tigers", series_name: ["Slough House"], series_position: ["3"], first_publish_year: 2016 },
    { title: "Untitled", series_name: ["Slough House"], series_position: ["10"], first_publish_year: 2027 },
    { title: "Nothing to see" },
  ],
}

describe("series", () => {
  it("compares titles and series names loosely", () => {
    assert.equal(titleKey("The Cuckoo's Calling: A Cormoran Strike Novel"), titleKey("Cuckoo's Calling"))
    const merged = mergeSeries(parseWikidata(wikidata), parseOpenLibrary(openLibrary))
    assert.equal(merged.length, 1)
    assert.equal(merged[0].books.length, 3, "skips unlabelled ids and Untitled")
    assert.equal(merged[0].sources, 2)
    assert.equal(mergeSeries([{ name: "Jackson Brodie series", books: [{ title: "Case Histories", position: 1, date: "2004" }] }])[0].name, "Jackson Brodie")
  })

  it("reads Google's series numbers once the series name is known", () => {
    const items = [{ volumeInfo: { title: "Spook Street", publishedDate: "2017", seriesInfo: { bookDisplayNumber: "4", volumeSeries: [{ seriesId: "abc", orderNumber: 4 }] } } }]
    const lists = parseGoogle(items, new Map([["abc", "Slough House"]]))
    assert.deepEqual(lists[0].books[0], { title: "Spook Street", position: 4, date: "2017" })
    assert.equal(parseGoogle(items, new Map()).length, 0)
  })

  it("gives each shelf book its place, and a total only when sources agree", () => {
    const shelf = [herron("Slow Horses", "2010"), herron("Dead Lions", "2013"), herron("Real Tigers", "2016"), herron("Down Cemetery Road", "2003")]
    const both = buildSeriesIndex(shelf, new Map([["Mick Herron", mergeSeries(parseWikidata(wikidata), parseOpenLibrary(openLibrary))]]), new Map(), today)
    const dead = both.get("Dead Lions-Mick Herron")!
    assert.equal(dead.name, "Slough House")
    assert.equal(positionLabel(dead), "Book 2 of 3")
    assert.equal(both.has("Down Cemetery Road-Mick Herron"), false)

    const oneSource = buildSeriesIndex(shelf, new Map([["Mick Herron", parseWikidata(wikidata)]]), new Map(), today)
    assert.equal(positionLabel(oneSource.get("Dead Lions-Mick Herron")!), "Book 2")
  })

  it("lists books not on the shelf and upcoming ones, in order", () => {
    const lists: SeriesList[] = [
      {
        name: "Slough House",
        sources: 1,
        books: [
          { title: "Clown Town", position: null, date: "2027-03-01" },
          { title: "Dead Lions", position: 2, date: "" },
          { title: "Slow Horses", position: 1, date: "2010" },
        ],
      },
    ]
    const index = buildSeriesIndex([herron("Slow Horses", "2010")], new Map([["Mick Herron", lists]]), new Map(), today)
    const entries = index.get("Slow Horses-Mick Herron")!.entries
    assert.deepEqual(entries.map((e) => e.title), ["Slow Horses", "Dead Lions", "Clown Town"])
    assert.equal(entries[1].bookId, null)
    assert.equal(entries[2].upcoming, true)
  })

  it("numbers by publication order when no source gives numbers", () => {
    const lists: SeriesList[] = [
      { name: "Wolf Hall", books: [{ title: "Bring Up the Bodies", position: null, date: "2012" }, { title: "Wolf Hall", position: null, date: "2009" }] },
    ]
    const index = buildSeriesIndex([{ title: "Bring Up the Bodies", author: "Hilary Mantel", publishedDate: "2012" }], new Map([["Hilary Mantel", lists]]), new Map(), today)
    assert.equal(positionLabel(index.get("Bring Up the Bodies-Hilary Mantel")!), "Book 2")
  })

  it("lets the reader's fix win", () => {
    const shelf = [{ title: "Still Life", author: "Louise Penny", publishedDate: "2005" }, { title: "A Fatal Grace", author: "Louise Penny", publishedDate: "2006" }]
    const fixes = new Map([
      ["Still Life-Louise Penny", { name: "Three Pines", position: 1 }],
      ["A Fatal Grace-Louise Penny", { name: "Three Pines", position: 2 }],
    ])
    const index = buildSeriesIndex(shelf, new Map(), fixes, today)
    assert.equal(positionLabel(index.get("A Fatal Grace-Louise Penny")!), "Book 2")

    const lists = parseWikidata(wikidata)
    const removed = buildSeriesIndex([herron("Slow Horses", "2010")], new Map([["Mick Herron", lists]]), new Map([["Slow Horses-Mick Herron", { none: true as const }]]), today)
    assert.equal(removed.has("Slow Horses-Mick Herron"), false)
  })

  it("finds the next book after the furthest one read", () => {
    const shelf = [herron("Slow Horses", "2010"), herron("Dead Lions", "2013"), herron("Real Tigers", "2016")]
    const index = buildSeriesIndex(shelf, new Map([["Mick Herron", parseWikidata(wikidata)]]), new Map(), today)
    const series = index.get("Slow Horses-Mick Herron")!
    assert.equal(nextInSeries(series, (id) => id === "Slow Horses-Mick Herron")?.title, "Dead Lions")
    assert.equal(nextInSeries(series, (id) => id !== "Dead Lions-Mick Herron")?.title ?? null, null, "reading ahead skips earlier gaps")
    assert.equal(nextInSeries(series, () => false), null)
  })

  it("reads series hints from subtitles and blurbs", () => {
    assert.deepEqual(seriesHint({ title: "The Hallmarked Man", subtitle: "Cormoran Strike Book 8" }), { name: "Cormoran Strike", position: 8 })
    assert.deepEqual(seriesHint({ title: "The Voyage Home (Women of Troy, #3)" }), { name: "Women of Troy", position: 3 })
    assert.deepEqual(
      seriesHint({ title: "The Voyage Home", subtitle: "A Novel", description: "From the Booker Prize-winning author of The Regeneration Trilogy comes the powerful third installment to the Women of Troy series. In The Voyage Home..." }),
      { name: "Women of Troy", position: 3 },
    )
    assert.deepEqual(
      seriesHint({ title: "The Running Grave", description: "In the seventh installment in the Strike series, Cormoran and Robin must rescue a man" }),
      { name: "Strike", position: 7 },
    )
    assert.equal(seriesHint({ title: "North Woods", subtitle: "A Novel", description: "A story about memory, told with quiet precision." }), null)
    assert.equal(seriesHint({ title: "Ghost Road", subtitle: "Booker Prize Winner (A Novel)" }), null)
    assert.deepEqual(seriesHint({ title: "Clown Town", subtitle: "A Slough House Novel" }), { name: "Slough House", position: null })
    assert.deepEqual(seriesHint({ title: "Clown Town", description: "Lamb is back in the new novel in the Slough House series, now on Apple TV" }), { name: "Slough House", position: null })
    assert.equal(seriesHint({ title: "Wolf Hall", subtitle: "A Novel" }), null)
    assert.deepEqual(
      seriesHint({ title: "Clown Town", subtitle: "The bestselling thrillers that inspired the hit Apple TV+ show Slow Horses (Slough House Thriller 9)" }),
      { name: "Slough House Thriller", position: 9 },
    )
    assert.equal(
      seriesHint({ title: "Bad Actors", description: "*Pre-order Clown Town, the ninth novel in Mick Herron's Slough House series, now*\n\nTHE INSTANT #1 SUNDAY TIMES BESTSELLER" }),
      null,
    )
    assert.deepEqual(seriesHint({ title: "X", description: "The fourth book in Mick Herron's Slough House series." }), { name: "Slough House", position: 4 })
    assert.equal(seriesHint({ title: "X", subtitle: "A Gripping Thriller" }), null)
  })

  it("joins a blurb's short series name with the database's full one", () => {
    const lists = foldSameSeries(
      mergeSeries(parseWikidata(wikidata), parseHints([{ title: "Dead Lions", description: "The second book in the Slough series brings back Jackson Lamb." }])),
    )
    assert.equal(lists.length, 1)
    assert.equal(lists[0].name, "Slough House")
    const withClown = mergeSeries(parseWikidata(wikidata), parseHints([{ title: "Clown Town", subtitle: "(Slough House Thriller 9)", publishedDate: "2025" }]))
    assert.equal(withClown.length, 1)
    assert.equal(withClown[0].books.find((b) => b.title === "Clown Town")?.position, 9)
  })
})

test("companion pairs: A God in Ruins follows Life After Life", () => {
  const items = [
    { title: "A God in Ruins", publishedDate: "2015-05-05", description: "The stunning companion to Kate Atkinson's #1 bestseller Life After Life, \"one of the best novels\"." },
    { title: "Life After Life", publishedDate: "2013-04-02", description: "What if you had the chance to live your life again?" },
    { title: "Our Noble Selves", publishedDate: "2026-09-15", description: "The #1 bestselling author of Life After Life returns." },
  ]
  const pairs = parseCompanions(items)
  assert.equal(pairs.length, 1)
  assert.equal(pairs[0].name, "Life After Life")
  assert.deepEqual(pairs[0].books.map((b) => [b.title, b.position]), [["Life After Life", 1], ["A God in Ruins", 2]])
})

test("companion pairs give way to a real series", () => {
  const real = [{ name: "Jackson Brodie", books: [{ title: "Case Histories", position: 1, date: "2004" }, { title: "One Good Turn", position: 2, date: "2006" }] }]
  const pair = parseCompanions([
    { title: "One Good Turn", publishedDate: "2006", description: "The sequel to Case Histories." },
    { title: "Case Histories", publishedDate: "2004", description: "" },
  ])
  assert.equal(pair.length, 1)
  const out = addCompanions(real, pair)
  assert.deepEqual(out.map((l) => l.name), ["Jackson Brodie"])
})

test("built-in series fill what the databases miss (Pat Barker, Kate Atkinson)", () => {
  const today = new Date("2026-12-17")
  const pb = (title: string, publishedDate: string) => ({ title, author: "Pat Barker", publishedDate })
  const shelf = [pb("Voyage Home", "2023"), pb("The silence of the girls", "2018"), pb("Noonday", "2015"), pb("Toby's room", "2012")]
  const wikidataRegen = [{ name: "Regeneration Trilogy", books: [{ title: "Regeneration", position: null, date: "1991" }], sources: 1 }]
  const lists = foldSameSeries(mergeSeries(knownSeriesFor("Pat Barker"), wikidataRegen))
  const index = buildSeriesIndex(shelf, new Map([["Pat Barker", lists]]), new Map(), today)
  assert.equal(index.get("Voyage Home-Pat Barker")!.name, "Women of Troy")
  assert.equal(positionLabel(index.get("Voyage Home-Pat Barker")!), "Book 3 of 3")
  assert.equal(positionLabel(index.get("The silence of the girls-Pat Barker")!), "Book 1 of 3")
  assert.equal(index.get("Toby's room-Pat Barker")!.name, "Life Class")
  assert.equal(positionLabel(index.get("Noonday-Pat Barker")!), "Book 3 of 3")
  assert.equal(lists.filter((l) => l.name.startsWith("Regeneration")).length, 1)

  const guessedPair = [{ name: "Life After Life", books: [{ title: "Life After Life", position: 1, date: "2013" }, { title: "A God in Ruins", position: 2, date: "2015" }], sources: 1 }]
  const ka = dropSubsetSeries(foldSameSeries(mergeSeries(knownSeriesFor("Kate Atkinson"), guessedPair)))
  assert.deepEqual(ka.map((l) => l.name), ["Todd Family"])
})
