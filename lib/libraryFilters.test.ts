import assert from "node:assert/strict"
import { describe, it } from "node:test"
import {
  decodeEntities,
  cleanDisplayTitle,
  dropNamesakeOutliers,
  filterLibraryBooks,
  looksNonEnglish,
  isAllowedLibraryBook,
  isArchivalRecord,
  isPlaceholderTitle,
  isLikelyDifferentAuthor,
  isEnglishLanguage,
  isRerelease,
  isSpecialEdition,
  isSummarizedOrStudyGuide,
  normalizeLanguageCode,
} from "./libraryFilters.ts"

describe("language filtering", () => {
  it("treats English variants as English", () => {
    assert.equal(normalizeLanguageCode("eng"), "en")
    assert.equal(normalizeLanguageCode("en-US"), "en")
    assert.equal(normalizeLanguageCode("en_GB"), "en")
    assert.equal(isEnglishLanguage("en"), true)
    assert.equal(isEnglishLanguage("eng"), true)
    assert.equal(isEnglishLanguage("en-GB"), true)
    assert.equal(isEnglishLanguage(""), true)
    assert.equal(isEnglishLanguage(["ita", "eng"]), true)
  })

  it("rejects non-English languages", () => {
    assert.equal(isEnglishLanguage("fr"), false)
    assert.equal(isEnglishLanguage("spa"), false)
    assert.equal(isEnglishLanguage(["jpn"]), false)
    assert.equal(isAllowedLibraryBook({ title: "L'Étranger", language: "fr" }), false)
  })
})

describe("summarized and study-guide editions", () => {
  it("rejects summaries and notes editions from the title or subtitle", () => {
    assert.equal(isSummarizedOrStudyGuide({ title: "Circe: A Summary" }), true)
    assert.equal(isSummarizedOrStudyGuide({ title: "The Odyssey", subtitle: "SparkNotes Study Guide" }), true)
    assert.equal(isSummarizedOrStudyGuide({ title: "Pride and Prejudice", subtitle: "Cliffs Notes" }), true)
    assert.equal(isSummarizedOrStudyGuide({ title: "Pride and Prejudice", subtitle: "Notes" }), true)
    assert.equal(isSummarizedOrStudyGuide({ title: "Pride and prejudice", subtitle: "notes" }), true)
    assert.equal(
      isSummarizedOrStudyGuide({
        title: "The Great Gatsby",
        description: "This book is a summary of the original novel and is not the original work.",
      }),
      true,
    )
  })

  it("keeps original novels whose blurbs mention source material", () => {
    assert.equal(
      isSummarizedOrStudyGuide({
        title: "Circe",
        description: "A retelling based on the Odyssey, following the witch of Aiaia.",
      }),
      false,
    )
    assert.equal(isAllowedLibraryBook({ title: "The Shelter", language: "en" }), true)
    assert.equal(isAllowedLibraryBook({ title: "Circe Free Preview", language: "en" }), false)
  })
})

describe("original editions vs reissues", () => {
  it("rejects special reissues advertised in the subtitle", () => {
    assert.equal(isRerelease({ title: "The Hunger Games", subtitle: "Movie Tie-In Edition" }), true)
    assert.equal(isRerelease({ title: "Dune", subtitle: "50th Anniversary Edition" }), true)
    assert.equal(isRerelease({ title: "1984", subtitle: "Deluxe Illustrated Edition" }), true)
    assert.equal(isAllowedLibraryBook({ title: "Normal People", subtitle: "TV Tie-In Edition", language: "en" }), false)
  })

  it("does not treat myth retellings as media reissues", () => {
    assert.equal(
      isRerelease({
        title: "The Song of Achilles",
        description: "A dazzling retelling of the Iliad, based on the friendship of Achilles and Patroclus.",
      }),
      false,
    )
  })

  it("rejects graded readers and abridged versions", () => {
    assert.equal(isSpecialEdition({ title: "Jane Eyre", subtitle: "Penguin Readers Level 5" }), true)
    assert.equal(isSpecialEdition({ title: "Oliver Twist", subtitle: "Abridged Edition" }), true)
    assert.equal(isAllowedLibraryBook({ title: "Great Expectations", subtitle: "Oxford Bookworms", language: "en" }), false)
  })
})

