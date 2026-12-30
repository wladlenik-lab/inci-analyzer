/** Полка со средствами: рисунок для пустых экранов ухода. */
export const CareArt = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 280 170" className={className} role="presentation" aria-hidden>
    <circle cx="140" cy="84" r="78" className="fill-tile-sage" />
    <path
      d="M214 36c-16 4-26 17-24 36 18 1 30-11 32-27 1-4-3-10-8-9Z"
      className="fill-primary"
      opacity=".32"
    />
    <path
      d="M190 72c7-14 14-22 24-29"
      className="stroke-primary"
      strokeWidth="2"
      fill="none"
      strokeLinecap="round"
    />
    <rect
      x="66"
      y="66"
      width="40"
      height="70"
      rx="11"
      className="fill-tile-peach stroke-text-primary"
      strokeWidth="2.5"
    />
    <path
      d="M76 66V54h20v12M86 54v-9h14"
      className="stroke-text-primary"
      strokeWidth="2.5"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <rect x="74" y="88" width="24" height="26" rx="4" className="fill-surface" />
    <rect
      x="118"
      y="80"
      width="34"
      height="56"
      rx="9"
      className="fill-tile-lilac stroke-text-primary"
      strokeWidth="2.5"
    />
    <path
      d="M126 80v-9h18v9M135 71v-9"
      className="stroke-text-primary"
      strokeWidth="2.5"
      fill="none"
      strokeLinecap="round"
    />
    <circle
      cx="135"
      cy="58"
      r="5"
      className="fill-tile-rose stroke-text-primary"
      strokeWidth="2.5"
    />
    <path
      d="M128 112h14M131 119h8"
      className="stroke-text-primary"
      strokeWidth="2.5"
      strokeLinecap="round"
      opacity=".55"
    />
    <rect
      x="164"
      y="102"
      width="54"
      height="34"
      rx="9"
      className="fill-tile-sand stroke-text-primary"
      strokeWidth="2.5"
    />
    <rect
      x="160"
      y="90"
      width="62"
      height="14"
      rx="6"
      className="fill-surface stroke-text-primary"
      strokeWidth="2.5"
    />
    <path d="M40 137h200" className="stroke-text-primary" strokeWidth="3" strokeLinecap="round" />
    <path
      d="M62 137v10M218 137v10"
      className="stroke-text-primary"
      strokeWidth="3"
      strokeLinecap="round"
    />
  </svg>
);
