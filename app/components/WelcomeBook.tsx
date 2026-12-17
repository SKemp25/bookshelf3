"use client"

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, BookCheck, BookmarkPlus, BookX, ChevronLeft, ChevronRight, Share, Users } from "lucide-react"
import PenguinMark from "./PenguinMark"
import { bookLayout, placeBook, type Box, type Size } from "@/lib/welcomeBook"

/**
 * The welcome guide: a small book that opens over the app. Each page turn
 * points at one part of the app and lights it up. Shown once after a person
 * first logs in, and again from Settings > Show me around.
 */

export type WelcomeBookClose = "skip" | "done" | "add-author"

const ACCENT = "var(--nl-band, #E2681F)"
const KICKER = "#B4500F"
const INK = "#1C1C1C"
const SOFT = "#4A4A4A"

interface Step {
  target: string
  /** Target scrolls with the page (a book card), so bring it near the top */
  inPage?: boolean
  title: string
  body: string
  missing: string
}

const STEPS: Step[] = [
  {
    target: "[data-onboarding='authors']",
    title: "Add your authors",
    body: "Tap Authors and type a name. MyBookshelf finds their books for you: one card per book, original editions only.",
    missing: "The Authors button is at the top of the screen. On a phone it is in the menu at the top right.",
  },
  {
    target: "[data-guide='choices']",
    inPage: true,
    title: "Mark what you have read",
    body: "Every book has three choices: Read, Want and Pass. When you mark one Read, you can add roughly when you finished it and how much you liked it.",
    missing: "You will find these on every book card once you have added an author.",
  },
  {
    target: "[data-guide='about']",
    inPage: true,
    title: "Read about a book",
    body: "Each card has a description of the book. Tap Read more to see all of it.",
    missing: "You will find the description on every book card once you have added an author.",
  },
  {
    target: "[data-onboarding='settings']",
    title: "Make it yours",
    body: "Settings has text size, the look of the app, and how much help you would like. This guide is there too, under Show me around.",
    missing: "Settings is in the bar at the bottom of the screen.",
  },
]

const CSS = `
.wb-leaf{position:absolute;top:0;transform-origin:left center;transform-style:preserve-3d;transition:transform .9s cubic-bezier(.45,.05,.25,1),opacity .9s}
.wb-face{position:absolute;inset:0;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-sizing:border-box;background:#fff;padding:30px 26px;display:flex;flex-direction:column;gap:12px;overflow-y:auto;color:${INK}}
.wb-right{border-radius:0 6px 6px 0;box-shadow:inset 14px 0 18px -14px rgba(0,0,0,.22)}
.wb-single{border-radius:8px}
.wb-left{transform:rotateY(180deg);border-radius:6px 0 0 6px;box-shadow:inset -14px 0 18px -14px rgba(0,0,0,.22)}
.wb-kicker{margin:0;font-size:.8rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:${KICKER}}
.wb-title{margin:0;font-size:1.55rem;line-height:1.15;font-weight:800}
.wb-body{margin:0;font-size:1.05rem;line-height:1.45;color:#3A3A3A}
.wb-where{margin-top:auto;align-self:flex-start;display:flex;align-items:center;gap:8px;font-size:.9rem;font-weight:600;background:#FDEEE4;border-radius:999px;padding:8px 14px}
.wb-panel{flex:1;background:#F5F5F4;border-radius:12px;display:flex;flex-direction:column;justify-content:center;gap:12px;padding:20px}
.wb-cap{margin:0;font-size:.9rem;color:#5A5A5A;text-align:center}
.wb-btn{min-height:52px;border-radius:12px;font:inherit;font-size:1.05rem;font-weight:700;padding:0 20px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px;border:none}
.wb-steps{margin:0;padding:0 0 0 1.3em;list-style:decimal;display:flex;flex-direction:column;gap:6px;font-size:1rem;line-height:1.35;color:#3A3A3A}
.wb-steps b{color:${INK}}
.wb-steps li::marker{font-weight:700;color:${KICKER}}
.wb-mock{min-height:48px;border-radius:10px;display:flex;align-items:center;justify-content:center;gap:8px;font-weight:700;background:#fff;border:2px solid #D6D6D6}
@media (prefers-reduced-motion: reduce){.wb-leaf,.wb-move{transition:none!important}}
`

function measure(selector: string): Box | null {
  const el = Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => e.getClientRects().length > 0)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 || r.height === 0) return null
  return { left: r.left, top: r.top, width: r.width, height: r.height }
}

