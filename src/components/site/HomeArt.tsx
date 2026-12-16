import type { Property } from "@/lib/types";

/**
 * Stand-in artwork for a home until the owner uploads photos:
 * the home's own colour with a line drawing that matches its type.
 */
function wave(y: number, from: number, to: number) {
  let d = `M${from} ${y}`;
  for (let x = from, up = true; x < to; x += 70, up = !up) d += up ? "c25 -14 45 -14 70 0" : "c25 14 45 14 70 0";
  return d;
}

export function HomeArt({
  property,
  className,
  wide = false,
}: {
  property: Pick<Property, "type" | "color" | "name">;
  className?: string;
  /** landscape layout for banners */
  wide?: boolean;
}) {
  const W = wide ? 1100 : 400;
  const H = wide ? 460 : 500;
  const dx = (W - 400) / 2;
  const dy = H - 500;
  const stroke = "rgba(255,255,255,0.85)";
  const soft = "rgba(255,255,255,0.16)";
  const t = property.type;
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={className}
      role="img"
      aria-label={`Illustration of ${property.name}`}
      style={{ background: property.color }}
    >
      <defs>
        <linearGradient id={`sky-${property.name.length}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="1" stopColor="#000" stopOpacity="0.12" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#sky-${property.name.length})`} />
      {/* sun */}
      <circle cx={wide ? dx + 420 : 300} cy={wide ? 110 : 120} r="44" fill="#edbd45" opacity="0.9" />
      <g
        transform={`translate(${dx} ${dy})`}
        fill="none"
        stroke={stroke}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {t === "Apartment" && (
          <>
            <rect x="90" y="150" width="170" height="250" fill={soft} />
            {[0, 1, 2, 3].map((r) =>
              [0, 1, 2].map((c) => <rect key={`${r}${c}`} x={110 + c * 50} y={175 + r * 52} width="28" height="30" />),
            )}
            <path d="M84 280h182M84 332h182" />
            {/* waves */}
            <path d={wave(440, -dx, 400 + dx)} />
            <path d={wave(470, -dx - 35, 400 + dx)} opacity="0.6" />
          </>
        )}
        {(t === "Villa" || t === "House" || t === "Cottage") && (
          <>
            <path d="M70 260 200 160l130 100" />
            <rect x="95" y="250" width="210" height="150" fill={soft} />
            <rect x="180" y="320" width="40" height="80" />
            <rect x="118" y="285" width="40" height="36" />
            <rect x="242" y="285" width="40" height="36" />
            <path d={`M${30 - dx} 400H${370 + dx}`} />
            {/* acacia */}
            <path d="M345 400v-90M345 330l-22-24M345 318l20-28" />
            <path d="M300 300c10-22 80-26 92 0-30 8-62 8-92 0Z" fill={soft} />
            <path d="M40 400v-60M40 352l-14-16" />
            <circle cx="40" cy="322" r="22" fill={soft} />
          </>
        )}
        {(t === "Studio" || t === "Room") && (
          <>
            <path d="M40 400V300h40v-60h50v160M260 400V270h40v-40h50v170" opacity="0.55" />
            <rect x="140" y="220" width="120" height="180" fill={soft} />
            <rect x="160" y="245" width="80" height="60" />
            <path d="M200 245v60M160 275h80" />
            <rect x="185" y="335" width="30" height="65" />
            <path d={`M${20 - dx} 400H${380 + dx}`} />
          </>
        )}
      </g>
    </svg>
  );
}

export function PropertyImage({
  property,
  className,
  index = 0,
  wide,
}: {
  property: Pick<Property, "type" | "color" | "name" | "photos">;
  className?: string;
  index?: number;
  wide?: boolean;
}) {
  const src = property.photos[index];
  if (!src) return <HomeArt property={property} className={className} wide={wide} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={`${property.name}, photo ${index + 1}`} className={`object-cover ${className ?? ""}`} />;
}
