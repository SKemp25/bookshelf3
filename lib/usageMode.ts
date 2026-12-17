/**
 * "How would you like MyBookshelf to help?"
 *
 * Each choice is described by what the app does, never by a diagnosis, and
 * turns on a layer of memory tools. Text size is a separate setting. Each tool still has its
 * own switch in lib/features.ts, so a tool only appears once it is built and
 * switched on there AND the person's choice includes it.
 */
import { features, type FeatureName } from "./features.ts"

/**
 * What each choice lists in Settings. An item tied to a feature switch only shows
 * once that switch is on, so the card never promises something that isn't there.
 * "planned" items show with "Coming soon" instead of being hidden.
 */
export type UsageModeItem = { text: string; feature?: FeatureName; planned?: boolean }

export const USAGE_MODES = {
  record: {
    title: "Keep a clear record of my reading",
    includes: null,
    items: [
      { text: "Your shelf, authors and wish list" },
      { text: "When you finished each book", feature: "readDates" },
      { text: "My reading: your year in books" },
    ],
  },
  remember: {
    title: "Help me remember what I've read",
    includes: "Everything in a clear record, plus:",
    items: [
      { text: "A short note when you finish a book", feature: "notePrompt" },
      { text: "Where each book sits in its series, and what's next", feature: "nextInSeries" },
    ],
  },
  support: {
    title: "Give me the most support",
    includes: "Everything above, plus:",
    items: [
      { text: "Simpler screens with fewer choices", feature: "simplerScreens", planned: true },
      { text: "Descriptions read aloud", feature: "readAloud", planned: true },
      { text: "Confirmations that stay on screen until you close them", feature: "stickyConfirmations", planned: true },
    ],
  },
} as const satisfies Record<string, { title: string; includes: string | null; items: readonly UsageModeItem[] }>

/** The items a choice should list right now: built ones, plus planned ones marked as coming soon. */
export function visibleItems(items: readonly UsageModeItem[]): { text: string; comingSoon: boolean }[] {
  return items.flatMap((item): { text: string; comingSoon: boolean }[] => {
    const built = !item.feature || features[item.feature] === true
    if (built) return [{ text: item.text, comingSoon: false }]
    return item.planned ? [{ text: item.text, comingSoon: true }] : []
  })
}

export type UsageMode = keyof typeof USAGE_MODES

const MODE_ORDER: UsageMode[] = ["record", "remember", "support"]

/** Used until someone chooses. */
export const DEFAULT_USAGE_MODE: UsageMode = "remember"
export const USAGE_MODE_STORAGE_KEY = "bookshelf_usage_mode"
export const USAGE_PROMPT_DISMISSED_KEY = "bookshelf_usage_prompt_dismissed"

/** The least help a choice must include for each memory tool to appear. */
export const TOOL_MIN_MODE = {
  haveIReadThis: "remember",
  notePrompt: "remember",
  recentlyViewed: "remember",
  nextInSeries: "remember",
  simplerScreens: "support",
  readAloud: "support",
  stickyConfirmations: "support",
} as const satisfies Partial<Record<FeatureName, UsageMode>>

export type MemoryTool = keyof typeof TOOL_MIN_MODE

export function normalizeUsageMode(value: unknown): UsageMode | null {
  return typeof value === "string" && value in USAGE_MODES ? (value as UsageMode) : null
}

export function modeIncludesTool(mode: UsageMode, tool: MemoryTool): boolean {
  return MODE_ORDER.indexOf(mode) >= MODE_ORDER.indexOf(TOOL_MIN_MODE[tool])
}

/** True when a memory tool is built and switched on, and the person's choice includes it. */
export function isToolOn(tool: MemoryTool, mode: UsageMode | null): boolean {
  return features[tool] === true && modeIncludesTool(mode ?? DEFAULT_USAGE_MODE, tool)
}
