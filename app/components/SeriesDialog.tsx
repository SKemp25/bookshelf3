"use client"

import { useEffect, useState } from "react"
import { Check } from "lucide-react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { nextInSeries, type BookSeries, type SeriesFix } from "@/lib/series"

export interface SeriesTarget {
  /** The book whose series line was tapped (the one "Fix this series" changes). */
  bookId: string
  title: string
  author: string
  series: BookSeries | null
}

interface SeriesDialogProps {
  target: SeriesTarget | null
  isRead: (bookId: string) => boolean
  isWanted: (bookId: string) => boolean
  onShowBook: (title: string) => void
  /** Saves the reader's fix for this book; null goes back to what the sources say. */
  onFix: (bookId: string, fix: SeriesFix | null) => void
  onClose: () => void
}

function yearLabel(date: string, upcoming: boolean): string {
  const year = (date.match(/^\d{4}/) || [""])[0]
  if (!upcoming) return year
  const d = new Date(date)
  const monthKnown = /^\d{4}-\d{2}/.test(date) && !Number.isNaN(d.getTime())
  return `Coming ${monthKnown ? d.toLocaleDateString("en-US", { month: "short", year: "numeric", timeZone: "UTC" }) : year}`
}

/** The whole series in order, what the reader has read, and what's next. */
export default function SeriesDialog({ target, isRead, isWanted, onShowBook, onFix, onClose }: SeriesDialogProps) {
  const [fixing, setFixing] = useState(false)
  const [name, setName] = useState("")
  const [number, setNumber] = useState("")

  useEffect(() => {
    if (!target) return
    setFixing(!target.series)
    setName(target.series?.name ?? "")
    setNumber(target.series?.position != null ? String(target.series.position) : "")
  }, [target])

  if (!target) return null
  const series = target.series
  const next = series ? nextInSeries(series, isRead) : null
  const readCount = series ? series.entries.filter((e) => e.bookId && isRead(e.bookId)).length : 0

  const save = () => {
    const position = parseFloat(number)
    onFix(target.bookId, { name: name.trim(), position: Number.isFinite(position) && position > 0 ? position : null })
    onClose()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto rounded-3xl p-6 md:p-8">
        {!fixing && series ? (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="!text-2xl font-bold">{series.name}</DialogTitle>
              <DialogDescription className="text-base text-gray-600">
                {target.author} · {series.entries.length} {series.entries.length === 1 ? "book" : "books"}
                {readCount > 0 ? ` · you've read ${readCount}` : ""}
              </DialogDescription>
            </DialogHeader>
            <ol className="mt-1">
              {series.entries.map((entry, i) => {
                const read = entry.bookId ? isRead(entry.bookId) : false
                const wanted = entry.bookId ? isWanted(entry.bookId) : false
                const isNext = next === entry
                const row = (
                  <>
                    <span className="w-8 flex-shrink-0 font-bold text-gray-500">{entry.position ?? "·"}</span>
                    <span className={`min-w-0 flex-1 text-lg ${isNext ? "font-bold" : ""}`}>
                      {entry.title}
                      {entry.date && <span className="ml-2 text-base font-normal text-gray-500">{yearLabel(entry.date, entry.upcoming)}</span>}
                    </span>
                    {read ? (
                      <span className="nl-pill flex-shrink-0" style={{ background: "#E8F3EA", color: "#256B36" }}>
                        <Check className="h-4 w-4" aria-hidden="true" /> Read
                      </span>
                    ) : isNext ? (
                      <span className="nl-pill flex-shrink-0" style={{ background: "var(--nl-accent)", color: "var(--nl-on-accent)" }}>
                        Next for you
                      </span>
                    ) : wanted ? (
                      <span className="nl-pill flex-shrink-0">Want to read</span>
                    ) : null}
                  </>
                )
                return (
                  <li key={`${entry.title}-${i}`} className="border-b" style={{ borderColor: "var(--nl-line-soft, #e5e5e0)" }}>
                    {entry.bookId ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose()
                          onShowBook(entry.title)
                        }}
                        className="flex min-h-[3rem] w-full items-center gap-3 py-1 text-left"
                        aria-label={`${entry.title}. Show it on your shelf.`}
                      >
                        {row}
                      </button>
                    ) : (
                      <div className="flex min-h-[3rem] items-center gap-3 py-1 text-gray-700">{row}</div>
                    )}
                  </li>
                )
              })}
            </ol>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <button type="button" onClick={() => setFixing(true)} className="min-h-[2.75rem] text-base font-bold underline">
                Something wrong? Fix this series
              </button>
              <button type="button" onClick={onClose} className="nl-choice max-w-[9rem]" style={{ background: "var(--nl-accent)", color: "var(--nl-on-accent)", borderColor: "var(--nl-accent)" }}>
                Close
              </button>
            </div>
          </>
        ) : (
          <>
            <DialogHeader className="text-left">
              <DialogTitle className="!text-2xl font-bold">
                Series for <span className="italic">{target.title}</span>
              </DialogTitle>
              <DialogDescription className="text-base text-gray-600">This only changes your shelf.</DialogDescription>
            </DialogHeader>
            <label className="mt-2 block text-base font-bold" htmlFor="series-name">
              Series name
            </label>
            <input
              id="series-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="For example, Three Pines"
              className="nl-search mt-1 w-full px-4"
            />
            <label className="mt-4 block text-base font-bold" htmlFor="series-number">
              Book number
            </label>
            <input
              id="series-number"
              value={number}
              onChange={(e) => setNumber(e.target.value.replace(/[^0-9.]/g, ""))}
              inputMode="decimal"
              placeholder="1"
              className="nl-search mt-1 w-32 px-4"
            />
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={save}
                disabled={!name.trim()}
                className="nl-choice max-w-[9rem]"
                style={{ background: "var(--nl-accent)", color: "var(--nl-on-accent)", borderColor: "var(--nl-accent)" }}
              >
                Save
              </button>
              <button type="button" onClick={() => (series ? setFixing(false) : onClose())} className="min-h-[2.75rem] px-3 text-base font-bold">
                Cancel
              </button>
              {series && (
                <button
                  type="button"
                  onClick={() => {
                    onFix(target.bookId, { none: true })
                    onClose()
                  }}
                  className="ml-auto min-h-[2.75rem] text-base font-bold underline"
                >
                  Not part of a series
                </button>
              )}
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
