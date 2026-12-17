export type LibraryBookLike = {
  id?: string
  title?: string
  author?: string
  authors?: string[]
  isbn?: string
  subtitle?: string
  description?: string
  language?: string | string[]
  publisher?: string
  categories?: string[]
  pageCount?: number
  publishedDate?: string | null
}

const ENGLISH_CODES = new Set(["en", "eng", "english", "und", "undetermined"])

const TITLE_SUMMARY_PATTERNS: RegExp[] = [
  /\bsummar(y|ies)\b/i,
  /\bcondensed\b/i,
  /\babridg(e|ed|ement|ment)\b/i,
  /\bspark\s*notes?\b/i,
  /\bcliffs?\s*notes?\b/i,
  /\bstudy\s+guide\b/i,
  /\bstudy\s+notes\b/i,
  /\brevision\s+notes?\b/i,
  /\bexam\s+notes?\b/i,
  /\bbook\s+notes\b/i,
  /\bplot\s+summary\b/i,
  /\bin\s+a\s+nutshell\b/i,
  /\bshortened\s+(version|edition)\b/i,
  /\bbrief\s+(version|edition)\b/i,
  /\breaders?'?\s+digest\b/i,
  /\bshmoop\b/i,
  /\blitcharts\b/i,
  /\bbrightsummaries\b/i,
  /\bbookcaps\b/i,
  /\bthe\s+essentials?\s+of\b/i,
  /\byoung\s+readers?\s+edition\b/i,
  /\bchildren'?s\s+edition\b/i,
]

const SUBTITLE_SUMMARY_PATTERNS: RegExp[] = [
  /^notes$/i,
  /\bstudy\s+notes\b/i,
  /\bcliffs?\s*notes?\b/i,
  /\bspark\s*notes?\b/i,
  /\bstudy\s+guide\b/i,
]

const DESCRIPTION_SUMMARY_PATTERNS: RegExp[] = [
  /\bthis\s+(book|edition|volume)\s+is\s+a\s+summary\b/i,
  /\bthis\s+is\s+a\s+summary\s+of\b/i,
  /\bbook\s+summary\s+of\b/i,
  /\ba\s+condensed\s+version\s+of\b/i,
  /\ban?\s+abridged\s+(version|edition)\s+of\b/i,
  /\bnot\s+the\s+(original|complete)\s+(book|novel|work)\b/i,
  /\bstudy\s+guide\s+for\b/i,
]

const SUMMARY_PUBLISHERS = [
  "sparknotes",
  "spark notes",
  "cliffs notes",
  "cliff notes",
  "cliffsnotes",
  "shmoop",
  "litcharts",
  "brightsummaries",
  "bookcaps",
  "bookrags",
  "gradesaver",
  "enotes",
  "course hero",
]

const SPECIAL_EDITION_INDICATORS = [
  "penguin readers",
  "elt graded reader",
  "graded reader",
  "elt reader",
  "english language teaching",
  "easy reader",
  "beginner reader",
  "intermediate reader",
  "oxford bookworms",
  "macmillan readers",
  "cambridge readers",
  "black cat",
  "green apple",
  "dominoes",
  "abridged",
  "simplified edition",
  "simplified version",
  "adapted edition",
  "adapted version",
  "retold edition",
  "retold by",
  "dyslexia friendly",
  "dyslexia-friendly",
  "signed edition",
  "signed copy",
]

// Large-print reprint houses: their editions often carry odd dates (Regeneration "1914")
const LARGE_PRINT_PUBLISHERS = ["charnwood", "ulverscroft", "thorndike", "isis large print", "isis publishing", "wheeler publishing", "magna large print", "center point", "soundings"]

const TITLE_RERELEASE_KEYWORDS = [
  "tie-in",
  "movie tie-in",
  "tv tie-in",
  "netflix tie-in",
  "film tie-in",
  "media tie-in",
  "movie edition",
  "tv edition",
  "film edition",
  "netflix edition",
  "streaming edition",
  "television edition",
  "anniversary edition",
  "special edition",
  "collector's edition",
  "collectors edition",
  "deluxe edition",
  "premium edition",
  "limited edition",
  "exclusive edition",
  "gift edition",
  "holiday edition",
  "christmas edition",
  "illustrated edition",
  "boxed set",
  "box set",
  "reissue",
  "reprint",
  "new edition",
  "revised edition",
  "updated edition",
  "expanded edition",
  "enhanced edition",
  "second edition",
  "third edition",
  "fourth edition",
  "fifth edition",
  "movie cover",
  "tv cover",
  "film cover",
  "netflix cover",
  "media tie-in",
  "cinematic edition",
  "theatrical edition",
  "director's cut",
  "extended edition",
  "uncut edition",
  "complete edition",
  "definitive edition",
  "author's preferred edition",
  "restored edition",
  "remastered edition",
  "large print edition",
  "large print",
  "mass market edition",
  "book club edition",
  "movie adaptation",
  "film adaptation",
  "tv adaptation",
  "netflix adaptation",
]

