/** A billhook: the hooked hedging blade, for clearing what's overgrown. */
export function BrandMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="7" fill="#1d2521" />
      <path d="M8.5 25.5 L14.2 18.6" stroke="#c9a46a" strokeWidth="4.2" strokeLinecap="round" />
      <path d="M12.4 19.4 L18 7.2 C19.8 3.6 26.8 4.2 26.4 9.8 C26.2 12.6 23.4 13.8 21.8 12 C23 10.8 22.8 9 21.4 9.4 L17.2 21 Z" fill="#ece6d8" />
      <path d="M12.4 19.4 L17.2 21" stroke="#7b4a1f" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  )
}
