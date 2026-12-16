/**
 * Welcome book: the page-turning guide new users see first.
 *
 * This file holds the parts that are plain logic (no React), so they can be
 * tested on their own: whether someone has seen the guide, and where to put
 * the book on screen so it does not cover the button a page is pointing at.
 */

export interface Box {
  left: number
  top: number
  width: number
  height: number
}

export interface Size {
  width: number
  height: number
}

/** Storage key that remembers a person has seen (or skipped) the guide. */
export function welcomeSeenKey(user: string): string {
  return `bookshelf_welcome_seen_${user}`
}

/** Book pages: two side by side on wide screens, one at a time on phones. */
export function bookLayout(viewport: Size): { twoPages: boolean; pageWidth: number; pageHeight: number } {
  const twoPages = viewport.width >= 720 && viewport.height >= 520
  const navRoom = 96 // Back / Next row under the book, plus the penguin above it
  const pageWidth = twoPages
    ? Math.min(310, Math.floor((viewport.width - 48) / 2))
    : Math.min(360, viewport.width - 32)
  // A single page stays shorter so it fits under a highlighted button on a phone
  const pageHeight = Math.max(320, Math.min(Math.round(pageWidth * 1.38), viewport.height - navRoom - 40, twoPages ? 460 : 400))
  return { twoPages, pageWidth, pageHeight }
}

function overlaps(a: Box, b: Box, margin = 12): boolean {
  return !(
    a.left + a.width + margin <= b.left ||
    b.left + b.width + margin <= a.left ||
    a.top + a.height + margin <= b.top ||
    b.top + b.height + margin <= a.top
  )
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left)
  const h = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top)
  return w > 0 && h > 0 ? w * h : 0
}

/**
 * Where to put the book (its top-left corner) so it stays clear of the
 * highlighted target. Tries the middle first, then the sides, then just below
 * or above the target. If nothing is fully clear (small phone, big target), it
 * goes where it covers the least of the target.
 */
export function placeBook(viewport: Size, book: Size, target: Box | null): { left: number; top: number } {
  const edge = 16
  const centerLeft = Math.round((viewport.width - book.width) / 2)
  const centerTop = Math.round((viewport.height - book.height) / 2)
  if (!target) return { left: centerLeft, top: centerTop }

  const xs = [centerLeft, viewport.width - book.width - edge * 2, edge * 2]
  const ys = [
    centerTop,
    Math.round(target.top + target.height + edge),
    Math.round(target.top - book.height - edge),
    edge + 40,
    viewport.height - book.height - edge,
  ]
  let best = { left: centerLeft, top: centerTop }
  let bestCover = Infinity
  for (const top of ys) {
    for (const left of xs) {
      const candidate = { left, top, width: book.width, height: book.height }
      const fits =
        left >= 0 && top >= 0 && left + book.width <= viewport.width && top + book.height <= viewport.height
      if (!fits) continue
      if (!overlaps(candidate, target)) return { left, top }
      const cover = overlapArea(candidate, target)
      if (cover < bestCover) {
        bestCover = cover
        best = { left, top }
      }
    }
  }
  return best
}
