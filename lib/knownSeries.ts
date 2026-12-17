import type { SeriesList } from "./series"

/**
 * A backstop for well-known series that the book databases miss or get wrong.
 * Each book is "Title|year".
 * finished: the series is complete, so "Book 2 of 3" can show.
 */
type Known = { author: string; name: string; finished?: boolean; books: string[] }

const KNOWN: Known[] = [
  { author: "Pat Barker", name: "Regeneration", finished: true, books: ["Regeneration|1991", "The Eye in the Door|1993", "The Ghost Road|1995"] },
  { author: "Pat Barker", name: "Life Class", finished: true, books: ["Life Class|2007", "Toby's Room|2012", "Noonday|2015"] },
  { author: "Pat Barker", name: "Women of Troy", finished: true, books: ["The Silence of the Girls|2018", "The Women of Troy|2021", "The Voyage Home|2024"] },
  { author: "Kate Atkinson", name: "Todd Family", finished: true, books: ["Life After Life|2013", "A God in Ruins|2015"] },
  {
    author: "Louise Penny",
    name: "Chief Inspector Gamache",
    books: [
      "Still Life|2005", "A Fatal Grace|2006", "The Cruelest Month|2007", "A Rule Against Murder|2008",
      "The Brutal Telling|2009", "Bury Your Dead|2010", "A Trick of the Light|2011", "The Beautiful Mystery|2012",
      "How the Light Gets In|2013", "The Long Way Home|2014", "The Nature of the Beast|2015", "A Great Reckoning|2016",
      "Glass Houses|2017", "Kingdom of the Blind|2018", "A Better Man|2019", "All the Devils Are Here|2020",
      "The Madness of Crowds|2021", "A World of Curiosities|2022", "The Grey Wolf|2024", "The Black Wolf|2025",
    ],
  },
  {
    author: "Ann Cleeves",
    name: "Vera Stanhope",
    books: [
      "The Crow Trap|1999", "Telling Tales|2005", "Hidden Depths|2007", "Silent Voices|2011", "The Glass Room|2012",
      "Harbour Street|2014", "The Moth Catcher|2015", "The Seagull|2017", "The Darkest Evening|2020", "The Rising Tide|2022",
    ],
  },
  {
    author: "Ann Cleeves",
    name: "Shetland",
    books: ["Raven Black|2006", "White Nights|2008", "Red Bones|2009", "Blue Lightning|2010", "Dead Water|2013", "Thin Air|2014", "Cold Earth|2016", "Wild Fire|2018"],
  },
  { author: "Ann Cleeves", name: "Two Rivers", books: ["The Long Call|2019", "The Heron's Cry|2021", "The Raging Storm|2023"] },
]

/** The built-in series for one author, as series lists . */
export function knownSeriesFor(author: string): SeriesList[] {
  const a = author.trim().toLowerCase()
  return KNOWN.filter((k) => k.author.toLowerCase() === a).map((k) => ({
    name: k.name,
    sources: k.finished ? 2 : 1,
    books: k.books.map((entry, i) => {
      const [title, year] = entry.split("|")
      return { title, position: i + 1, date: year ?? "" }
    }),
  }))
}
