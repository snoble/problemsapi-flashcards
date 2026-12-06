import { pixelIndex, type ThingArtSpec } from '@/lib/addition/things';

export default function ThingArt({ art, className }: { art: ThingArtSpec; className?: string }) {
  if (art.kind === 'pixel') {
    const rects: { key: string; x: number; y: number; fill: string }[] = [];
    for (let y = 0; y < art.grid.length; y += 1) {
      const row = art.grid[y];
      for (let x = 0; x < row.length; x += 1) {
        const ch = row[x];
        if (ch === '.') continue;
        const idx = pixelIndex(ch);
        if (idx >= 0 && idx < art.palette.length) {
          rects.push({ key: `${x}-${y}`, x: x * 4, y: y * 4, fill: art.palette[idx] });
        }
      }
    }
    return (
      <svg
        viewBox="0 0 64 64"
        className={className}
        shapeRendering="crispEdges"
        data-art="pixel"
        aria-hidden="true"
        focusable="false"
      >
        {rects.map((r) => (
          <rect key={r.key} x={r.x} y={r.y} width={4} height={4} fill={r.fill} />
        ))}
      </svg>
    );
  }

  const kind = art.id;
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      data-art="builtin"
      aria-hidden="true"
      focusable="false"
    >
      {kind === 'cookie' && (
        <g>
          <circle cx="32" cy="32" r="25" fill="#e5a95c" stroke="#9e6224" strokeWidth="3" />
          <circle cx="22" cy="22" r="3.4" fill="#5c3317" />
          <circle cx="42" cy="20" r="3" fill="#5c3317" />
          <circle cx="19" cy="39" r="3.2" fill="#5c3317" />
          <circle cx="44" cy="41" r="3.5" fill="#5c3317" />
          <circle cx="33" cy="47" r="2.8" fill="#5c3317" />
          <circle cx="27" cy="30" r="2.2" fill="#2d1a0e" />
          <circle cx="37" cy="30" r="2.2" fill="#2d1a0e" />
          <path d="M27 36 Q32 41 37 36" fill="none" stroke="#2d1a0e" strokeWidth="2.4" strokeLinecap="round" />
        </g>
      )}
      {kind === 'unicorn' && (
        <g>
          <polygon points="32,5 26,23 38,23" fill="#ffd447" stroke="#c98a00" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M19 23 L14 11 L26 19 Z" fill="#fff7fc" stroke="#b97ab8" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M45 23 L50 11 L38 19 Z" fill="#fff7fc" stroke="#b97ab8" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M17 26 C14 20 22 16 26 20 C29 14 38 15 39 20 C45 17 50 22 46 28 Z" fill="#f48fb1" />
          <ellipse cx="32" cy="38" rx="18" ry="17" fill="#fff9fd" stroke="#b97ab8" strokeWidth="2.5" />
          <ellipse cx="32" cy="45" rx="12" ry="8" fill="#ffd9ec" />
          <circle cx="24" cy="35" r="2.4" fill="#3a2442" />
          <circle cx="40" cy="35" r="2.4" fill="#3a2442" />
          <circle cx="20" cy="41" r="2.6" fill="#ff9ec7" opacity="0.7" />
          <circle cx="44" cy="41" r="2.6" fill="#ff9ec7" opacity="0.7" />
          <path d="M28 46 Q32 50 36 46" fill="none" stroke="#6c3c6b" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'dinosaur' && (
        <g>
          <path d="M20 20 L15 15 L22 15 Z M28 16 L25 10 L32 13 Z M38 18 L39 11 L43 17 Z" fill="#ff9f43" />
          <path d="M16 44 C11 44 10 50 17 51 L23 51 L23 56 L30 56 L30 51 L38 51 L38 56 L45 56 L45 48 C50 45 51 35 46 28 C44 20 36 16 28 18 C20 20 18 28 21 35 C18 37 16 41 16 44 Z" fill="#58c472" stroke="#287a3e" strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="36" cy="41" rx="8" ry="7" fill="#b7f0be" />
          <circle cx="30" cy="26" r="2.5" fill="#173d22" />
          <path d="M24 31 Q29 35 34 31" fill="none" stroke="#173d22" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'star' && (
        <g>
          <polygon
            points="32,7 39.5,22.5 56.5,24.8 44,36.6 47.2,53.5 32,45.3 16.8,53.5 20,36.6 7.5,24.8 24.5,22.5"
            fill="#ffd447"
            stroke="#cc8800"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="26" cy="31" r="2.3" fill="#523200" />
          <circle cx="38" cy="31" r="2.3" fill="#523200" />
          <path d="M27 37 Q32 42 37 37" fill="none" stroke="#523200" strokeWidth="2.3" strokeLinecap="round" />
        </g>
      )}
      {kind === 'strawberry' && (
        <g>
          <path d="M20 20 C14 27 16 45 32 56 C48 45 50 27 44 20 C39 16 25 16 20 20 Z" fill="#f0475b" stroke="#a61c30" strokeWidth="2.5" />
          <path d="M22 18 L28 11 L32 17 L36 11 L42 18 L35 22 L32 19 L29 22 Z" fill="#4eb862" stroke="#267335" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="23" cy="31" r="1.7" fill="#ffe082" />
          <circle cx="41" cy="31" r="1.7" fill="#ffe082" />
          <circle cx="25" cy="43" r="1.7" fill="#ffe082" />
          <circle cx="39" cy="43" r="1.7" fill="#ffe082" />
          <circle cx="32" cy="49" r="1.7" fill="#ffe082" />
          <circle cx="28" cy="33" r="2.1" fill="#3d0b14" />
          <circle cx="36" cy="33" r="2.1" fill="#3d0b14" />
          <path d="M29 38 Q32 41 35 38" fill="none" stroke="#3d0b14" strokeWidth="2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'rocket' && (
        <g>
          <path d="M26 48 Q32 60 38 48 Z" fill="#ff9f43" stroke="#d35400" strokeWidth="2" />
          <path d="M22 36 L12 46 L23 46 Z" fill="#ef5350" stroke="#a62828" strokeWidth="2" strokeLinejoin="round" />
          <path d="M42 36 L52 46 L41 46 Z" fill="#ef5350" stroke="#a62828" strokeWidth="2" strokeLinejoin="round" />
          <path d="M32 7 C42 15 44 31 42 48 L22 48 C20 31 22 15 32 7 Z" fill="#5aa9ff" stroke="#1e5ca8" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M25 16 Q32 12 39 16 L32 7 Z" fill="#ef5350" />
          <circle cx="32" cy="29" r="7" fill="#e6f4ff" stroke="#1e5ca8" strokeWidth="2.5" />
          <circle cx="32" cy="29" r="3" fill="#ffd447" />
        </g>
      )}
      {kind === 'cupcake' && (
        <g>
          <polygon points="17,36 47,36 42,56 22,56" fill="#f7c873" stroke="#b37422" strokeWidth="2.4" strokeLinejoin="round" />
          <line x1="25" y1="37" x2="27" y2="55" stroke="#b37422" strokeWidth="2" />
          <line x1="32" y1="37" x2="32" y2="55" stroke="#b37422" strokeWidth="2" />
          <line x1="39" y1="37" x2="37" y2="55" stroke="#b37422" strokeWidth="2" />
          <path d="M14 36 C12 27 20 22 25 23 C25 16 39 16 39 23 C44 22 52 27 50 36 Z" fill="#ff9ec7" stroke="#c24e80" strokeWidth="2.4" strokeLinejoin="round" />
          <circle cx="32" cy="14" r="5" fill="#e53935" stroke="#991b1b" strokeWidth="2" />
          <circle cx="23" cy="30" r="1.8" fill="#ffd447" />
          <circle cx="33" cy="27" r="1.8" fill="#5aa9ff" />
          <circle cx="42" cy="30" r="1.8" fill="#63d471" />
        </g>
      )}
      {kind === 'butterfly' && (
        <g>
          <ellipse cx="20" cy="26" rx="13" ry="11" fill="#ff8a65" stroke="#b8431e" strokeWidth="2.4" />
          <ellipse cx="44" cy="26" rx="13" ry="11" fill="#ff8a65" stroke="#b8431e" strokeWidth="2.4" />
          <ellipse cx="22" cy="43" rx="10" ry="9" fill="#ffd447" stroke="#b87d00" strokeWidth="2.4" />
          <ellipse cx="42" cy="43" rx="10" ry="9" fill="#ffd447" stroke="#b87d00" strokeWidth="2.4" />
          <circle cx="19" cy="25" r="4" fill="#ffe0b2" />
          <circle cx="45" cy="25" r="4" fill="#ffe0b2" />
          <rect x="28" y="19" width="8" height="31" rx="4" fill="#5e35b1" stroke="#311b92" strokeWidth="2" />
          <path d="M29 19 Q24 10 20 12 M35 19 Q40 10 44 12" fill="none" stroke="#311b92" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'balloon' && (
        <g>
          <path d="M32 47 Q28 53 34 59" fill="none" stroke="#64748b" strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="32,44 28,49 36,49" fill="#ef5350" />
          <ellipse cx="32" cy="26" rx="17" ry="19" fill="#ff6b6b" stroke="#b82929" strokeWidth="2.5" />
          <ellipse cx="25" cy="19" rx="4" ry="7" transform="rotate(-18 25 19)" fill="#ffd1d1" opacity="0.8" />
          <circle cx="27" cy="27" r="2.1" fill="#4a1111" />
          <circle cx="37" cy="27" r="2.1" fill="#4a1111" />
          <path d="M28 33 Q32 37 36 33" fill="none" stroke="#4a1111" strokeWidth="2.2" strokeLinecap="round" />
        </g>
      )}
      {kind === 'duckling' && (
        <g>
          <ellipse cx="35" cy="42" rx="17" ry="13" fill="#ffd93d" stroke="#c28e00" strokeWidth="2.5" />
          <circle cx="25" cy="25" r="12" fill="#ffd93d" stroke="#c28e00" strokeWidth="2.5" />
          <ellipse cx="13" cy="27" rx="6" ry="3.6" fill="#ff8c24" stroke="#b85300" strokeWidth="2" />
          <circle cx="22" cy="22" r="2.3" fill="#3a2800" />
          <path d="M32 39 Q40 35 45 42 Q38 47 32 43 Z" fill="#ffea85" stroke="#c28e00" strokeWidth="2" />
        </g>
      )}
    </svg>
  );
}