const DESCRIPTION_RERELEASE_KEYWORDS = [
  "movie tie-in",
  "tv tie-in",
  "film tie-in",
  "netflix tie-in",
  "media tie-in",
  "tie-in edition",
  "anniversary edition",
  "special edition",
  "collector's edition",
  "deluxe edition",
  "limited edition",
  "this reissue",
  "this reprint",
  "reissued edition",
  "now a major motion picture",
  "now a netflix series",
  "now a tv series",
  "now a major motion picture",
  "movie tie-in edition",
]

function asText(value: unknown): string {
  return typeof value === "string" ? value : ""
}

function languageList(book: LibraryBookLike): string[] {
  if (Array.isArray(book.language)) {
    return book.language.filter((value): value is string => typeof value === "string")
  }
  if (typeof book.language === "string" && book.language.trim()) {
    return [book.language]
  }
  return []
}

export function normalizeLanguageCode(lang: string | null | undefined): string {
  const raw = (lang || "").toLowerCase().trim().replace(/_/g, "-")
  if (!raw) return ""
  if (raw === "eng" || raw === "english") return "en"
  if (raw.startsWith("en-") || raw === "en") return "en"
  return raw
}

export function isEnglishLanguage(lang: string | string[] | null | undefined): boolean {
  const values = Array.isArray(lang) ? lang : [lang || ""]
  if (values.every((value) => !value)) return true
  return values.some((value) => {
    const normalized = normalizeLanguageCode(value)
    return !normalized || ENGLISH_CODES.has(normalized) || normalized === "en"
  })
}

export function editionIdentityText(book: LibraryBookLike): string {
  const categories = Array.isArray(book.categories) ? book.categories.join(" ") : ""
  return [book.title, book.subtitle, book.publisher, categories].filter(Boolean).join(" ").toLowerCase()
}

export function isSummarizedOrStudyGuide(book: LibraryBookLike): boolean {
  const identity = editionIdentityText(book)
  const description = asText(book.description).toLowerCase()
  const publisher = asText(book.publisher).toLowerCase()
  const subtitle = asText(book.subtitle)

  if (SUMMARY_PUBLISHERS.some((name) => publisher.includes(name) || identity.includes(name))) {
    return true
  }
  if (TITLE_SUMMARY_PATTERNS.some((pattern) => pattern.test(identity))) {
    return true
  }
  if (SUBTITLE_SUMMARY_PATTERNS.some((pattern) => pattern.test(subtitle))) {
    return true
  }
  if (DESCRIPTION_SUMMARY_PATTERNS.some((pattern) => pattern.test(description))) {
    return true
  }
  return false
}

export function isCollectedEdition(book: LibraryBookLike): boolean {
  const title = asText(book.title)
  const subtitle = asText(book.subtitle)
  const identity = `${title} ${subtitle}`
  if (/\s\/\s/.test(identity)) return true
  if (/\bomnibus\b/i.test(identity)) return true
  if (/\b(box|boxed)\s+set\b/i.test(identity)) return true
  if (/\bcomplete\s+(trilogy|series|collection|quartet)\b/i.test(identity)) return true
  // "The Regeneration Trilogy", "Pat Barker Trilogy": several novels in one volume
  if (/\b(trilogy|quartet|quintet)\b/i.test(title)) return true
  // Bookseller stock listings such as "Pat Barker Mixed B S/Wx21 3 Free"
  if (/\bmixed\b/i.test(title) && /\bx\d+\b|s\/w/i.test(title)) return true
  if (/\b(showcard|dump\s?bin|counter\s?pack|c\/pk|bc only|b special|reading group guides?)\b/i.test(identity)) return true
  const author = primaryAuthor(book)
  if (author.includes(" ") && title.toLowerCase().includes(author.toLowerCase())) return true
  // Multi-book collections and bundles (title only: single books often mention a bundle in the description)
  if (/\b(collection set|books collection|book set|multi-book|bundle)\b/i.test(identity)) return true
  if (/\d+\s*books?\s*collection|\d+-book\s*collection/i.test(identity)) return true
  // "The Slough House Thrillers Books 1-3", "Books One to Three"
  if (/\b(books|novels|volumes)\s+(\d+|one|two|three|four)\s*(-|–|—|to|&|and)\s*(\d+|two|three|four|five|six)\b/i.test(identity)) return true
  return false
}