function findElement(selector: string): HTMLElement | null {
  return Array.from(document.querySelectorAll<HTMLElement>(selector)).find((e) => e.getClientRects().length > 0) ?? null
}

export default function WelcomeBook({ open, onClose }: { open: boolean; onClose: (how: WelcomeBookClose) => void }) {
  const [pos, setPos] = useState(0)
  const [moving, setMoving] = useState(-1)
  const [viewport, setViewport] = useState<Size>({ width: 1180, height: 820 })
  const [target, setTarget] = useState<Box | null>(null)
  const nextRef = useRef<HTMLButtonElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const { twoPages, pageWidth: pw, pageHeight: ph } = bookLayout(viewport)

  // Which step (0-3) the current page talks about, if any
  const stepIndex = twoPages ? (pos >= 1 && pos <= 4 ? pos - 1 : -1) : pos >= 2 && pos <= 5 ? pos - 2 : -1
  const step = stepIndex >= 0 ? STEPS[stepIndex] : null
  const lastPos = twoPages ? 6 : 7
  const [isAndroid, setIsAndroid] = useState(false)

  // Start at the cover each time the guide opens
  useEffect(() => {
    if (open) {
      setPos(0)
      setMoving(-1)
      setViewport({ width: window.innerWidth, height: window.innerHeight })
      setIsAndroid(/android/i.test(navigator.userAgent))
      requestAnimationFrame(() => nextRef.current?.focus())
    }
  }, [open])

  // Keep the page we are on when switching between one and two pages
  const wasTwoPages = useRef(twoPages)
  useEffect(() => {
    if (wasTwoPages.current === twoPages) return
    wasTwoPages.current = twoPages
    setPos((p) => (twoPages ? (p <= 1 ? 0 : Math.min(6, p - 1)) : p === 0 ? 0 : Math.min(7, p + 1)))
  }, [twoPages])

  // Find and light up the part of the app this page is about
  useEffect(() => {
    if (!open) return
    if (!step) {
      setTarget(null)
      return
    }
    const el = findElement(step.target)
    if (!el) {
      setTarget(null)
      return
    }
    const r = el.getBoundingClientRect()
    const offscreen = step.inPage ? Math.abs(r.top - 120) > 40 : r.top < 0 || r.bottom > window.innerHeight
    if (offscreen) {
      if (step.inPage) {
        // Leave room for the fixed header; works whichever box scrolls
        el.style.scrollMarginTop = "120px"
        el.scrollIntoView({ block: "start", behavior: "smooth" })
      } else el.scrollIntoView({ block: "center", behavior: "smooth" })
    }
    const update = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight })
      setTarget(measure(step.target))
    }
    update()
    const late = setTimeout(update, offscreen ? 600 : 50)
    let frame = 0
    const onChange = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    window.addEventListener("resize", onChange)
    window.addEventListener("scroll", onChange, true)
    return () => {
      clearTimeout(late)
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", onChange)
      window.removeEventListener("scroll", onChange, true)
    }
  }, [open, step])

  useEffect(() => {
    if (!open) return
    const onResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight })
    window.addEventListener("resize", onResize)
    return () => window.removeEventListener("resize", onResize)
  }, [open])

  const turnTo = useCallback((to: number, leaf: number) => {
    if (timer.current) clearTimeout(timer.current)
    setPos(to)
    setMoving(leaf)
    timer.current = setTimeout(() => setMoving(-1), 950)
  }, [])
  const next = useCallback(() => {
    if (pos < lastPos) turnTo(pos + 1, pos)
  }, [pos, lastPos, turnTo])
  const back = useCallback(() => {
    if (pos > 0) turnTo(pos - 1, pos - 1)
  }, [pos, turnTo])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose("skip")
      else if (e.key === "ArrowRight") next()
      else if (e.key === "ArrowLeft") back()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [open, next, back, onClose])

  useEffect(() => () => timer.current && clearTimeout(timer.current), [])

  if (!open) return null

  // Book on screen: pages, plus the Back / Next row under it and the penguin above it
  const penguinRoom = 56
  const navRoom = 70
  const bookWidth = twoPages ? pw * 2 : pw
  const spot = placeBook(viewport, { width: bookWidth, height: ph + navRoom + penguinRoom }, target)
  const closed = twoPages && pos === 0
  const bookLeft = spot.left - (closed ? pw / 2 : 0)
  const bookTop = spot.top + penguinRoom

  // Say where the highlighted part is, from where the book sits
  let where: { text: string; Icon: typeof ArrowUp } | null = null
  if (step && target) {
    const bookRight = bookLeft + bookWidth
    const bookBottom = bookTop + ph
    const cx = target.left + target.width / 2
    const cy = target.top + target.height / 2
    if (target.top + target.height <= bookTop) where = { text: "Highlighted above", Icon: ArrowUp }
    else if (target.top >= bookBottom) where = { text: "Highlighted below", Icon: ArrowDown }
    else if (target.left + target.width <= bookLeft) where = { text: "Highlighted on the left", Icon: ArrowLeft }
    else if (target.left >= bookRight) where = { text: "Highlighted on the right", Icon: ArrowRight }
    else if (cy < bookTop + ph / 2) where = { text: "Highlighted above", Icon: ArrowUp }
    else if (cy > bookBottom - ph / 2 && cx > bookLeft && cx < bookRight) where = { text: "Highlighted below", Icon: ArrowDown }
    else where = { text: cx < bookLeft + bookWidth / 2 ? "Highlighted on the left" : "Highlighted on the right", Icon: cx < bookLeft + bookWidth / 2 ? ArrowLeft : ArrowRight }
  }

  const stepPage = (i: number): ReactNode => {
    const s = STEPS[i]
    const showWhere = i === stepIndex
    return (
      <>
        <p className="wb-kicker">
          {i + 1} of {STEPS.length + 1}
        </p>
        <h2 className="wb-title">{s.title}</h2>
        <p className="wb-body">{s.body}</p>
        {showWhere && where ? (
          <div className="wb-where">
            <where.Icon className="h-4 w-4" style={{ color: KICKER }} aria-hidden="true" />
            {where.text}
          </div>
        ) : (
          <p className="wb-body" style={{ marginTop: "auto", fontSize: ".95rem", color: "#5A5A5A" }}>
            {showWhere ? s.missing : ""}
          </p>
        )}
      </>
    )
  }

  const cover = (hidden: boolean) => (
    <div className="wb-face wb-right" aria-hidden={hidden} style={{ background: ACCENT, padding: 0, gap: 0, borderRadius: twoPages ? undefined : 8 }}>
      <div style={{ height: "28%", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ border: "2px solid #fff", borderRadius: 6, padding: "8px 14px", color: "#fff", fontWeight: 800, fontSize: ".85rem", letterSpacing: ".16em" }}>
          MY BOOKSHELF
        </div>
      </div>
      <div style={{ background: "#fff", padding: "24px 26px", display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 id="welcome-book-title" className="wb-title" style={{ fontSize: "1.8rem", lineHeight: 1.1 }}>
          Welcome to your bookshelf
        </h2>
        <p className="wb-body" style={{ color: SOFT }}>
          A short guide to how it works
        </p>
      </div>
      <div style={{ flex: 1, display: "flex", alignItems: "flex-end", padding: "0 24px 22px", color: "#fff", fontWeight: 700 }}>
        Five pages. Under a minute.
      </div>
    </div>
  )

  const welcome = (
    <>
      <p className="wb-kicker">Welcome</p>
      <h2 className="wb-title">This is your bookshelf.</h2>
      <p className="wb-body">It keeps track of the authors you follow and the books you have read or want to read.</p>
      <p className="wb-body">The next five pages show you how it works.</p>
      <p className="wb-body" style={{ marginTop: "auto", fontSize: ".95rem", color: "#5A5A5A" }}>
        You can open this guide again from Settings.
      </p>
    </>
  )

  const illustrations: ReactNode[] = [
    null,
    <div className="wb-panel" key="i1">
      <div className="wb-mock" style={{ background: ACCENT, color: "#fff", border: "none" }}>
        <BookCheck className="h-5 w-5" aria-hidden="true" />
        Read
      </div>
      <div className="wb-mock">
        <BookmarkPlus className="h-5 w-5" aria-hidden="true" />
        Want
      </div>
      <div className="wb-mock">
        <BookX className="h-5 w-5" aria-hidden="true" />
        Pass
      </div>
      <p className="wb-cap">On every book card</p>
    </div>,
    <div className="wb-panel" key="i2">
      <div style={{ background: "#fff", borderRadius: 10, padding: 16, display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ height: 10, borderRadius: 5, background: "#DDD" }} />
        <div style={{ height: 10, borderRadius: 5, background: "#DDD" }} />
        <div style={{ height: 10, borderRadius: 5, background: "#DDD", width: "70%" }} />
        <div style={{ fontWeight: 700, color: KICKER, textDecoration: "underline" }}>Read more</div>
      </div>
      <p className="wb-cap">The description on each card</p>
    </div>,
    <div className="wb-panel" key="i3" style={{ gap: 10 }}>
      {[
        ["Text size", "Large"],
        ["Look", "Daytime"],
        ["Help", "Your choice"],
      ].map(([a, b]) => (
        <div key={a} style={{ background: "#fff", borderRadius: 10, padding: "12px 14px", display: "flex", justifyContent: "space-between" }}>
          <span>{a}</span>
          <b>{b}</b>
        </div>
      ))}
      <p className="wb-cap">Inside Settings</p>
    </div>,
  ]

  // Fifth page, after the four pointing steps: how to keep MyBookshelf on the Home Screen like an app
  const homeScreen = (
    <>
      <p className="wb-kicker">
        {STEPS.length + 1} of {STEPS.length + 1}
      </p>
      <h2 className="wb-title">Put it on your Home Screen</h2>
      <p className="wb-body" style={{ fontSize: ".98rem" }}>
        While MyBookshelf is in Beta, it is only available online. To add it like an app, follow these instructions:
      </p>
      {isAndroid ? (
        <ol className="wb-steps">
          <li>Open MyBookshelf in <b>Chrome</b>.</li>
          <li>Tap the <b>⋮</b> menu at the top right.</li>
          <li>Tap <b>Add to Home screen</b>, then <b>Add</b>.</li>
        </ol>
      ) : (
        <ol className="wb-steps">
          <li>
            Tap <b>Share</b>{" "}
            <Share className="inline h-5 w-5" style={{ verticalAlign: "-3px", color: INK }} aria-hidden="true" /> (top left).
          </li>
          <li>Tap <b>View More</b>.</li>
          <li>Tap <b>Add to Home Screen</b>.</li>
          <li>Tap <b>Add</b>.</li>
        </ol>
      )}
    </>
  )

  const homeScreenArt = (
    <div className="wb-panel" style={{ alignItems: "center" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <div className="wb-mock" style={{ width: 56, height: 56, minHeight: 56, borderRadius: 14 }}>
          <Share className="h-6 w-6" aria-hidden="true" />
        </div>
        <ArrowRight className="h-5 w-5" style={{ color: "#8A8A8A" }} aria-hidden="true" />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: ACCENT, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 2px 6px rgba(0,0,0,.18)" }}>
            <PenguinMark size={44} />
          </div>
          <span style={{ fontSize: ".8rem", fontWeight: 600 }}>MyBookshelf</span>
        </div>
      </div>
      <p className="wb-cap">Opens like an app, straight from your Home Screen</p>
    </div>
  )

  const endLeft = (
    <div style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16 }}>
      <PenguinMark size={110} />
      <p className="wb-title" style={{ fontSize: "1.4rem", textAlign: "center" }}>
        That is the tour.
      </p>
    </div>
  )

  const endRight = (visible: boolean) => (
    <>
      <p className="wb-kicker">Ready</p>
      <h2 className="wb-title">Start with an author you like.</h2>
      <p className="wb-body">Their books appear on your shelf straight away. Add more whenever you think of them.</p>
      {visible && (
        <div style={{ marginTop: "auto", display: "flex", flexDirection: "column", gap: 10 }}>
          <button type="button" className="wb-btn" style={{ background: ACCENT, color: "#fff" }} onClick={() => onClose("add-author")}>
            <Users className="h-5 w-5" aria-hidden="true" />
            Add my first author
          </button>
          <button type="button" className="wb-btn" style={{ background: "#fff", color: INK, border: "2px solid #D6D6D6" }} onClick={() => onClose("done")}>
            Close the guide
          </button>
        </div>
      )}
    </>
  )

  // Each leaf is one sheet of paper: a front (right-hand page) and, on wide screens, a back (left-hand page)
  const leaves: { front: ReactNode; back?: ReactNode; frontIsCover?: boolean }[] = twoPages
    ? [
        { front: null, back: welcome, frontIsCover: true },
        { front: stepPage(0), back: illustrations[1] },
        { front: stepPage(1), back: illustrations[2] },
        { front: stepPage(2), back: illustrations[3] },
        { front: stepPage(3), back: homeScreenArt },
        { front: homeScreen, back: endLeft },
        { front: endRight(pos === 6), back: <div /> },
      ]
    : [
        { front: null, frontIsCover: true },
        { front: welcome },
        { front: stepPage(0) },
        { front: stepPage(1) },
        { front: stepPage(2) },
        { front: stepPage(3) },
        { front: homeScreen },
        { front: endRight(pos === 7) },
      ]

  const pad = 8
  const spotBox = target
    ? { left: target.left - pad, top: target.top - pad, width: target.width + pad * 2, height: target.height + pad * 2 }
    : { left: viewport.width / 2, top: viewport.height / 2, width: 0, height: 0 }

  const pageLabel = step ? `${step.title}. ${step.body}` : pos === 0 ? "Welcome to your bookshelf" : ""

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="welcome-book-title" style={{ position: "fixed", inset: 0, zIndex: 1000 }}>
      <style>{CSS}</style>
      {/* Dims the app and leaves a window around the part being described */}
      <div
        className="wb-move"
        aria-hidden="true"
        style={{
          position: "fixed",
          ...spotBox,
          borderRadius: 14,
          boxShadow: target ? "0 0 0 4px #fff, 0 0 0 200vmax rgba(18,18,18,.6)" : "0 0 0 200vmax rgba(18,18,18,.6)",
          transition: "all .6s ease",
          pointerEvents: "none",
        }}
      />
      <div aria-live="polite" className="sr-only">
        {pageLabel}
      </div>

      <div
        className="wb-move"
        style={{ position: "fixed", left: bookLeft, top: bookTop, width: bookWidth, height: ph, perspective: 2400, transition: "left .7s ease, top .7s ease", fontFamily: "inherit" }}
      >
        {/* Hard covers peeking out round the pages */}
        {twoPages && (
          <div style={{ position: "absolute", left: -8, top: -8, width: pw + 8, height: ph + 16, background: ACCENT, filter: "brightness(.8)", borderRadius: "10px 0 0 10px", opacity: pos > 0 ? 1 : 0, transition: "opacity .4s" }} />
        )}
        <div style={{ position: "absolute", left: twoPages ? pw : 0, top: -8, width: pw + 8, height: ph + 16, background: ACCENT, filter: "brightness(.8)", borderRadius: twoPages ? "0 10px 10px 0" : 12, marginLeft: twoPages ? 0 : -4 }} />

        {leaves.map((leaf, i) => {
          const flipped = i < pos
          const z = moving === i ? 500 : flipped ? 200 + i : 100 - i
          const frontShown = i === pos
          const backShown = twoPages && i === pos - 1
          return (
            <div
              key={i}
              className="wb-leaf"
              style={{
                left: twoPages ? pw : 0,
                width: pw,
                height: ph,
                zIndex: z,
                transform: `rotateY(${flipped ? -180 : 0}deg)`,
                opacity: !twoPages && flipped ? 0 : 1,
              }}
            >
              {leaf.frontIsCover ? (
                cover(!frontShown)
              ) : (
                <div className={`wb-face ${twoPages ? "wb-right" : "wb-single"}`} aria-hidden={!frontShown}>
                  {leaf.front}
                </div>
              )}
              {leaf.back !== undefined && (
                <div className="wb-face wb-left" aria-hidden={!backShown} style={leaf.back && i === leaves.length - 1 ? { background: ACCENT } : undefined}>
                  {leaf.back}
                </div>
              )}
            </div>
          )
        })}

        {/* Tap a page to turn it */}
        {twoPages && pos > 0 && (
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={back} style={{ position: "absolute", left: 0, top: 0, width: pw, height: ph, background: "transparent", border: "none", cursor: "pointer", zIndex: 700 }} />
        )}
        {pos < lastPos && (
          <button type="button" tabIndex={-1} aria-hidden="true" onClick={next} style={{ position: "absolute", left: twoPages ? pw : 0, top: 0, width: pw, height: ph, background: "transparent", border: "none", cursor: "pointer", zIndex: 700 }} />
        )}

        <PenguinMark size={52} style={{ position: "absolute", right: 18, top: -62, zIndex: 800 }} />

        <div
          style={{
            position: "absolute",
            top: ph + 16,
            left: closed ? pw : 0,
            width: closed ? pw : bookWidth,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8,
            zIndex: 800,
          }}
        >
          {pos > 0 ? (
            <button type="button" className="wb-btn" onClick={back} style={{ background: "#fff", color: INK }}>
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              Back
            </button>
          ) : (
            <span />
          )}
          {pos < lastPos && (
            <button type="button" className="wb-btn" onClick={() => onClose("skip")} style={{ background: "transparent", color: "#fff", textDecoration: "underline", padding: "0 8px" }}>
              {twoPages ? "Skip the guide" : "Skip"}
            </button>
          )}
          {pos < lastPos ? (
            <button ref={nextRef} type="button" className="wb-btn" onClick={next} style={{ background: ACCENT, color: "#fff" }}>
              {pos === 0 ? "Open" : "Next"}
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          ) : (
            <span />
          )}
        </div>
      </div>
    </div>
  )
}
