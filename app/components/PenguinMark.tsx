/**
 * The MyBookshelf penguin: our own flat, front-facing mark (not any
 * publisher's logo). It means "help": it appears on the welcome guide and on
 * the "Show me around" button in Settings.
 */
export default function PenguinMark({
  size = 24,
  ink = "#1C1C1C",
  belly = "#FFFFFF",
  className,
  style,
}: {
  size?: number
  ink?: string
  belly?: string
  className?: string
  style?: React.CSSProperties
}) {
  return (
    <svg
      width={size}
      height={Math.round(size * 1.2)}
      viewBox="0 0 100 120"
      aria-hidden="true"
      focusable="false"
      className={className}
      style={style}
    >
      <path d="M50 6C74 6 84 34 84 64C84 96 70 114 50 114C30 114 16 96 16 64C16 34 26 6 50 6Z" fill={ink} />
      <path d="M50 40C64 40 70 62 70 80C70 100 62 110 50 110C38 110 30 100 30 80C30 62 36 40 50 40Z" fill={belly} />
      <circle cx="42" cy="27" r="3.5" fill={belly} />
      <circle cx="58" cy="27" r="3.5" fill={belly} />
      <path d="M45 34h10l-5 8z" fill="#F2A33A" />
      <rect x="34" y="111" width="12" height="5" rx="2.5" fill="#F2A33A" />
      <rect x="54" y="111" width="12" height="5" rx="2.5" fill="#F2A33A" />
    </svg>
  )
}
