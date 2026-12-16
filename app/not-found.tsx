"use client"

import { useRouter } from "next/navigation"
import { ArrowLeft, BookOpen } from "lucide-react"

// Shown for any address that doesn't exist in the app (a 404).
// Big, clear buttons sized for tablets; colours follow the reader's chosen look,
// with plain fallbacks when the new look is switched off.
export default function NotFound() {
  const router = useRouter()

  const goBack = () => {
    // If they arrived here straight from a link or a typed address there is nothing to go back to,
    // so take them to their bookshelf instead of leaving them stuck.
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back()
    } else {
      router.push("/")
    }
  }

  const button =
    "inline-flex items-center justify-center gap-2 min-h-[3.5rem] px-6 rounded-2xl text-lg font-bold transition-colors w-full sm:w-auto"

  return (
    <main className="min-h-screen flex items-center justify-center p-6">
      <div
        className="w-full max-w-lg text-center rounded-3xl p-8 sm:p-10 shadow-lg"
        style={{ background: "var(--nl-card, #ffffff)", color: "var(--nl-ink, #1f2937)" }}
      >
        <BookOpen
          className="mx-auto mb-4 h-14 w-14"
          style={{ color: "var(--nl-accent, #ea580c)" }}
          aria-hidden="true"
        />
        <h1 className="nl-serif text-3xl sm:text-4xl font-semibold mb-3">Oops, this page isn't here</h1>
        <p className="text-lg mb-8" style={{ color: "var(--nl-soft, #4b5563)" }}>
          The link may be old or mistyped. Your books are safe.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={goBack}
            className={button}
            style={{ background: "var(--nl-accent, #ea580c)", color: "var(--nl-on-accent, #ffffff)" }}
          >
            <ArrowLeft className="h-6 w-6" aria-hidden="true" />
            Go back
          </button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className={`${button} border-2`}
            style={{
              borderColor: "var(--nl-line, #d1d5db)",
              background: "var(--nl-card, #ffffff)",
              color: "var(--nl-ink, #1f2937)",
            }}
          >
            My bookshelf
          </button>
        </div>
      </div>
    </main>
  )
}
