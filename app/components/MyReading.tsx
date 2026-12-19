"use client"

import { useEffect, useMemo, useState } from "react"
import { BookOpen, ChevronRight } from "lucide-react"
import { formatReadDate } from "@/lib/readDates"
import {
  computeStats,
  goalPace,
  goalsKey,
  normalizeGoals,
  type Goals,
  type Period,
  type ReadItem,
  type StatsInput,
} from "@/lib/readingStats"

// Fixed colours so this page looks the same whichever look or theme is chosen
const ORANGE = "#F26A21"
const ORANGE_DARK = "#C2410C"
const ORANGE_SOFT = "#F6A570"
const INK = "#1C1A17"
const SOFT = "#5E5A54"
const LINE = "#E2DFD8"

const card = "rounded-[18px] border border-[#E2DFD8] bg-[#FFFFFF] p-5 md:p-6"
const h2 = "m-0 text-[24px] md:text-[26px] font-bold leading-tight text-[#1C1A17]"
const muted = "text-[17px] text-[#5E5A54]"

const COVER_COLOURS = ["#9C2F2F", "#D9A53C", "#2B7A78", "#3E6B48", "#2F4E7A", "#5B4A7A", "#B5562B", "#4A5560"]

function coverColour(id: string): string {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0
  return COVER_COLOURS[h % COVER_COLOURS.length]
}

function Cover({ item }: { item: ReadItem }) {
  if (item.thumbnail) {
    return (
      <img
        src={item.thumbnail.replace(/^http:/, "https:")}
        alt=""
        className="aspect-[2/3] w-full rounded-md object-cover shadow-[0_2px_6px_rgba(0,0,0,0.12)]"
      />
    )
  }
  return (
    <div
      aria-hidden="true"
      className="flex aspect-[2/3] w-full items-center justify-center rounded-md shadow-[0_2px_6px_rgba(0,0,0,0.12)]"
      style={{ background: coverColour(item.id) }}
    >
      <BookOpen className="h-10 w-10 text-[#FFFFFF] opacity-70" />
    </div>
  )
}

function GoalEditor({
  thisYear,
  goals,
  onSave,
  onCancel,
}: {
  thisYear: number
  goals: Goals
  onSave: (g: Goals) => void
  onCancel: () => void
}) {
  const [now, setNow] = useState(goals[thisYear] ? String(goals[thisYear]) : "")
  const [next, setNext] = useState(goals[thisYear + 1] ? String(goals[thisYear + 1]) : "")
  const field = "mt-1 h-[54px] w-full rounded-[14px] border-2 border-[#D6D2CA] bg-[#FFFFFF] px-4 text-[20px] text-[#1C1A17]"
  const save = () => {
    const out: Goals = { ...goals }
    for (const [year, value] of [[thisYear, now], [thisYear + 1, next]] as const) {
      const n = parseInt(value, 10)
      if (n > 0 && n <= 1000) out[year] = n
      else delete out[year]
    }
    onSave(out)
  }
  return (
    <div className="flex flex-col gap-4">
      <label className="text-[18px] font-semibold text-[#1C1A17]">
        Books to read in {thisYear}
        <input type="number" inputMode="numeric" min={1} max={1000} value={now} onChange={(e) => setNow(e.target.value)} className={field} />
      </label>
      <label className="text-[18px] font-semibold text-[#1C1A17]">
        Books to read in {thisYear + 1}
        <input type="number" inputMode="numeric" min={1} max={1000} value={next} onChange={(e) => setNext(e.target.value)} className={field} />
      </label>
      <p className={muted}>Leave a box empty for no goal.</p>
      <div className="flex gap-3">
        <button type="button" onClick={save} className="min-h-[54px] flex-1 rounded-[14px] bg-[#C2410C] px-4 text-[19px] font-semibold text-[#FFFFFF]">
          Save
        </button>
        <button type="button" onClick={onCancel} className="min-h-[54px] flex-1 rounded-[14px] border-2 border-[#D6D2CA] bg-[#FFFFFF] px-4 text-[19px] font-semibold text-[#1C1A17]">
          Cancel
        </button>
      </div>
    </div>
  )
}

