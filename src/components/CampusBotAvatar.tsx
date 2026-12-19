export type CampusBotMood = 'sitting' | 'jumping' | 'thinking' | 'dancing' | 'walking';

export function CampusBotAvatar({ mood = 'sitting', size = 64 }: { mood?: CampusBotMood; size?: number }) {
  return (
    <span className={`campus-bot campus-bot--${mood}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 100 100" width={size} height={size} focusable="false" role="presentation">
        <defs>
          <linearGradient id="bot-shell" x1=".18" y1=".08" x2=".82" y2=".95">
            <stop offset="0" stopColor="#ffd0e7" />
            <stop offset=".4" stopColor="#ff82bf" />
            <stop offset="1" stopColor="#df3e91" />
          </linearGradient>
          <linearGradient id="bot-side" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#ff9bcc" />
            <stop offset="1" stopColor="#bd347e" />
          </linearGradient>
          <linearGradient id="bot-face" x1=".15" y1="0" x2=".85" y2="1">
            <stop stopColor="#34234d" />
            <stop offset="1" stopColor="#17162f" />
          </linearGradient>
          <radialGradient id="bot-gloss" cx=".3" cy=".12" r=".75">
            <stop stopColor="#fff" stopOpacity=".8" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <filter id="bot-shadow" x="-40%" y="-30%" width="180%" height="190%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#5a2350" floodOpacity=".24" />
          </filter>
        </defs>

        <ellipse className="campus-bot__shadow" cx="50" cy="92" rx="27" ry="5" fill="#45233e" opacity=".2" />
        <g className="campus-bot__character" filter="url(#bot-shadow)">
          {/* Antenna and ear-like side lights */}
          <path d="M50 13V8" stroke="#d94491" strokeWidth="4" strokeLinecap="round" />
          <circle cx="50" cy="7" r="5" fill="#ff8bc2" stroke="#fff0f7" strokeWidth="2" />
          <circle cx="18" cy="47" r="6" fill="#ffb3d8" />
          <circle cx="82" cy="47" r="6" fill="#ffb3d8" />
          <circle cx="18" cy="47" r="2.5" fill="#fff4fa" />
          <circle cx="82" cy="47" r="2.5" fill="#fff4fa" />

          {/* Feet */}
          <g className="campus-bot__legs">
            <path d="M36 75h11v10c0 3-2 5-5 5h-7c-3 0-5-2-5-5v-2c0-4 2-7 6-8z" fill="url(#bot-side)" />
            <path d="M53 75h11c4 1 6 4 6 8v2c0 3-2 5-5 5h-8c-3 0-5-2-5-5V75z" fill="url(#bot-shell)" />
            <path d="M34 86h14v3c0 2-2 3-4 3h-8c-3 0-4-2-3-4zM54 86h15v2c0 3-2 4-5 4h-7c-2 0-4-1-4-3z" fill="#a92f72" opacity=".7" />
          </g>

          {/* Rounded arms */}
          <g className="campus-bot__arms">
            <path d="M23 51c-5 1-8 5-8 10v8c0 5 3 8 7 8s7-3 7-8V58c0-4-2-6-6-7z" fill="url(#bot-side)" />
            <path d="M77 51c5 1 8 5 8 10v8c0 5-3 8-7 8s-7-3-7-8V58c0-4 2-6 6-7z" fill="url(#bot-shell)" />
            <ellipse cx="21" cy="71" rx="4" ry="3" fill="#ffd6e9" opacity=".75" />
            <ellipse cx="79" cy="71" rx="4" ry="3" fill="#ffd6e9" opacity=".75" />
          </g>

          {/* Body and softly domed head */}
          <path d="M30 62h40c2 0 4 2 4 5v9c0 5-4 8-9 8H35c-5 0-9-3-9-8v-9c0-3 2-5 4-5z" fill="url(#bot-shell)" />
          <path d="M19 35c0-14 11-25 25-25h12c14 0 25 11 25 25v20c0 12-9 21-21 21H40c-12 0-21-9-21-21V35z" fill="url(#bot-shell)" />
          <path d="M24 35c0-11 9-20 20-20h12c11 0 20 9 20 20v19c0 10-8 18-18 18H42c-10 0-18-8-18-18V35z" fill="url(#bot-gloss)" />
          <path d="M27 33c0-10 8-18 18-18h10" fill="none" stroke="#fff4f9" strokeWidth="3" strokeLinecap="round" opacity=".8" />

          {/* Glossy face panel */}
          <rect x="30" y="32" width="40" height="29" rx="11" fill="url(#bot-face)" stroke="#ffd6e9" strokeWidth="2" />
          <path d="M38 36h16" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".18" />
          <g className="campus-bot__terminal">
            <path d="M40 43l-4 4 4 4M47 52h10" fill="none" stroke="#f4b3ff" strokeWidth="2.7" strokeLinecap="round" strokeLinejoin="round" />
          </g>
          <g className="campus-bot__thinking-face">
            <ellipse cx="42" cy="47" rx="2.7" ry="4" fill="#fff0fa" />
            <ellipse cx="58" cy="47" rx="2.7" ry="4" fill="#fff0fa" />
            <circle cx="43" cy="46" r="1" fill="#fff" />
            <circle cx="59" cy="46" r="1" fill="#fff" />
            <path d="M46 54c2 1 5 1 7 0" fill="none" stroke="#ffb1d6" strokeWidth="1.8" strokeLinecap="round" />
          </g>
          <circle cx="31" cy="58" r="4" fill="#ffb1d6" opacity=".75" />
          <circle cx="69" cy="58" r="4" fill="#ffb1d6" opacity=".75" />

          {/* Thought bubble appears while the assistant is responding */}
          <g className="campus-bot__thought">
            <circle cx="77" cy="19" r="3" fill="#fff4fb" />
            <circle cx="83" cy="13" r="4" fill="#fff4fb" />
            <circle cx="91" cy="7" r="6" fill="#fff4fb" />
            <path d="M91 3v8M87 7h8" stroke="#e44896" strokeWidth="1.8" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    </span>
  );
}
