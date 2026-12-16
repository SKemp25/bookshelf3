import { test } from "node:test"
import assert from "node:assert/strict"
import { upcomingFromAppleResults } from "./appleUpcoming.ts"

const now = new Date("2026-12-16T12:00:00Z")

test("keeps only the author's books that are not out yet", () => {
  const books = upcomingFromAppleResults(
    [
      { trackId: 1, trackName: "Miss Lambert Steps Aboard Danger", artistName: "Kazuo Ishiguro", releaseDate: "2027-03-09T07:00:00Z", description: "<p>Richard meets Miss Lambert.</p>", artworkUrl100: "https://x/100x100bb.jpg", genres: ["Fiction & Literature", "Books"] },
      { trackId: 2, trackName: "Klara and the Sun", artistName: "Kazuo Ishiguro", releaseDate: "2021-03-02T08:00:00Z" },
      { trackId: 3, trackName: "Something Else", artistName: "Someone Ishiguro", releaseDate: "2027-05-01T07:00:00Z" },
    ],
    "Kazuo Ishiguro",
    now,
  )
  assert.equal(books.length, 1)
  assert.equal(books[0].title, "Miss Lambert Steps Aboard Danger")
  assert.equal(books[0].publishedDate, "2027-03-09")
  assert.equal(books[0].description, "Richard meets Miss Lambert.")
  assert.equal(books[0].thumbnail, "https://x/600x600bb.jpg")
  assert.deepEqual(books[0].categories, ["Fiction & Literature"])
})

test("drops '(A Novel)' from the title and ignores bad dates", () => {
  const books = upcomingFromAppleResults(
    [
      { trackId: 4, trackName: "Our Noble Selves (A Novel)", artistName: "Kate Atkinson", releaseDate: "2027-01-20T08:00:00Z" },
      { trackId: 5, trackName: "No Date", artistName: "Kate Atkinson" },
    ],
    "Kate Atkinson",
    now,
  )
  assert.deepEqual(books.map((b) => b.title), ["Our Noble Selves"])
})