// Excerpts, Storycuts, samples and short reads are not the full publication
const NOT_FULL_PUBLICATION_INDICATORS = [
  "storycuts",
  "story cuts",
  "excerpt",
  "sample chapter",
  "short read",
  "kindle single",
  "amazon single",
  "digital short",
  "single short",
]

export function isPartialPublication(book: LibraryBookLike): boolean {
  const identity = editionIdentityText(book)
  return NOT_FULL_PUBLICATION_INDICATORS.some((indicator) => identity.includes(indicator))
}

export function isSpecialEdition(book: LibraryBookLike): boolean {
  const identity = editionIdentityText(book)
  const description = asText(book.description).toLowerCase()
  const combined = `${identity} ${description}`
  const title = asText(book.title).toLowerCase()
  const pageCount = book.pageCount || 0

  if (isSummarizedOrStudyGuide(book)) {
    return true
  }

  if (SPECIAL_EDITION_INDICATORS.some((indicator) => combined.includes(indicator))) {
    return true
  }

  const publisher = asText(book.publisher).toLowerCase()
  if (LARGE_PRINT_PUBLISHERS.some((name) => publisher.includes(name))) {
    return true
  }

  if (/\blevel\s+\d+\b/i.test(title) || /\blevel\s+(one|two|three|four|five|six|seven|eight|nine|ten)\b/i.test(title)) {
    return true
  }

  if (
    pageCount > 0 &&
    pageCount < 100 &&
    (/\breader\b/i.test(combined) || combined.includes("graded") || /\belt\b/i.test(combined) || /\blevel\b/i.test(combined))
  ) {
    return true
  }

  if (/\belt\b/i.test(combined) || combined.includes("english language teaching")) {
    return true
  }

  return false
}

function isLikelyFutureOriginal(book: LibraryBookLike): boolean {
  if (!book.publishedDate) return false
  const year = new Date(book.publishedDate).getFullYear()
  const nextYear = new Date().getFullYear() + 1
  return !Number.isNaN(year) && year >= nextYear
}

const TITLE_PROMO_KEYWORDS = [
  "free preview",
  "sample chapter",
  "preview edition",
  "advance reader",
  "uncorrected proof",
  "not for sale",
  "review copy",
]

const DESCRIPTION_PROMO_PATTERNS: RegExp[] = [
  /\bthis\s+is\s+a\s+free\s+preview\b/i,
  /\badvance\s+reader\s+copy\b/i,
  /\buncorrected\s+proof\b/i,
]

export function isPromotionalCopy(book: LibraryBookLike): boolean {
  const identity = editionIdentityText(book)
  const description = asText(book.description).toLowerCase()
  if (TITLE_PROMO_KEYWORDS.some((keyword) => identity.includes(keyword))) {
    return true
  }
  return DESCRIPTION_PROMO_PATTERNS.some((pattern) => pattern.test(description))
}

export function isRerelease(book: LibraryBookLike): boolean {
  if (isLikelyFutureOriginal(book)) {
    return false
  }

  const identity = editionIdentityText(book)
  const description = asText(book.description).toLowerCase()

  if (TITLE_RERELEASE_KEYWORDS.some((keyword) => identity.includes(keyword))) {
    return true
  }
  // Recent books (and ones with no usable date) often say "now a major motion picture"
  // in the description of the original edition, so only the title counts for them.
  const year = book.publishedDate ? new Date(book.publishedDate).getFullYear() : Number.NaN
  if (Number.isNaN(year) || year >= new Date().getFullYear() - 2) {
    return false
  }
  if (DESCRIPTION_RERELEASE_KEYWORDS.some((keyword) => description.includes(keyword))) {
    return true
  }
  return false
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
}

