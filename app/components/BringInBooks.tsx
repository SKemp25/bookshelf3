"use client"

import { useMemo, useRef, useState } from "react"
import { Download, Loader2, BookCheck, BookOpen, X } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import {
  SOURCE_LABEL,
  authorCounts,
  booksFromFiles,
  guessSource,
  authorKey,
  textFilesFromZip,
  titleKey,
  type FoundBook,
  type ImportSource,
  type ReviewChoice,
} from "@/lib/importBooks"

export type ImportResult = {
  books: { title: string; author: string; source: ImportSource; acquired?: string; read: boolean }[]
  follow: string[]
}

const UNKNOWN_AUTHOR = "Author unknown"
const PAGE = 100

// ---------------------------------------------------------------------------
// Settings section

export function BringInBooksSetting({
  on,
  onToggle,
  onOpen,
  importedCount,
  onRemoveAll,
}: {
  on: boolean
  onToggle: (on: boolean) => void
  onOpen: () => void
  importedCount: number
  onRemoveAll: () => void
}) {
  const [confirmRemove, setConfirmRemove] = useState(false)
  return (
    <section className="space-y-3 rounded-xl border-2 border-gray-200 bg-white p-4" aria-labelledby="bring-in-books-title">
      <div className="flex items-start gap-4">
        <div className="flex-1 space-y-1">
          <h3 id="bring-in-books-title" className="text-lg font-bold text-gray-900">
            Bring in my books
          </h3>
          <p className="text-base text-gray-700">
            Add books you already have on Audible or Kindle. You download a list from Amazon and drop it here. We never
            ask for your passwords.
          </p>
        </div>
        <Switch checked={on} onCheckedChange={onToggle} aria-label="Bring in my books" className="mt-1 scale-125" />
      </div>
      {on && (
        <button
          type="button"
          onClick={onOpen}
          className="flex min-h-[3.25rem] w-full items-center justify-center gap-3 rounded-xl px-4 text-base font-bold"
          style={{ background: "var(--nl-accent, #C4541A)", color: "var(--nl-on-accent, #fff)" }}
        >
          <Download className="h-5 w-5" aria-hidden="true" />
          Bring in books from Audible or Kindle
        </button>
      )}
      {importedCount > 0 && (
        <div className="flex flex-wrap items-center gap-3 text-base text-gray-700">
          <span>
            {importedCount} {importedCount === 1 ? "book" : "books"} brought in so far.
          </span>
          {!confirmRemove ? (
            <button type="button" className="min-h-[2.75rem] font-bold underline" onClick={() => setConfirmRemove(true)}>
              Take them off my shelf
            </button>
          ) : (
            <span className="flex flex-wrap items-center gap-2">
              <span className="font-bold">Take all {importedCount} off your shelf?</span>
              <button
                type="button"
                className="min-h-[2.75rem] rounded-lg border-2 border-gray-300 px-3 font-bold"
                onClick={() => {
                  onRemoveAll()
                  setConfirmRemove(false)
                }}
              >
                Yes, take them off
              </button>
              <button type="button" className="min-h-[2.75rem] px-3 font-bold underline" onClick={() => setConfirmRemove(false)}>
                Keep them
              </button>
            </span>
          )}
        </div>
      )}
    </section>
  )
}

// ---------------------------------------------------------------------------
// The import itself

type Step = "choose" | "reading" | "authors" | "review"

const STEPS: Record<ImportSource, { time: string; file: string; steps: React.ReactNode[] }> = {
  audible: {
    time: "Amazon sends it in 1 to 2 days",
    file: "Audible.zip",
    steps: [
      <>
        Open Amazon’s{" "}
        <a href="https://www.amazon.com/hz/privacy-central/data-requests/preview.html" target="_blank" rel="noreferrer" className="font-bold underline">
          Request your data
        </a>{" "}
        page and sign in there (not here).
      </>,
      <>
        Choose <strong>Audible</strong>, then confirm the email Amazon sends you.
      </>,
      <>
        In a day or two Amazon emails a download link. Download <strong>Audible.zip</strong> and drop it here as it is.
      </>,
    ],
  },
  kindle: {
    time: "Amazon sends it in a few days",
    file: "Kindle.zip",
    steps: [
      <>
        Open Amazon’s{" "}
        <a href="https://www.amazon.com/hz/privacy-central/data-requests/preview.html" target="_blank" rel="noreferrer" className="font-bold underline">
          Request your data
        </a>{" "}
        page and sign in there (not here).
      </>,
      <>
        Choose <strong>Kindle</strong>. If you see <strong>Digital purchases</strong> or <strong>Your Orders</strong>, choose that
        too. Confirm the email Amazon sends you.
      </>,
      <>
        When Amazon emails the download links, download the zip files and drop them here as they are. You can drop several at
        once.
      </>,
    ],
  },
}