describe("filterLibraryBooks", () => {
  it("rejects omnibus collections of multiple original books", () => {
    assert.equal(
      isAllowedLibraryBook({
        title: "The Hunger Games / Catching Fire / Mockingjay",
        language: "en",
      }),
      false,
    )
    assert.equal(
      isAllowedLibraryBook({
        title: "The Hunger Games Trilogy (Hunger Games / Catching Fire / Mockingjay)",
        language: "eng",
      }),
      false,
    )
  })

  it("keeps English original editions only", () => {
    const kept = filterLibraryBooks([
      { title: "Klara and the Sun", language: "en" },
      { title: "Klara and the Sun", subtitle: "Movie Tie-In Edition", language: "en" },
      { title: "Klara and the Sun", subtitle: "A Summary", language: "en" },
      { title: "Klara y el Sol", language: "es" },
      { title: "Klara and the Sun", language: "eng" },
    ])
    assert.deepEqual(
      kept.map((book) => `${book.title}|${book.language}`),
      ["Klara and the Sun|en", "Klara and the Sun|eng"],
    )
  })
})

describe("namesakes and archival records", () => {
  it("drops a namesake with a middle initial", () => {
    const book = {
      title: "The Book of Dan",
      author: "Daniel Mason",
      authors: ["Daniel Mason"],
      description: "The first autobiography of Daniel W. Mason",
      publishedDate: "2021-01-01",
    }
    assert.equal(isLikelyDifferentAuthor(book), true)
    assert.equal(isAllowedLibraryBook(book), false)
  })

  it("keeps the author's own books", () => {
    const own = {
      title: "A Registry of My Passage Upon the Earth",
      author: "Daniel Mason",
      description: "A Pulitzer Prize Finalist: This collection of moving short stories by Daniel Mason",
      publishedDate: "2020-01-01",
      isbn: "9781984880000",
    }
    const noName = { title: "North Woods", author: "Daniel Mason", description: "A novel about a house in the woods" }
    const ownMiddle = { title: "X", author: "George R. R. Martin", description: "By George R. R. Martin" }
    assert.equal(isAllowedLibraryBook(own), true)
    assert.equal(isLikelyDifferentAuthor(noName), false)
    assert.equal(isLikelyDifferentAuthor(ownMiddle), false)
  })

  it("drops archival records", () => {
    const deeds = {
      title: "Daniel Mason Deeds",
      author: "Daniel Mason",
      description: "Deeds for land bought and sold in Massachusetts and New Hampshire by Daniel Mason.",
      publishedDate: "1759-01-01",
    }
    assert.equal(isArchivalRecord(deeds), true)
    assert.equal(isAllowedLibraryBook(deeds), false)
    assert.equal(isArchivalRecord({ title: "Pride and Prejudice", author: "Jane Austen", publishedDate: "1813" }), false)
  })
})

describe("placeholder titles", () => {
  it("hides books announced without a name", () => {
    assert.equal(isPlaceholderTitle({ title: "Untitled" }), true)
    assert.equal(isPlaceholderTitle({ title: "Untitled Rebus Novel" }), true)
    assert.equal(isAllowedLibraryBook({ title: "Untitled", author: "Ian Rankin" }), false)
    assert.equal(isPlaceholderTitle({ title: "New John Rebus Thriller" }), true)
    assert.equal(isPlaceholderTitle({ title: "New Cormoran Strike Novel 8" }), true)
  })

  it("keeps real titles that contain the word", () => {
    assert.equal(isPlaceholderTitle({ title: "The Untitled Life" }), false)
    assert.equal(isPlaceholderTitle({ title: "Midnight and Blue" }), false)
    assert.equal(isPlaceholderTitle({ title: "New Moon" }), false)
    assert.equal(isPlaceholderTitle({ title: "The New Book of Rhymes" }), false)
  })
})

describe("translated editions with a missing or wrong language", () => {
  it("drops titles in Hebrew and other non-Latin scripts", () => {
    assert.equal(looksNonEnglish({ title: "קבר דוהר", language: "en" }), true)
    assert.equal(isAllowedLibraryBook({ title: "קבר דוהר", author: "Robert Galbraith" }), false)
  })

  it("drops a German title with no description", () => {
    assert.equal(isAllowedLibraryBook({ title: "Ruf des Kuckucks", author: "Robert Galbraith" }), false)
  })

  it("drops a book whose description is in German", () => {
    assert.equal(
      looksNonEnglish({
        title: "Der Seidenspinner",
        description: "Als der Schriftsteller Owen Quine verschwindet, bittet seine Frau den Privatdetektiv Cormoran Strike, ihn zu finden. Sie glaubt, dass er sich nur versteckt hat, wie schon so oft. Doch Strike findet nicht nur ihn, sondern auch eine Leiche.",
      }),
      true,
    )
  })

  it("keeps English books, including ones with foreign words in the title", () => {
    assert.equal(isAllowedLibraryBook({ title: "The Cuckoo's Calling", language: "en", description: "When a troubled model falls to her death from a snow-covered Mayfair balcony, it is assumed that she has committed suicide. However, her brother has his doubts, and calls in private investigator Cormoran Strike." }), true)
    assert.equal(isAllowedLibraryBook({ title: "Les Misérables", language: "en", description: "Victor Hugo's novel of the French underworld follows the ex-convict Jean Valjean in his search for redemption and the people who are drawn into his life." }), true)
    assert.equal(isAllowedLibraryBook({ title: "Die Hard", language: "en" }), true)
    assert.equal(isAllowedLibraryBook({ title: "Circe", language: "en" }), true)
    assert.equal(isAllowedLibraryBook({ title: "North Woods" }), true)
  })
})