function primaryAuthor(book: LibraryBookLike): string {
  return asText(book.authors?.[0] || book.author).trim()
}

// Catalogs sometimes file a namesake under the same name. "The Book of Dan" is
// listed under "Daniel Mason" but its description is about "Daniel W. Mason".
// When the text names the author only with an extra middle name or initial,
// it is someone else.
export function isLikelyDifferentAuthor(book: LibraryBookLike): boolean {
  const name = primaryAuthor(book)
  // "Atkinson, Kate" style names are rare from the catalogs; leave them alone
  if (name.includes(",")) return false
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length < 2) return false
  const first = escapeRegExp(words[0])
  const last = escapeRegExp(words[words.length - 1])
  const ownMiddle = new Set(words.slice(1, -1).map((w) => w.replace(/\./g, "").toLowerCase()))
  const text = [book.title, book.subtitle, book.description].map(asText).join(" ")

  const exact = new RegExp(`\\b${escapeRegExp(words.join(" ")).replace(/ /g, "\\s+")}\\b`, "i")
  if (exact.test(text)) return false

  // "Daniel W. Mason", "Daniel Wesley Mason": one or two capitalized middle parts
  const variant = new RegExp(`\\b${first}\\s+((?:[A-Za-z][a-z]*\\.?\\s+){1,2})${last}\\b`, "gi")
  for (const match of text.matchAll(variant)) {
    const middle = match[1].trim().split(/\s+/)
    const capitalized = middle.every((part) => /^[A-Z]/.test(part))
    const differs = middle.some((part) => !ownMiddle.has(part.replace(/\./g, "").toLowerCase()))
    if (capitalized && differs) return true
  }
  return false
}

const ARCHIVAL_TITLE_PATTERN =
  /\b(deeds?|indentures?|ledgers?|account\s+books?|land\s+grants?|family\s+papers|papers|records|manuscripts?)\b/i

// Library catalogs mix in archival items such as "Daniel Mason Deeds" (1759):
// land records and papers that carry a person's name but are not books by them
export function isArchivalRecord(book: LibraryBookLike): boolean {
  const title = `${asText(book.title)} ${asText(book.subtitle)}`
  const lastName = primaryAuthor(book).split(/\s+/).pop() || ""
  if (lastName && ARCHIVAL_TITLE_PATTERN.test(title) && new RegExp(`\\b${escapeRegExp(lastName)}\\b`, "i").test(title)) {
    return true
  }
  const year = parseInt(asText(book.publishedDate), 10)
  if (!Number.isNaN(year) && year < 1800 && !asText(book.isbn)) return true
  return false
}

