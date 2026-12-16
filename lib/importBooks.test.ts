import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { deflateRawSync } from "node:zlib"
import {
  authorCounts,
  booksFromCsv,
  booksFromFiles,
  booksFromJson,
  cleanImportedTitle,
  firstAuthor,
  parseCsv,
  sameBook,
  textFilesFromZip,
  titleKey,
} from "./importBooks.ts"

/** A tiny zip writer for tests (deflate for every file) */
function makeZip(files: { path: string; text: string }[]): Uint8Array {
  const parts: Buffer[] = []
  const central: Buffer[] = []
  let offset = 0
  for (const f of files) {
    const name = Buffer.from(f.path)
    const raw = Buffer.from(f.text)
    const data = deflateRawSync(raw)
    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(data.length, 18)
    local.writeUInt32LE(raw.length, 22)
    local.writeUInt16LE(name.length, 26)
    parts.push(local, name, data)
    const c = Buffer.alloc(46)
    c.writeUInt32LE(0x02014b50, 0)
    c.writeUInt16LE(8, 10)
    c.writeUInt32LE(data.length, 20)
    c.writeUInt32LE(raw.length, 24)
    c.writeUInt16LE(name.length, 28)
    c.writeUInt32LE(offset, 42)
    central.push(c, name)
    offset += 30 + name.length + data.length
  }
  const dir = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(files.length, 8)
  end.writeUInt16LE(files.length, 10)
  end.writeUInt32LE(dir.length, 12)
  end.writeUInt32LE(offset, 16)
  return new Uint8Array(Buffer.concat([...parts, dir, end]))
}

describe("reading CSV", () => {
  it("handles quotes, commas and line breaks inside quotes", () => {
    const rows = parseCsv('﻿Title,Author\r\n"Circe, a novel","Miller, Madeline"\n"Line\nbreak",X\n')
    assert.deepEqual(rows, [["Title", "Author"], ["Circe, a novel", "Miller, Madeline"], ["Line\nbreak", "X"]])
  })
})

describe("titles and authors", () => {
  it("takes shop wording off titles", () => {
    assert.equal(cleanImportedTitle("Circe (Kindle Edition)"), "Circe")
    assert.equal(cleanImportedTitle("Project Hail Mary (Unabridged)"), "Project Hail Mary")
    assert.equal(cleanImportedTitle("The Women: A Novel"), "The Women")
    assert.equal(cleanImportedTitle("Case Histories (Jackson Brodie Book 1)"), "Case Histories")
    assert.equal(cleanImportedTitle("Wolf Hall"), "Wolf Hall")
  })

  it("turns 'Surname, First' around and keeps the first of several authors", () => {
    assert.equal(firstAuthor("Miller, Madeline"), "Madeline Miller")
    assert.equal(firstAuthor("Jane Doe, John Roe"), "Jane Doe")
    assert.equal(firstAuthor("Douglas Preston; Lincoln Child"), "Douglas Preston")
    assert.equal(firstAuthor("Kate Atkinson"), "Kate Atkinson")
  })

  it("matches the same book however it is written", () => {
    assert.ok(sameBook({ title: "The Women: A Novel", author: "Kristin Hannah" }, { title: "Women", author: "Hannah, Kristin" }))
    assert.ok(!sameBook({ title: "Circe", author: "Madeline Miller" }, { title: "Circe", author: "Someone Else" }))
    assert.equal(titleKey("Case Histories (Jackson Brodie Book 1)"), "case histories")
  })
})

describe("Audible library", () => {
  const csv = [
    "Asin,Title,Authors,Narrators,Purchase Date,Is Finished,Content Type",
    "B01,Circe (Unabridged),Madeline Miller,Perdita Weeks,2019-03-14,true,Audiobook",
    "B02,Project Hail Mary,Andy Weir,Ray Porter,2021-05-04,false,Audiobook",
    "B03,The Daily,The New York Times,,2022-01-01,false,Podcast",
  ].join("\n")

  it("reads titles, authors, finished and month", () => {
    const books = booksFromCsv(csv, "audible")
    assert.equal(books.length, 2)
    assert.deepEqual(
      books.map((b) => [b.title, b.author, b.finished, b.acquired]),
      [["Circe", "Madeline Miller", true, "2019-03"], ["Project Hail Mary", "Andy Weir", false, "2021-05"]],
    )
  })

  it("reads Library.csv out of Audible.zip", async () => {
    const zip = makeZip([
      { path: "Audible/Library/Library.csv", text: csv },
      { path: "Audible/Listening/Listening.csv", text: "Asin,Title\nB09,Something Else" },
    ])
    const files = await textFilesFromZip(zip)
    assert.equal(files.length, 2)
    const books = booksFromFiles(files, "audible")
    assert.deepEqual(books.map((b) => b.title), ["Circe", "Project Hail Mary"])
  })
})

describe("Kindle", () => {
  it("keeps book rows and leaves out apps when the file says which is which", () => {
    const csv = [
      "ASIN,ProductName,OrderDate,ContentType",
      "B0K1,Wolf Hall (Kindle Edition),2012-07-01T10:00:00Z,Kindle eBook",
      "B0K2,Some Game App,2013-01-01,Mobile App",
      "B0K1,Wolf Hall,2012-07-01,Kindle eBook",
    ].join("\n")
    const books = booksFromFiles([{ path: "Digital-Ordering.1/Digital Items.csv", text: csv }], "kindle")
    assert.equal(books.length, 1)
    assert.equal(books[0].title, "Wolf Hall")
    assert.equal(books[0].author, "")
    assert.equal(books[0].acquired, "2012-07")
  })

  it("finds titles with ASINs inside JSON files", () => {
    const json = JSON.stringify({ rights: [{ resource: { ASIN: "B0K3", "Product Name": "Hamnet" } }] })
    const books = booksFromJson(json, "kindle")
    assert.deepEqual(books.map((b) => [b.title, b.asin]), [["Hamnet", "B0K3"]])
  })

  it("uses other files only when the usual book lists give nothing", () => {
    const books = booksFromFiles([{ path: "Kindle/Something.csv", text: "ASIN,Title\nB1,Hamnet" }], "kindle")
    assert.equal(books.length, 1)
  })
})

describe("author suggestions", () => {
  it("counts books per author, most first", () => {
    const counts = authorCounts([{ author: "Kate Atkinson" }, { author: "Atkinson, Kate" }, { author: "Ann Patchett" }])
    assert.deepEqual(counts[0], { author: "Kate Atkinson", count: 2 })
  })
})