describe("odd results seen on the shelf (Dec 2026)", () => {
  const b = (title: string, author: string, extra: Record<string, unknown> = {}) => ({
    title,
    author,
    authors: [author],
    description: "A novel about things.",
    publisher: "Penguin",
    categories: ["Fiction"],
    publishedDate: "2020-01-01",
    isbn: "9780000000000",
    ...extra,
  })

  it("drops a novelist's namesakes and stray records", () => {
    const kennedy = [
      b("Stations", "Louise Kennedy", { publishedDate: "2026-09-24" }),
      b("Trespasses", "Louise Kennedy", { publishedDate: "2022-04-14" }),
      b("Trespasses", "Louise Kennedy", { publishedDate: "2023-10-31" }),
      b("Trespasses", "Louise Kennedy", { publishedDate: "2025-10-23" }),
      b("Stations", "Louise Kennedy", { publishedDate: "2026-11-03" }),
      b("The End of the World Is a Cul de Sac", "Louise Kennedy", { publishedDate: "2023-12-05" }),
      b("The Idiot's Guide to Magic", "Louise Kennedy", { categories: ["Self-Help"], publishedDate: "2019-03-15" }),
      b("The Idiot's Guide To Magic", "Louise Kennedy", { categories: ["Body, Mind & Spirit"] }),
      b("Bailey Boat Cat", "Louise Kennedy", { categories: ["Sports & Recreation"] }),
      b("The Way it Was", "Louise Kennedy", { categories: ["Juvenile Nonfiction"] }),
      b("Sex with the Wrong Men", "Louise Kennedy", { categories: ["Biography & Autobiography"] }),
      b("Voodoo and Vodun", "Louise Kennedy", { publishedDate: "1890-01-01", isbn: "", description: "", publisher: "", categories: [] }),
    ]
    const kept = dropNamesakeOutliers(filterLibraryBooks(kennedy)).map((x) => x.title)
    assert.deepEqual(kept, ["Stations", "Trespasses", "Trespasses", "Trespasses", "Stations", "The End of the World Is a Cul de Sac"])
  })

  it("drops bare records and decades-old namesakes but keeps real books", () => {
    const miller = [
      b("Circe", "Madeline Miller", { publishedDate: "2018-04-19" }),
      b("The Song of Achilles", "Madeline Miller", { publishedDate: "2011-09-05" }),
      b("Galatea", "Madeline Miller", { publishedDate: "2013-07-04" }),
      b("Mestra", "Madeline Miller", { publishedDate: "2026-09-29" }),
      b("The Voice that Would Not be Silenced", "Madeline Miller", { description: "", publisher: "", categories: [], publishedDate: "2022-01-01" }),
      b("Poodles as Pets", "Madeline Miller", { description: "", publisher: "", categories: ["Poodles"], publishedDate: "1955-01-01" }),
    ]
    assert.deepEqual(
      dropNamesakeOutliers(miller).map((x) => x.title),
      ["Circe", "The Song of Achilles", "Galatea", "Mestra"],
    )
  })

  it("keeps library subject headings and plays by the real author", () => {
    const barker = [
      b("Regeneration", "Pat Barker", { publishedDate: "1991-01-01" }),
      b("Double Vision", "Pat Barker", { categories: ["Divorced men"], publishedDate: "2003-01-01" }),
      b("Border Crossing", "Pat Barker", { categories: ["Child psychotherapy"] }),
      b("Life Class", "Pat Barker"),
      b("Abandonment", "Pat Barker", { categories: ["Drama"] }),
    ]
    assert.equal(dropNamesakeOutliers(barker).length, 5)
  })

  it("keeps a novelist's own memoir", () => {
    const patchett = [
      b("Bel Canto", "Ann Patchett"),
      b("Commonwealth", "Ann Patchett"),
      b("The Dutch House", "Ann Patchett"),
      b("Tom Lake", "Ann Patchett"),
      b("These Precious Days", "Ann Patchett", { categories: ["Biography & Autobiography"], description: "From the New York Times bestselling author of The Dutch House, essays." }),
    ]
    assert.equal(dropNamesakeOutliers(patchett).length, 5)
  })

  it("uses Open Library's free-text subjects too", () => {
    const ol = (title: string, subjects: string[]) => b(title, "Louise Kennedy", { id: `OL/works/${title}`, categories: subjects })
    const books = [
      ol("Trespasses", ["English literature"]),
      ol("Stations", ["Fiction"]),
      ol("The End of the World Is a Cul de Sac", ["Short stories", "Ireland"]),
      ol("Bailey Boat Cat", ["Cats", "Sailing"]),
      ol("Effective groupwork", ["Group work in education"]),
      ol("Sex With All the Wrong Men", []),
    ]
    books[books.length - 1].description = ""
    assert.deepEqual(dropNamesakeOutliers(books).map((x) => x.title), ["Trespasses", "Stations", "The End of the World Is a Cul de Sac"])
  })

  it("drops two-in-one volumes and co-written namesake books in an author search", () => {
    const books = [
      b("Union Street", "Pat Barker"),
      b("Blow Your House Down", "Pat Barker"),
      b("Regeneration", "Pat Barker"),
      b("Life Class", "Pat Barker"),
      b("Union Street & Blow You House Down", "Pat Barker", { categories: [] }),
      b("The Between the Lions Book for Parents", "Linda K. Rath", { authors: ["Linda K. Rath", "Pat Barker"], categories: ["Education"] }),
    ]
    assert.deepEqual(dropNamesakeOutliers(books, "Pat Barker").map((x) => x.title), ["Union Street", "Blow Your House Down", "Regeneration", "Life Class"])
  })

  it("leaves authors with only a few books alone", () => {
    const few = [b("A Novel", "Jo Smith"), b("Cat Care", "Jo Smith", { categories: ["Pets"] })]
    assert.equal(dropNamesakeOutliers(few).length, 2)
  })

  it("drops box sets, bookseller listings, large print and special formats", () => {
    assert.equal(isAllowedLibraryBook(b("The Regeneration Trilogy", "Pat Barker")), false)
    assert.equal(isAllowedLibraryBook(b("Pat Barker Trilogy", "Pat Barker")), false)
    assert.equal(isAllowedLibraryBook(b("Pat Barker Mixed B S/Wx21 3 Free", "Pat Barker", { description: "" })), false)
    assert.equal(isAllowedLibraryBook(b("Regeneration", "Pat Barker", { publisher: "Charnwood", publishedDate: "1914-07-01" })), false)
    assert.equal(isAllowedLibraryBook(b("Circe", "Madeline Miller", { subtitle: "Dyslexia Friendly Edition" })), false)
    assert.equal(isAllowedLibraryBook(b("The Voyage Home", "Pat Barker", { subtitle: "Signed Edition" })), false)
    assert.equal(isAllowedLibraryBook(b("Border Crossing Showcard", "Pat Barker")), false)
    assert.equal(isAllowedLibraryBook(b("CENTURY's DAUGHTER (DUMPBIN 2", "Pat Barker")), false)
    assert.equal(isAllowedLibraryBook(b("No Title Exists", "Kate Atkinson")), false)
    assert.equal(isAllowedLibraryBook(b("The Voyage Home", "Pat Barker")), true)
  })

  it("tidies format notes off titles", () => {
    assert.equal(cleanDisplayTitle("Big Sky (kindle)"), "Big Sky")
    assert.equal(cleanDisplayTitle("Transcription [Paperback]"), "Transcription")
    assert.equal(cleanDisplayTitle("Life After Life"), "Life After Life")
  })
})

describe("tidying book text", () => {
  it("decodes entities left in descriptions", () => {
    assert.equal(decodeEntities("(SUNDAY TIMES, UK) \u2022&#xa0;The highly"), "(SUNDAY TIMES, UK) \u2022 The highly")
    assert.equal(decodeEntities("Rock &amp; roll, it&#39;s &rsquo;"), "Rock & roll, it's \u2019")
    assert.equal(decodeEntities("&bogus; stays"), "&bogus; stays")
  })

  it("hides numbered box sets", () => {
    assert.equal(isAllowedLibraryBook({ title: "The Slough House Thrillers Books 1-3", author: "Mick Herron", authors: ["Mick Herron"], language: "en", description: "x" } as any), false)
    assert.equal(isAllowedLibraryBook({ title: "Slow Horses", author: "Mick Herron", authors: ["Mick Herron"], language: "en", description: "x" } as any), true)
  })

  it("hides transliterated foreign titles with no description", () => {
    assert.equal(looksNonEnglish({ title: "Qadhaya Ghamidha", description: "" } as any), true)
    assert.equal(looksNonEnglish({ title: "The Iraq Story", description: "" } as any), false)
    assert.equal(looksNonEnglish({ title: "Quiet", description: "" } as any), false)
  })
})
