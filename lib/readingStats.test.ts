import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { computeStats, goalPace, normalizeGoals, type StatsInput } from "./readingStats.ts"

const now = new Date(2026, 11, 16) // 16 December 2026

const input: StatsInput = {
  books: [
    { title: "Tom Lake", author: "Ann Patchett", pageCount: 309, publishedDate: "2023-08-01" },
    { title: "Circe", author: "Madeline Miller", pageCount: 393 },
    { title: "Bel Canto", author: "Ann Patchett", pageCount: 318 },
    { title: "Small Things Like These", author: "Claire Keegan", pageCount: 128 },
    { title: "Old Favourite", author: "Kazuo Ishiguro" },
    { title: "Next One", author: "Ann Patchett", publishedDate: "2027-03-04" },
    { title: "Out Already", author: "Ann Patchett", publishedDate: "2026-01-01" },
  ],
  readBooks: [
    "Tom Lake-Ann Patchett",
    "Circe-Madeline Miller",
    "Bel Canto-Ann Patchett",
    "Small Things Like These-Claire Keegan",
    "Old Favourite-Kazuo Ishiguro",
    "Gone Book-Someone Else",
  ],
  wantToReadBooks: ["Next One-Ann Patchett"],
  bookRatings: {
    "Tom Lake-Ann Patchett": "loved",
    "Circe-Madeline Miller": "loved",
    "Small Things Like These-Claire Keegan": "didnt-like",
    "Old Favourite-Kazuo Ishiguro": "loved",
  },
  readDates: {
    "Tom Lake-Ann Patchett": { year: 2026, month: 8 },
    "Circe-Madeline Miller": { year: 2026, month: 3 },
    "Small Things Like These-Claire Keegan": { year: 2026, month: 8 },
    "Bel Canto-Ann Patchett": { year: 2025, month: 5 },
    "Old Favourite-Kazuo Ishiguro": { before: 2026 },
  },
}

describe("reading stats, this year", () => {
  const s = computeStats(input, "year", now)

  it("counts only books finished this year", () => {
    assert.equal(s.booksRead, 3)
    assert.equal(s.previousYearRead, 1)
    assert.equal(s.loved, 2)
    assert.equal(s.pages, 309 + 393 + 128)
  })

  it("finds the busiest month", () => {
    assert.equal(s.bars.length, 12)
    assert.equal(s.busiest?.fullLabel, "August")
    assert.equal(s.busiest?.count, 2)
  })

  it("lists authors new this year, not ones read before", () => {
    assert.deepEqual(s.newAuthors.sort(), ["Claire Keegan", "Madeline Miller"])
    assert.equal(s.topAuthors[0].name, "Ann Patchett")
  })

  it("puts the latest loved book first", () => {
    assert.deepEqual(s.lovedBooks.map((b) => b.title), ["Tom Lake", "Circe"])
  })

  it("finds longest and shortest", () => {
    assert.equal(s.longest?.title, "Circe")
    assert.equal(s.shortest?.title, "Small Things Like These")
    assert.deepEqual(s.ratings, { loved: 2, liked: 0, notForMe: 1 })
  })

  it("shows only books still to come", () => {
    assert.deepEqual(s.comingUp.map((b) => b.title), ["Next One"])
  })
})

describe("reading stats, all years", () => {
  const s = computeStats(input, "all", now)

  it("counts every read book, even ones no longer in the list", () => {
    assert.equal(s.booksRead, 6)
    assert.equal(s.loved, 3)
  })

  it("puts undated and 'a while ago' reads under Earlier", () => {
    assert.equal(s.bars[0].label, "Earlier")
    assert.equal(s.bars[0].count, 2)
    assert.deepEqual(s.bars.slice(1).map((b) => [b.label, b.count]), [["2025", 1], ["2026", 3]])
  })
})

describe("reading goals", () => {
  it("keeps only sensible goals", () => {
    assert.deepEqual(normalizeGoals({ "2027": 28, "2026": 0, bad: 4, "2025": "x" }), { "2027": 28 })
    assert.deepEqual(normalizeGoals(null), {})
  })

  it("describes the pace", () => {
    assert.equal(goalPace(28), "About 2 or 3 a month")
    assert.equal(goalPace(24), "About 2 a month")
    assert.equal(goalPace(6), "About 1 every 2 months")
  })
})