async function readDroppedFiles(files: File[]): Promise<{ path: string; text: string }[]> {
  const out: { path: string; text: string }[] = []
  for (const file of files) {
    const lower = file.name.toLowerCase()
    if (lower.endsWith(".zip")) {
      const bytes = new Uint8Array(await file.arrayBuffer())
      out.push(...(await textFilesFromZip(bytes)).map((f) => ({ path: `${file.name}/${f.path}`, text: f.text })))
    } else if (lower.endsWith(".csv") || lower.endsWith(".json")) {
      out.push({ path: file.name, text: await file.text() })
    }
  }
  return out
}

/** Asks the server for authors of titles that have none, a few at a time */
async function findAuthors(books: FoundBook[], onProgress: (done: number, total: number) => void): Promise<void> {
  const missing = books.filter((b) => !b.author)
  const BATCH = 12
  for (let i = 0; i < missing.length; i += BATCH) {
    const batch = missing.slice(i, i + BATCH)
    try {
      const resp = await fetch("/api/import-authors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ titles: batch.map((b) => b.title) }),
      })
      if (resp.ok) {
        const data = await resp.json()
        batch.forEach((b, j) => {
          const a = data?.authors?.[j]
          if (typeof a === "string" && a.trim()) b.author = a.trim()
        })
      }
    } catch {
      // leave these without an author; the reader can still keep them
    }
    onProgress(Math.min(i + BATCH, missing.length), missing.length)
  }
}