// Catalogs list announced books before they have a name ("Untitled", "Untitled Novel 3",
// "New John Rebus Thriller")
export function isPlaceholderTitle(book: LibraryBookLike): boolean {
  const title = asText(book.title).trim()
  if (!title || /^(untitled|unknown title|no title|tba|tbc)\b/i.test(title)) return true
  return /^(new|untitled)\b[\w\s'\u2019.-]*\b(novel|thriller|mystery|book)(\s+\d+)?$/i.test(title)
}

// Scripts that never appear in an English edition's title
const NON_LATIN_SCRIPT = /[\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u3400-\u9FFF\uAC00-\uD7AF]/

const ENGLISH_WORDS = new Set(["the", "and", "of", "to", "in", "is", "was", "with", "his", "her", "that", "for", "a", "an", "it", "she", "he", "this", "from", "by", "their", "who", "on"])
const FOREIGN_WORDS = new Set([
  // German
  "der", "das", "und", "ein", "eine", "nicht", "ist", "mit", "sich", "auf", "dem", "den", "zu", "von", "ihr", "sie", "wird", "auch", "nach", "aus",
  // French
  "les", "et", "est", "une", "dans", "pour", "qui", "avec", "sur", "pas", "elle", "du", "au", "ces", "sont",
  // Spanish / Portuguese / Italian
  "el", "los", "las", "y", "por", "con", "una", "para", "su", "como", "pero", "del", "não", "uma", "com", "il", "di", "che", "della", "gli", "è",
  // Dutch / Scandinavian
  "het", "een", "niet", "zijn", "och", "att", "är", "og", "ikke", "jeg",
])
// Words that only mark a foreign title (not also English words such as "die" or "la")
const FOREIGN_TITLE_WORDS = new Set(["der", "das", "des", "und", "ein", "eine", "les", "et", "une", "los", "las", "y", "del", "della", "het", "een", "och", "og"])

function words(text: string): string[] {
  return text.toLowerCase().split(/[^\p{L}']+/u).filter(Boolean)
}

/**
 * Catches translated editions whose language field is missing or wrong:
 * a title in a non-Latin script, a description mostly in another language,
 * or (with no description) a title built from foreign words such as
 * "Ruf des Kuckucks".
 */
export function looksNonEnglish(book: LibraryBookLike): boolean {
  const title = asText(book.title)
  if (NON_LATIN_SCRIPT.test(title)) return true
  const description = words(asText(book.description)).slice(0, 120)
  if (description.length >= 12) {
    let english = 0
    let foreign = 0
    for (const w of description) {
      if (ENGLISH_WORDS.has(w)) english++
      else if (FOREIGN_WORDS.has(w)) foreign++
    }
    return foreign > english * 2 && foreign >= 4
  }
  const titleWords = words(title)
  // A "q" without a "u" marks a transliterated title ("Qadhaya Ghamidha")
  return titleWords.some((w) => FOREIGN_TITLE_WORDS.has(w) || /q(?!u)/.test(w)) && !titleWords.some((w) => ENGLISH_WORDS.has(w))
}

export function isAllowedLibraryBook(book: LibraryBookLike): boolean {
  if (isPlaceholderTitle(book)) return false
  if (!isEnglishLanguage(book.language)) return false
  if (looksNonEnglish(book)) return false
  if (isLikelyDifferentAuthor(book)) return false
  if (isArchivalRecord(book)) return false
  if (isSummarizedOrStudyGuide(book)) return false
  if (isCollectedEdition(book)) return false
  if (isSpecialEdition(book)) return false
  if (isRerelease(book)) return false
  if (isPromotionalCopy(book)) return false
  if (isPartialPublication(book)) return false
  return true
}

// Shop listings tack the format onto the title: "Big Sky (kindle)"
const FORMAT_SUFFIX =
  /\s*[([](kindle( edition)?|ebook|e-book|audiobook|audio ?cd|unabridged|paperback|hardcover|hardback|mass market( paperback)?|large print)[)\]]\s*$/i

export function cleanDisplayTitle(title: string): string {
  let result = title
  while (FORMAT_SUFFIX.test(result)) result = result.replace(FORMAT_SUFFIX, "")
  return result.trim() || title
}

const FICTION_CATEGORY = /\b(fiction|drama|poetry|literary collections|literature|short stories|novels?)\b/i

// Top-level subjects a novelist's namesake writes in ("The Idiot's Guide to Magic",
// "Bailey Boat Cat", "Poodles as Pets"). Library subject headings such as
// "Detective and mystery stories" or "Divorced men" are left alone: real novels carry them.
const NONFICTION_CATEGORIES = [
  "antiques", "architecture", "art", "bibles", "biography", "body, mind", "business", "computers",
  "cooking", "crafts", "design", "education", "family & relationships", "foreign language",
  "games", "gardening", "health", "history", "house & home", "humor", "juvenile nonfiction",
  "language arts", "law", "mathematics", "medical", "music", "nature", "performing arts", "pets",
  "philosophy", "photography", "political science", "psychology", "reference", "religion",
  "science", "self-help", "social science", "sports", "study aids", "technology", "transportation",
  "travel", "true crime", "poodles", "dogs", "cats",
]

function isNonfictionOnly(book: LibraryBookLike): boolean {
  const categories = Array.isArray(book.categories) ? book.categories : []
  if (categories.length === 0) return false
  if (categories.some((c) => FICTION_CATEGORY.test(c))) return false
  return categories.every((c) => NONFICTION_CATEGORIES.some((name) => c.toLowerCase().startsWith(name)))
}

// Open Library subjects are free text ("Cats", "Sailing", "Fiction, general"),
// so there a list with subjects but none about fiction is enough
function isOpenLibraryNonfiction(book: LibraryBookLike): boolean {
  if (!asText(book.id).startsWith("OL")) return false
  const categories = Array.isArray(book.categories) ? book.categories : []
  return categories.length > 0 && !categories.some((c) => FICTION_CATEGORY.test(c))
}

function bookYear(book: LibraryBookLike): number {
  const year = parseInt(asText(book.publishedDate), 10)
  return Number.isNaN(year) ? Number.NaN : year
}

/**
 * Looks at all of one author's books together to spot namesakes and stray
 * records that a single book can't reveal:
 * - a novelist's list with self-help, pets or how-to books (another person, same name)
 * - books decades older than the rest of the author's work ("Poodles as Pets", 1955)
 * - bare records with no description, publisher or subject ("The Voice that Would
 *   Not be Silenced"), when the author has plenty of proper books
 * Authors with only a few books are left alone, as there is too little to compare.
 */
export function dropNamesakeOutliers<T extends LibraryBookLike>(books: T[], shelfAuthor?: string): T[] {
  const groups = new Map<string, T[]>()
  for (const book of books) {
    // An author search's results all belong to that author, even co-written ones listed under someone else
    const key = (shelfAuthor || primaryAuthor(book)).toLowerCase().replace(/[^a-z\s]/g, "").replace(/\s+/g, " ").trim()
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(book)
  }
  const dropped = new Set<T>()
  for (const group of groups.values()) {
    if (group.length < 4) continue

    const categorized = group.filter((b) => Array.isArray(b.categories) && b.categories.length > 0)
    const fiction = categorized.filter((b) => b.categories!.some((c) => FICTION_CATEGORY.test(c)))
    const mostlyFiction = categorized.length >= 3 && fiction.length / categorized.length >= 0.5
    if (mostlyFiction) {
      // A novelist's own memoir or essays name their novels or call them an author
      const fictionTitles = fiction
        .map((b) => asText(b.title).toLowerCase().trim())
        .filter((t) => t.length >= 5)
      const ownNonfiction = (book: T) => {
        const text = `${asText(book.subtitle)} ${asText(book.description)}`.toLowerCase()
        return (
          /\b(novelist|bestselling author|best-selling author|prize-winning|award-winning|booker|author of)\b/.test(text) ||
          fictionTitles.some((t) => text.includes(t))
        )
      }
      for (const book of group) if ((isNonfictionOnly(book) || isOpenLibraryNonfiction(book)) && !ownNonfiction(book)) dropped.add(book)
    }

    const described = group.filter((b) => asText(b.description).trim().length > 0)
    if (described.length >= 2 && described.length * 2 >= group.length) {
      for (const book of group) {
        // Open Library's publisher field is often junk ("Not Avail"), so it doesn't count there
        const bare =
          !asText(book.description).trim() &&
          !(book.categories || []).length &&
          (!asText(book.publisher).trim() || asText(book.id).startsWith("OL"))
        if (bare) dropped.add(book)
      }
    }

    // Two books bound together: "Union Street & Blow Your House Down"
    const simple = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, " ").replace(/^(the|a|an) /, "").trim()
    const titles = new Set(group.map((b) => simple(asText(b.title))))
    for (const book of group) {
      const parts = asText(book.title).split(/\s+&\s+|\s*\/\s*/)
      if (parts.length >= 2 && parts.filter((p) => titles.has(simple(p))).length >= 1 && parts.every((p) => simple(p).length > 0)) {
        dropped.add(book)
      }
    }

    // Strip off the oldest books while they sit 30+ years before everything else
    const dated = group.filter((b) => !dropped.has(b) && !Number.isNaN(bookYear(b))).sort((a, b) => bookYear(a) - bookYear(b))
    for (let i = 0; i < dated.length - 3; i++) {
      if (bookYear(dated[i + 1]) - bookYear(dated[i]) >= 30) {
        for (let j = 0; j <= i; j++) dropped.add(dated[j])
      }
    }
  }
  return dropped.size === 0 ? books : books.filter((book) => !dropped.has(book))
}

export function filterLibraryBooks<T extends LibraryBookLike>(books: T[]): T[] {
  return books.filter((book) => isAllowedLibraryBook(book))
}

const NAMED_ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", rsquo: "\u2019", lsquo: "\u2018",
  ldquo: "\u201C", rdquo: "\u201D", mdash: "\u2014", ndash: "\u2013", hellip: "\u2026", bull: "\u2022",
}

/** Turns "&#xa0;", "&#39;" and "&amp;" left in book descriptions into the characters they stand for. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10)
      if (!Number.isFinite(n) || n <= 0 || n > 0x10ffff) return whole
      return n === 0xa0 ? " " : String.fromCodePoint(n)
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? whole
  })
}
