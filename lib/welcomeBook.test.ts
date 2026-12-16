import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { bookLayout, placeBook, welcomeSeenKey } from "./welcomeBook.ts"

const ipad = { width: 1180, height: 820 }
const phone = { width: 390, height: 844 }

describe("welcome book layout", () => {
  it("shows two pages on an iPad and one on a phone", () => {
    assert.equal(bookLayout(ipad).twoPages, true)
    assert.equal(bookLayout(phone).twoPages, false)
    assert.ok(bookLayout(phone).pageWidth <= phone.width - 32)
  })

  it("keeps the book inside the screen height", () => {
    const small = { width: 1024, height: 600 }
    const { pageHeight } = bookLayout(small)
    assert.ok(pageHeight + 96 <= small.height)
  })
})

describe("placing the book", () => {
  const book = { width: 620, height: 520 }

  it("centres the book when nothing is highlighted", () => {
    assert.deepEqual(placeBook(ipad, book, null), { left: 280, top: 150 })
  })

  it("stays centred when the target is in the header", () => {
    const authors = { left: 994, top: 12, width: 160, height: 60 }
    assert.deepEqual(placeBook(ipad, book, authors), { left: 280, top: 150 })
  })

  it("moves aside so a book card on the left stays visible", () => {
    const card = { left: 32, top: 280, width: 360, height: 60 }
    const spot = placeBook(ipad, book, card)
    assert.ok(spot.left > card.left + card.width)
  })

  it("goes below a wide target near the top of the screen", () => {
    const description = { left: 50, top: 110, width: 525, height: 115 }
    const spot = placeBook(ipad, book, description)
    assert.ok(spot.top >= description.top + description.height)
  })

  it("covers as little as possible when nothing is clear", () => {
    const huge = { left: 0, top: 300, width: 1180, height: 300 }
    const spot = placeBook(ipad, book, huge)
    assert.ok(spot.top + book.height <= ipad.height)
  })

  it("remembers the guide per person", () => {
    assert.equal(welcomeSeenKey("sam"), "bookshelf_welcome_seen_sam")
  })
})