/** The "My reading" view, shown inside the main page with the shelf's data. */
export default function MyReading({
  input,
  user,
  onShowAuthor,
}: {
  input: StatsInput
  user: string
  /** Tap a book or author to see all of that author's books on the shelf */
  onShowAuthor?: (author: string) => void
}) {
  const [goals, setGoals] = useState<Goals>({})
  const [period, setPeriod] = useState<Period>("year")
  const [editingGoal, setEditingGoal] = useState(false)
  const [today] = useState(() => new Date())
  const thisYear = today.getFullYear()

  useEffect(() => {
    try {
      setGoals(normalizeGoals(JSON.parse(localStorage.getItem(goalsKey(user)) || "{}")))
    } catch {
      setGoals({})
    }
  }, [user])

  const saveGoals = (g: Goals) => {
    setGoals(g)
    if (user) localStorage.setItem(goalsKey(user), JSON.stringify(g))
    setEditingGoal(false)
  }

  const stats = useMemo(() => computeStats(input, period, today), [input, period, today])
  const yearStats = useMemo(() => computeStats(input, "year", today), [input, today])
  const isYear = period === "year"
  const maxBar = Math.max(1, ...stats.bars.map((b) => b.count))
  const busiestMonths = stats.busiest ? stats.bars.filter((b) => b.count === stats.busiest!.count).map((b) => b.fullLabel) : []
  const ratingTotal = stats.ratings.loved + stats.ratings.liked + stats.ratings.notForMe
  const goalNow = goals[thisYear]
  const goalNext = goals[thisYear + 1]
  const monthName = today.toLocaleString("en-GB", { month: "long" })

  const totals = [
    {
      label: "Books read",
      value: stats.booksRead.toLocaleString(),
      note: isYear
        ? stats.previousYearRead === 0
          ? `in ${thisYear}`
          : stats.booksRead >= stats.previousYearRead
            ? `${stats.booksRead - stats.previousYearRead} more than ${thisYear - 1}`
            : `${stats.previousYearRead} in ${thisYear - 1}`
        : "since you started",
    },
    {
      label: "Loved",
      value: stats.loved.toLocaleString(),
      note: stats.booksRead > 0 && stats.loved > 0 ? `about 1 in ${Math.max(1, Math.round(stats.booksRead / stats.loved))} books` : "books marked Loved it",
    },
    {
      label: "Pages read",
      value: stats.pages.toLocaleString(),
      note: stats.booksWithPages > 0 ? `about ${Math.round(stats.pages / stats.booksWithPages)} a book` : "no page counts yet",
    },
    {
      label: "Authors",
      value: stats.authors.toLocaleString(),
      note: isYear ? (stats.newAuthors.length > 0 ? `${stats.newAuthors.length} new to you` : "none new this year") : "you have read",
    },
  ]

  return (
    <div className="mx-auto max-w-[1180px] text-[18px] leading-[1.45] text-[#1C1A17]">
      <div className="flex flex-col gap-5 pb-10 md:gap-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="m-0 text-[34px] font-extrabold tracking-tight md:text-[40px]">My reading</h1>
            <p className="m-0 mt-1 text-[19px] text-[#5E5A54] md:text-[20px]">
              {isYear ? `1 January to ${today.getDate()} ${monthName} ${thisYear}` : "Everything you have marked as read"}
            </p>
          </div>
          <div role="group" aria-label="Time period" className="flex rounded-[30px] bg-[#E8E5DE] p-1">
            {([
              ["year", "This year"],
              ["all", "All years"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => setPeriod(value)}
                className={`min-h-[52px] rounded-[26px] px-6 text-[19px] font-bold ${
                  period === value ? "bg-[#FFFFFF] text-[#1C1A17] shadow-[0_1px_3px_rgba(0,0,0,0.12)]" : "bg-transparent text-[#5E5A54]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <section aria-label="Totals" className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {totals.map((t) => (
            <div key={t.label} className={`${card} flex flex-col gap-0.5`}>
              <div className="text-[18px] font-semibold text-[#5E5A54]">{t.label}</div>
              <div className="text-[40px] font-extrabold leading-[1.1] md:text-[52px]">{t.value}</div>
              <div className={muted}>{t.note}</div>
            </div>
          ))}
        </section>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <section className={`${card} lg:col-span-2`}>
            <h2 className={h2}>{isYear ? "Books finished each month" : "Books finished each year"}</h2>
            <p className={`${muted} m-0 mb-4 mt-1`}>
              {stats.busiest
                ? isYear
                  ? busiestMonths.length > 1
                    ? `Your busiest months: ${busiestMonths.join(", ")}`
                    : `${stats.busiest.fullLabel} was your busiest month`
                  : stats.busiest.label === "Earlier"
                    ? "Most of your reading has no finished date"
                    : `${stats.busiest.label} is your biggest year so far`
                : "Mark a book as read with a finished date to fill this in"}
            </p>
            <div
              role="img"
              aria-label={stats.bars.map((b) => `${b.fullLabel}: ${b.count}`).join(", ")}
              className="flex h-[230px] items-end gap-1.5 border-b-2 border-[#D6D2CA] md:gap-2.5"
            >
              {stats.bars.map((b) => (
                <div key={b.label} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                  <div className="text-[17px] font-bold">{b.count > 0 ? b.count : ""}</div>
                  <div
                    className="w-full max-w-[64px] rounded-t-[8px]"
                    style={{
                      height: `${Math.round((b.count / maxBar) * 170)}px`,
                      background: stats.busiest && b.count === stats.busiest.count ? ORANGE_DARK : ORANGE_SOFT,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="flex gap-1.5 pt-2 md:gap-2.5" aria-hidden="true">
              {stats.bars.map((b) => (
                <div key={b.label} className="flex-1 text-center text-[16px] text-[#5E5A54]">
                  {isYear ? b.label.charAt(0) : b.label === "Earlier" ? "Earlier" : `’${b.label.slice(2)}`}
                </div>
              ))}
            </div>
          </section>

          <section className={`${card} flex flex-col gap-4`}>
            <h2 className={h2}>Reading goal</h2>
            {editingGoal ? (
              <GoalEditor thisYear={thisYear} goals={goals} onSave={saveGoals} onCancel={() => setEditingGoal(false)} />
            ) : (
              <>
                <div>
                  {goalNow ? (
                    <>
                      <div className="text-[18px] text-[#5E5A54]">{thisYear} goal: {goalNow} books</div>
                      <div
                        className="mt-2 h-[14px] overflow-hidden rounded-[7px] bg-[#EFEBE4]"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={goalNow}
                        aria-valuenow={Math.min(yearStats.booksRead, goalNow)}
                        aria-label={`${thisYear} reading goal`}
                      >
                        <div className="h-full rounded-[7px]" style={{ width: `${Math.min(100, (yearStats.booksRead / goalNow) * 100)}%`, background: ORANGE }} />
                      </div>
                      <div className="mt-2 text-[18px] font-semibold">
                        {yearStats.booksRead >= goalNow
                          ? `${yearStats.booksRead} read, goal reached`
                          : `${yearStats.booksRead} read, ${goalNow - yearStats.booksRead} to go`}
                      </div>
                    </>
                  ) : (
                    <div className="text-[18px] text-[#5E5A54]">No goal set for {thisYear}</div>
                  )}
                </div>
                <div className="border-t border-[#E2DFD8] pt-4">
                  <div className="text-[18px] text-[#5E5A54]">Goal for {thisYear + 1}</div>
                  {goalNext ? (
                    <>
                      <div className="text-[40px] font-extrabold leading-[1.1] md:text-[44px]">{goalNext} books</div>
                      <div className={muted}>{goalPace(goalNext)}</div>
                    </>
                  ) : (
                    <div className="text-[22px] font-bold">Not set yet</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingGoal(true)}
                  className="mt-auto min-h-[54px] rounded-[14px] border-2 border-[#D6D2CA] bg-[#FFFFFF] text-[19px] font-semibold text-[#1C1A17]"
                >
                  {goalNow || goalNext ? "Change goal" : "Set a goal"}
                </button>
              </>
            )}
          </section>
        </div>

        <section className={card}>
          <h2 className={`${h2} mb-4`}>{isYear ? "Books you loved this year" : "Books you loved"}</h2>
          {stats.lovedBooks.length === 0 ? (
            <p className={`${muted} m-0`}>Books you mark "Loved it" will show here.</p>
          ) : (
            <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-3 md:grid-cols-5 md:gap-[18px]">
              {stats.lovedBooks.slice(0, 10).map((b) => (
                <li key={b.id}>
                  <button
                    type="button"
                    disabled={!onShowAuthor}
                    onClick={() => onShowAuthor?.(b.author)}
                    aria-label={`${b.title} by ${b.author}. Show all books by ${b.author}`}
                    className="flex w-full flex-col gap-2.5 rounded-[10px] bg-transparent p-0 text-left text-[#1C1A17] enabled:hover:opacity-85 focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-4 focus-visible:outline-[#C2410C]"
                  >
                    <Cover item={b} />
                    <div>
                      <div className="text-[18px] font-bold leading-tight">{b.title}</div>
                      <div className="text-[17px] underline decoration-[#F6A570] underline-offset-4" style={{ color: "#B53A0C" }}>{b.author}</div>
                      {b.date && <div className="text-[16px] text-[#5E5A54]">Finished {formatReadDate(b.date)}</div>}
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {stats.lovedBooks.length > 10 && (
            <p className={`${muted} m-0 mt-4`}>and {stats.lovedBooks.length - 10} more. See them all under Loved on the main page.</p>
          )}
        </section>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className={card}>
            <h2 className={`${h2} mb-3`}>Authors you read most</h2>
            {stats.topAuthors.length === 0 ? (
              <p className={`${muted} m-0`}>Nothing read {isYear ? "this year" : ""} yet.</p>
            ) : (
              <ol className="m-0 flex list-none flex-col p-0">
                {stats.topAuthors.map((a, i) => (
                  <li key={a.name} className="border-b border-[#EFEBE4]">
                    <button
                      type="button"
                      disabled={!onShowAuthor}
                      onClick={() => onShowAuthor?.(a.name)}
                      aria-label={`${a.name}, ${a.count} ${a.count === 1 ? "book" : "books"} read. Show all books by ${a.name}`}
                      className="flex min-h-[56px] w-full items-center gap-3.5 bg-transparent py-2 text-left text-[#1C1A17] enabled:hover:bg-[#FAF8F4]"
                    >
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#FDE7D9] text-[18px] font-extrabold text-[#8A2C08]">
                        {i + 1}
                      </span>
                      <span className="flex-1 text-[20px] font-semibold">{a.name}</span>
                      <span className="text-[18px] text-[#5E5A54]">{a.count} {a.count === 1 ? "book" : "books"}</span>
                      {onShowAuthor && <ChevronRight className="h-6 w-6 shrink-0 text-[#9A948A]" aria-hidden="true" />}
                    </button>
                  </li>
                ))}
              </ol>
            )}
            {isYear && stats.newAuthors.length > 0 && (
              <p className={`${muted} m-0 mt-3`}>New to you this year: {stats.newAuthors.join(", ")}</p>
            )}
          </section>

          <section className={`${card} flex flex-col gap-4`}>
            <h2 className={h2}>How you rated them</h2>
            {ratingTotal === 0 ? (
              <p className={`${muted} m-0`}>No ratings yet.</p>
            ) : (
              <>
                <div
                  role="img"
                  aria-label={`Loved ${stats.ratings.loved}, liked ${stats.ratings.liked}, not for me ${stats.ratings.notForMe}`}
                  className="flex h-[22px] gap-[3px] overflow-hidden rounded-[11px]"
                >
                  {stats.ratings.loved > 0 && <div style={{ flex: stats.ratings.loved, background: ORANGE_DARK }} />}
                  {stats.ratings.liked > 0 && <div style={{ flex: stats.ratings.liked, background: ORANGE_SOFT }} />}
                  {stats.ratings.notForMe > 0 && <div style={{ flex: stats.ratings.notForMe, background: "#CFCAC1" }} />}
                </div>
                <div className="flex flex-col gap-2.5 text-[19px]">
                  {([
                    ["Loved it", stats.ratings.loved, ORANGE_DARK],
                    ["Liked it", stats.ratings.liked, ORANGE_SOFT],
                    ["Not for me", stats.ratings.notForMe, "#CFCAC1"],
                  ] as const).map(([label, n, colour]) => (
                    <div key={label} className="flex items-center gap-3">
                      <span className="h-[18px] w-[18px] rounded-[5px]" style={{ background: colour }} aria-hidden="true" />
                      <span className="flex-1">{label}</span>
                      <strong>{n}</strong>
                    </div>
                  ))}
                </div>
              </>
            )}
            {stats.longest && (
              <div className="grid grid-cols-2 gap-3.5 border-t border-[#E2DFD8] pt-4">
                <div>
                  <div className={muted}>Longest book</div>
                  <div className="text-[19px] font-bold">{stats.longest.title}, {stats.longest.pageCount} pages</div>
                </div>
                {stats.shortest && (
                  <div>
                    <div className={muted}>Shortest book</div>
                    <div className="text-[19px] font-bold">{stats.shortest.title}, {stats.shortest.pageCount} pages</div>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <section className={card}>
            <h2 className={h2}>Coming up from your authors</h2>
            <p className={`${muted} m-0 mb-3.5 mt-1`}>New books you might want next</p>
            <div className="flex flex-col gap-3">
              {stats.comingUp.map((b) => (
                <button
                  type="button"
                  disabled={!onShowAuthor}
                  onClick={() => onShowAuthor?.(b.author)}
                  key={`${b.title}-${b.author}`}
                  className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[14px] border-2 border-[#F2C94C] bg-transparent px-3.5 py-3 text-left text-[#1C1A17] enabled:hover:bg-[#FFFBEA]"
                >
                  <span className="rounded-[10px] bg-[#FCE38A] px-2.5 py-1 text-[16px] font-bold">
                    {b.date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                  </span>
                  <span className="text-[19px]">
                    <strong>{b.title}</strong> · {b.author}
                  </span>
                </button>
              ))}
              {stats.comingUp.length === 0 && <p className={`${muted} m-0`}>No new books announced yet.</p>}
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[14px] border-2 border-[#E2DFD8] px-3.5 py-3">
                <span className="rounded-[10px] bg-[#EFEBE4] px-2.5 py-1 text-[16px] font-bold">{stats.wantToRead} on your list</span>
                <span className="text-[19px]">Want to read</span>
              </div>
            </div>
          </section>

          <section aria-describedby="friends-soon" className="rounded-[18px] border-2 border-dashed border-[#D6D2CA] bg-[#FAF8F4] p-5 md:p-6">
            <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
              <h2 className={`${h2} !text-[#5E5A54]`}>Friends</h2>
              <span id="friends-soon" className="rounded-[12px] bg-[#EFEBE4] px-3 py-1 text-[16px] font-bold text-[#5E5A54]">
                Coming with recommendations
              </span>
            </div>
            <div className="grid grid-cols-2 gap-3.5 text-[#5E5A54]">
              <div>
                <div className="text-[17px]">You recommended most to</div>
                <div className="text-[20px] font-bold text-[#6F6A62]">A friend</div>
              </div>
              <div>
                <div className="text-[17px]">Recommended most to you by</div>
                <div className="text-[20px] font-bold text-[#6F6A62]">A friend</div>
              </div>
              <div>
                <div className="text-[17px]">Friends' picks you read</div>
                <div className="text-[20px] font-bold text-[#6F6A62]">How many</div>
              </div>
              <div>
                <div className="text-[17px]">Best friend pick</div>
                <div className="text-[20px] font-bold text-[#6F6A62]">A Loved book a friend suggested</div>
              </div>
            </div>
          </section>
        </div>

        <p className={`${muted} m-0 mt-2 text-center`}>
          Only books with a finished date count towards a year. Books marked "A while ago" show under All years.
        </p>
      </div>
    </div>
  )
}
