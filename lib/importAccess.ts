import { isFeatureOn } from "./features"

/**
 * Who can see "Bring in my books".
 *
 * Two switches, as agreed:
 * 1. The owner's switch. Until accounts are stored online there is no Admin
 *    list of people to switch on, so for now it is either on for everyone
 *    (features.bringInBooks in lib/features.ts) or on for one device through
 *    a private invite link:  https://my-bookshelf-v3.vercel.app/?invite=bring-in-books
 *    (…/?invite=bring-in-books-off takes it away again on that device).
 *    When online accounts arrive, the Admin switch replaces the invite link.
 * 2. The reader's own switch in Settings, saved per reader on this device.
 */
export const INVITE_CODE = "bring-in-books"
const INVITE_KEY = "bookshelf_invite_bring_in_books"
const readerKey = (user: string) => `bookshelf_bring_in_books_on_${user}`

export function hasBringInBooksAccess(): boolean {
  if (isFeatureOn("bringInBooks")) return true
  try {
    return localStorage.getItem(INVITE_KEY) === "yes"
  } catch {
    return false
  }
}

/** Reads ?invite=… once, saves it on this device and tidies the address bar. Returns true when it changed anything. */
export function acceptInviteFromUrl(): boolean {
  try {
    const url = new URL(window.location.href)
    const code = url.searchParams.get("invite")
    if (code !== INVITE_CODE && code !== `${INVITE_CODE}-off`) return false
    if (code === INVITE_CODE) localStorage.setItem(INVITE_KEY, "yes")
    else localStorage.removeItem(INVITE_KEY)
    url.searchParams.delete("invite")
    window.history.replaceState(null, "", url.pathname + (url.search ? url.search : "") + url.hash)
    return true
  } catch {
    return false
  }
}

export function isReaderSwitchOn(user: string): boolean {
  if (!user) return false
  try {
    return localStorage.getItem(readerKey(user)) === "on"
  } catch {
    return false
  }
}

export function setReaderSwitch(user: string, on: boolean): void {
  if (!user) return
  try {
    if (on) localStorage.setItem(readerKey(user), "on")
    else localStorage.removeItem(readerKey(user))
  } catch {}
}