export function BringInBooksDialog({
  open,
  onOpenChange,
  shelfBooks,
  readIds,
  onImport,
  followedAuthors,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Books already on the shelf, to say "already on your shelf" */
  shelfBooks: { title: string; author: string }[]
  readIds: Set<string>
  followedAuthors: string[]
  onImport: (result: ImportResult) => void
}) {
  const [source, setSource] = useState<ImportSource>("audible")
  const [step, setStep] = useState<Step>("choose")
  const [error, setError] = useState("")
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [found, setFound] = useState<FoundBook[]>([])
  const [choices, setChoices] = useState<Map<string, ReviewChoice>>(new Map())
  const [follow, setFollow] = useState<Set<string>>(new Set())
  const [dragging, setDragging] = useState(false)
  // Narrowing the review list for big libraries; bulk buttons act on what is shown
  const [filterText, setFilterText] = useState("")
  const [filterAuthor, setFilterAuthor] = useState("")
  const [fromYear, setFromYear] = useState("")
  const [toYear, setToYear] = useState("")
  const [filterChoice, setFilterChoice] = useState<"" | ReviewChoice>("")
  const [showCount, setShowCount] = useState(PAGE)
  const inputRef = useRef<HTMLInputElement>(null)

  // Books already on the shelf, by title + author, and whether each is marked read
  const shelfIndex = useMemo(() => {
    const index = new Map<string, boolean>()
    for (const s of shelfBooks) {
      const k = `${titleKey(s.title)}|${authorKey(s.author)}`
      index.set(k, index.get(k) || readIds.has(`${s.title}-${s.author}`))
    }
    return index
  }, [shelfBooks, readIds])
  const shelfKey = (b: { title: string; author: string }) => `${titleKey(b.title)}|${authorKey(b.author)}`

  const clearFilters = () => {
    setFilterText("")
    setFilterAuthor("")
    setFromYear("")
    setToYear("")
    setFilterChoice("")
    setShowCount(PAGE)
  }

  const reset = () => {
    clearFilters()
    setStep("choose")
    setError("")
    setFound([])
    setChoices(new Map())
    setFollow(new Set())
  }

  const close = (next: boolean) => {
    if (!next) reset()
    onOpenChange(next)
  }

  const handleFiles = async (list: FileList | File[] | null) => {
    const files = Array.from(list || [])
    if (files.length === 0) return
    setError("")
    // A file named Audible… or Kindle… decides the source, whichever card is picked
    const named = files.map((f) => guessSource(f.name)).find(Boolean) || source
    setSource(named)
    setStep("reading")
    try {
      const texts = await readDroppedFiles(files)
      const books = booksFromFiles(texts, named)
      if (books.length === 0) {
        setError(
          named === "audible"
            ? "We couldn’t find a book list in that file. Drop the Audible.zip file from Amazon’s email, without opening it."
            : "We couldn’t find a book list in that file. Drop the zip files from Amazon’s email, without opening them.",
        )
        setStep("choose")
        return
      }
      if (books.some((b) => !b.author)) {
        setStep("authors")
        setProgress({ done: 0, total: books.filter((b) => !b.author).length })
        await findAuthors(books, (done, total) => setProgress({ done, total }))
      }
      const initial = new Map<string, ReviewChoice>()
      for (const b of books) {
        const onShelfRead = shelfIndex.get(shelfKey(b)) === true
        initial.set(b.key, b.finished || onShelfRead ? "read" : b.author ? "owned" : "skip")
      }
      const followed = new Set(followedAuthors.map((a) => a.toLowerCase()))
      const suggested = authorCounts(books.filter((b) => b.author))
        .filter((a) => a.count >= 3 && !followed.has(a.author.toLowerCase()))
        .slice(0, 5)
        .map((a) => a.author)
      setFound(books.sort((a, b) => (b.acquired || "").localeCompare(a.acquired || "") || a.title.localeCompare(b.title)))
      setChoices(initial)
      setFollow(new Set(suggested))
      setStep("review")
    } catch {
      setError("That file couldn’t be opened. Please try the file from Amazon’s email again.")
      setStep("choose")
    }
  }

  const keptCount = useMemo(() => Array.from(choices.values()).filter((c) => c !== "skip").length, [choices])
  const readCount = useMemo(() => Array.from(choices.values()).filter((c) => c === "read").length, [choices])
  const authorsToSuggest = useMemo(() => {
    const followed = new Set(followedAuthors.map((a) => a.toLowerCase()))
    return authorCounts(found.filter((b) => b.author && choices.get(b.key) !== "skip"))
      .filter((a) => !followed.has(a.author.toLowerCase()))
      .slice(0, 24)
  }, [found, choices, followedAuthors])

  const years = useMemo(() => {
    const set = new Set(found.map((b) => b.acquired?.slice(0, 4)).filter(Boolean) as string[])
    return Array.from(set).sort()
  }, [found])
  const allAuthors = useMemo(() => authorCounts(found.filter((b) => b.author)), [found])
  const undated = useMemo(() => found.filter((b) => !b.acquired).length, [found])
  const filtering = Boolean(filterText.trim() || filterAuthor || fromYear || toYear || filterChoice)

  const visible = useMemo(() => {
    const text = filterText.trim().toLowerCase()
    return found.filter((b) => {
      if (filterAuthor && authorKey(b.author) !== filterAuthor) return false
      if (text && !b.title.toLowerCase().includes(text) && !b.author.toLowerCase().includes(text)) return false
      const year = b.acquired?.slice(0, 4)
      if ((fromYear || toYear) && !year) return false
      if (fromYear && year! < fromYear) return false
      if (toYear && year! > toYear) return false
      if (filterChoice && (choices.get(b.key) || "skip") !== filterChoice) return false
      return true
    })
  }, [found, filterText, filterAuthor, fromYear, toYear, filterChoice, choices])

  /** Sets every book in the current list (all pages, not only the first 100) */
  const setShown = (choice: ReviewChoice) => {
    const keys = visible.map((b) => b.key)
    setChoices((prev) => {
      const next = new Map(prev)
      keys.forEach((k) => next.set(k, choice))
      return next
    })
    // A list filtered by status would empty itself; show the result instead
    if (filterChoice && filterChoice !== choice) setFilterChoice("")
  }

  const finish = () => {
    const books = found
      .filter((b) => (choices.get(b.key) || "skip") !== "skip")
      .map((b) => ({
        title: b.title,
        author: b.author || UNKNOWN_AUTHOR,
        source: b.source,
        acquired: b.acquired,
        read: choices.get(b.key) === "read",
      }))
    onImport({ books, follow: Array.from(follow) })
    close(false)
  }

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="!flex max-h-[92vh] w-[calc(100vw-1.5rem)] !max-w-4xl flex-col !gap-0 overflow-hidden !p-0">
        <DialogHeader className="border-b border-gray-200 px-6 py-5 text-left">
          <DialogTitle className="text-2xl font-bold">Bring in my books</DialogTitle>
          <DialogDescription className="text-base text-gray-700">
            {step === "review"
              ? "Check the list. Nothing is added until you say so."
              : "Add books you already have. The file is read on this device, and we keep only the books you choose."}
          </DialogDescription>
        </DialogHeader>

        {step === "choose" && (
          <div className="min-h-0 space-y-5 overflow-y-auto px-6 py-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Where your books are">
              {(["audible", "kindle"] as ImportSource[]).map((s) => (
                <button
                  key={s}
                  type="button"
                  role="radio"
                  aria-checked={source === s}
                  onClick={() => setSource(s)}
                  className="flex min-h-[4.75rem] flex-col items-start justify-center gap-1 rounded-xl border-2 px-4 py-3 text-left"
                  style={
                    source === s
                      ? { borderColor: "var(--nl-accent, #C4541A)", background: "var(--nl-accent-soft, #FBEDE4)" }
                      : { borderColor: "#DAD6D0", background: "#fff" }
                  }
                >
                  <span className="text-lg font-bold text-gray-900">{SOURCE_LABEL[s]}</span>
                  <span className="text-sm text-gray-700">{STEPS[s].time}</span>
                </button>
              ))}
              <div className="flex min-h-[4.75rem] flex-col justify-center gap-1 rounded-xl border-2 border-dashed border-gray-300 px-4 py-3">
                <span className="text-lg font-bold text-gray-800">Apple Books, Kobo</span>
                <span className="text-sm text-gray-700">They don’t share book lists yet</span>
              </div>
            </div>

            <div className="flex flex-col gap-6 rounded-xl border border-gray-200 bg-gray-50 p-5 md:flex-row">
              <div className="flex-1 space-y-3">
                <h3 className="text-xl font-bold text-gray-900">Your {SOURCE_LABEL[source]} books</h3>
                <ol className="list-decimal space-y-2 pl-6 text-base leading-relaxed text-gray-800">
                  {STEPS[source].steps.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
                <p className="text-sm text-gray-700">Someone helping you? They can do these steps on a computer, then drop the file here.</p>
              </div>
              <div className="flex-1 space-y-3">
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragging(false)
                    handleFiles(e.dataTransfer.files)
                  }}
                  className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed bg-white p-6 text-center"
                  style={{ borderColor: dragging ? "var(--nl-accent, #C4541A)" : "#C9A48C" }}
                >
                  <Download className="h-9 w-9" style={{ color: "var(--nl-accent, #8A3410)" }} aria-hidden="true" />
                  <span className="text-base text-gray-800">Drop {STEPS[source].file} here</span>
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    className="min-h-[3.25rem] rounded-xl px-6 text-base font-bold"
                    style={{ background: "var(--nl-accent, #C4541A)", color: "var(--nl-on-accent, #fff)" }}
                  >
                    Choose file
                  </button>
                  <input
                    ref={inputRef}
                    type="file"
                    accept=".zip,.csv,.json,application/zip,text/csv"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      handleFiles(e.target.files)
                      e.target.value = ""
                    }}
                  />
                </div>
                {error && (
                  <p role="alert" className="rounded-lg border-2 border-red-200 bg-red-50 p-3 text-base text-red-900">
                    {error}
                  </p>
                )}
                <p className="text-sm text-gray-700">
                  Next, you check the list. Books come in as Owned, and you pick which ones you’ve read.
                </p>
              </div>
            </div>
          </div>
        )}

        {(step === "reading" || step === "authors") && (
          <div className="flex flex-col items-center gap-4 px-6 py-16 text-center" role="status" aria-live="polite">
            <Loader2 className="h-10 w-10 animate-spin" style={{ color: "var(--nl-accent, #C4541A)" }} aria-hidden="true" />
            {step === "reading" ? (
              <p className="text-lg font-bold">Reading your file…</p>
            ) : (
              <>
                <p className="text-lg font-bold">
                  Finding authors: {progress.done} of {progress.total}
                </p>
                <p className="max-w-md text-base text-gray-700">
                  Amazon’s Kindle list has titles but no authors, so we look each one up. A long list can take a minute or two.
                </p>
              </>
            )}
          </div>
        )}

        {step === "review" && (
          <>
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
              <p className="text-lg">
                <strong>{found.length}</strong> books found in your {SOURCE_LABEL[source]} file.
                {found.length > 20 && " Narrow the list, then set all the books shown at once."}
              </p>

              <div className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="flex flex-col gap-1 text-sm font-bold text-gray-800">
                    Title or author
                    <input
                      type="search"
                      value={filterText}
                      onChange={(e) => {
                        setFilterText(e.target.value)
                        setShowCount(PAGE)
                      }}
                      placeholder="Search"
                      className="min-h-[3rem] rounded-lg border-2 border-gray-300 bg-white px-3 text-base font-normal"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-sm font-bold text-gray-800">
                    Author
                    <select
                      value={filterAuthor}
                      onChange={(e) => {
                        setFilterAuthor(e.target.value)
                        setShowCount(PAGE)
                      }}
                      className="min-h-[3rem] rounded-lg border-2 border-gray-300 bg-white px-3 text-base font-normal"
                    >
                      <option value="">All authors ({allAuthors.length})</option>
                      {allAuthors.map((a) => (
                        <option key={a.author} value={authorKey(a.author)}>
                          {a.author} ({a.count})
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="flex flex-col gap-1 text-sm font-bold text-gray-800">
                    <span id="bought-between">Bought between</span>
                    <div className="flex items-center gap-2" role="group" aria-labelledby="bought-between">
                      <select
                        aria-label="From year"
                        value={fromYear}
                        onChange={(e) => {
                          setFromYear(e.target.value)
                          setShowCount(PAGE)
                        }}
                        className="min-h-[3rem] min-w-0 flex-1 rounded-lg border-2 border-gray-300 bg-white px-2 text-base font-normal"
                      >
                        <option value="">Any</option>
                        {years.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                      <span className="font-normal">and</span>
                      <select
                        aria-label="To year"
                        value={toYear}
                        onChange={(e) => {
                          setToYear(e.target.value)
                          setShowCount(PAGE)
                        }}
                        className="min-h-[3rem] min-w-0 flex-1 rounded-lg border-2 border-gray-300 bg-white px-2 text-base font-normal"
                      >
                        <option value="">Any</option>
                        {years.map((y) => (
                          <option key={y} value={y}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <label className="flex flex-col gap-1 text-sm font-bold text-gray-800">
                    Showing
                    <select
                      value={filterChoice}
                      onChange={(e) => {
                        setFilterChoice(e.target.value as "" | ReviewChoice)
                        setShowCount(PAGE)
                      }}
                      className="min-h-[3rem] rounded-lg border-2 border-gray-300 bg-white px-3 text-base font-normal"
                    >
                      <option value="">Every choice</option>
                      <option value="read">Only Read</option>
                      <option value="owned">Only Owned</option>
                      <option value="skip">Only Skip</option>
                    </select>
                  </label>
                </div>
                {(fromYear || toYear) && undated > 0 && (
                  <p className="text-sm text-gray-700">{undated} books have no purchase date in the file, so they are left out of this list.</p>
                )}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-base">
                    {filtering ? (
                      <>
                        <strong>{visible.length}</strong> of {found.length} shown. Set these {visible.length} to:
                      </>
                    ) : (
                      <>Set all {found.length} to:</>
                    )}
                  </span>
                  {(
                    [
                      ["read", "Read"],
                      ["owned", "Owned"],
                      ["skip", "Skip"],
                    ] as const
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      disabled={visible.length === 0}
                      onClick={() => setShown(value)}
                      className="min-h-[2.75rem] rounded-lg border-2 border-gray-300 bg-white px-4 text-base font-bold disabled:opacity-50"
                    >
                      {label}
                    </button>
                  ))}
                  {filtering && (
                    <button type="button" onClick={clearFilters} className="ml-auto min-h-[2.75rem] px-2 text-base font-bold underline">
                      Clear filters
                    </button>
                  )}
                </div>
              </div>

              {visible.length === 0 && <p className="text-base text-gray-700">No books match these filters.</p>}

              <ul className="divide-y divide-gray-200 rounded-xl border border-gray-200 bg-white">
                {visible.slice(0, showCount).map((b) => {
                  const choice = choices.get(b.key) || "skip"
                  const onShelf = !!b.author && shelfIndex.has(shelfKey(b))
                  return (
                    <li key={b.key} className="flex flex-col gap-3 px-4 py-3 md:flex-row md:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="text-base font-bold leading-snug text-gray-900">{b.title}</p>
                        <p className="text-sm text-gray-700">
                          {b.author || "Author not found"}
                          {b.finished && " · Finished on Audible"}
                          {onShelf && " · Already on your shelf"}
                        </p>
                      </div>
                      <div className="flex w-full gap-2 md:w-auto md:min-w-[19rem]" role="radiogroup" aria-label={`${b.title}`}>
                        {(
                          [
                            ["read", "Read", BookCheck],
                            ["owned", "Owned", BookOpen],
                            ["skip", "Skip", X],
                          ] as const
                        ).map(([value, label, Icon]) => (
                          <button
                            key={value}
                            type="button"
                            role="radio"
                            aria-checked={choice === value}
                            aria-pressed={choice === value}
                            onClick={() => setChoices((prev) => new Map(prev).set(b.key, value))}
                            className="nl-choice text-sm font-bold"
                            style={
                              choice === value
                                ? { borderColor: "var(--nl-accent, #C4541A)", background: "var(--nl-accent, #C4541A)", color: "var(--nl-on-accent, #fff)" }
                                : undefined
                            }
                          >
                            <Icon className="h-4 w-4" aria-hidden="true" />
                            {label}
                          </button>
                        ))}
                      </div>
                    </li>
                  )
                })}
              </ul>
              {visible.length > showCount && (
                <button
                  type="button"
                  onClick={() => setShowCount((n) => n + PAGE)}
                  className="min-h-[3.25rem] w-full rounded-xl border-2 border-gray-300 bg-white text-base font-bold"
                >
                  Show {Math.min(PAGE, visible.length - showCount)} more ({visible.length - showCount} not shown yet)
                </button>
              )}

              {authorsToSuggest.length > 0 && (
                <fieldset className="space-y-3">
                  <legend className="text-lg font-bold text-gray-900">Follow these authors?</legend>
                  <p className="text-base text-gray-700">Following an author shows all their books on your shelf, including new ones.</p>
                  <div className="flex flex-wrap gap-2">
                    {authorsToSuggest.map(({ author, count }) => {
                      const on = follow.has(author)
                      return (
                        <button
                          key={author}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setFollow((prev) => {
                              const next = new Set(prev)
                              if (next.has(author)) next.delete(author)
                              else next.add(author)
                              return next
                            })
                          }
                          className="min-h-[2.75rem] rounded-full border-2 px-4 text-base font-bold"
                          style={
                            on
                              ? { borderColor: "var(--nl-accent, #C4541A)", background: "var(--nl-accent-soft, #FBEDE4)", color: "var(--nl-accent, #8A3410)" }
                              : { borderColor: "#DAD6D0", background: "#fff" }
                          }
                        >
                          {on ? "✓ " : ""}
                          {author} · {count}
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-gray-200 bg-white px-6 py-4">
              <p className="mr-auto text-base text-gray-700">
                {keptCount} to add ({readCount} read){follow.size > 0 ? ` · ${follow.size} ${follow.size === 1 ? "author" : "authors"} to follow` : ""}
              </p>
              <button type="button" className="min-h-[3.25rem] px-4 text-base font-bold underline" onClick={reset}>
                Start again
              </button>
              <button
                type="button"
                disabled={keptCount === 0 && follow.size === 0}
                onClick={finish}
                className="min-h-[3.25rem] rounded-xl px-6 text-base font-bold disabled:opacity-50"
                style={{ background: "var(--nl-accent, #C4541A)", color: "var(--nl-on-accent, #fff)" }}
              >
                Add {keptCount} {keptCount === 1 ? "book" : "books"}
              </button>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
