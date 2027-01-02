/**
 * Натюрморт для приветствия: баночки, флаконы и крем на подставках.
 *
 * Фон берёт цвета темы, поэтому рисунок одинаково спокойно лежит и в светлом,
 * и в тёмном виде. Сами средства рисуются своими оттенками: это предметы, а не
 * элементы интерфейса.
 */
export const WelcomeArt = ({ className }: { className?: string }) => (
  <svg
    viewBox="0 0 390 330"
    className={className}
    preserveAspectRatio="xMidYMax slice"
    role="presentation"
    aria-hidden
  >
    <defs>
      <linearGradient id="wa-glass" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#4f9a80" />
        <stop offset=".35" stopColor="#7fc0a6" />
        <stop offset="1" stopColor="#2f7b62" />
      </linearGradient>
      <linearGradient id="wa-pump" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#d9d7f2" />
        <stop offset=".4" stopColor="#f2f1fd" />
        <stop offset="1" stopColor="#bdbae4" />
      </linearGradient>
      <linearGradient id="wa-tube" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#f2c3a8" />
        <stop offset=".4" stopColor="#fbe0d0" />
        <stop offset="1" stopColor="#e3a685" />
      </linearGradient>
      <linearGradient id="wa-jar" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#f0d9a6" />
        <stop offset=".4" stopColor="#fbf0d4" />
        <stop offset="1" stopColor="#dfc07f" />
      </linearGradient>
      <linearGradient id="wa-cap" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#e9e6df" />
        <stop offset=".4" stopColor="#ffffff" />
        <stop offset="1" stopColor="#cfcabf" />
      </linearGradient>
      <linearGradient id="wa-stone" x1="0" x2="1" y1="0" y2="0">
        <stop offset="0" stopColor="#fff" stopOpacity=".55" />
        <stop offset=".45" stopColor="#fff" stopOpacity=".1" />
        <stop offset="1" stopColor="#000" stopOpacity=".09" />
      </linearGradient>
      <radialGradient id="wa-cream" cx=".4" cy=".3" r=".8">
        <stop offset="0" stopColor="#ffffff" />
        <stop offset="1" stopColor="#f3e6dc" />
      </radialGradient>
    </defs>

    {/* Арка и мягкий круг за предметами */}
    <circle cx="302" cy="104" r="62" className="fill-tile-sand" />
    <path d="M84 330V150a104 104 0 0 1 208 0v180Z" className="fill-tile-sage" />
    <path d="M106 330V154a82 82 0 0 1 164 0v176Z" className="fill-surface" opacity=".38" />

    {/* Ветка за флаконом */}
    <g className="fill-primary">
      <path
        d="M66 250C58 196 74 138 118 96"
        fill="none"
        className="stroke-primary"
        strokeWidth="2.4"
        strokeLinecap="round"
        opacity=".55"
      />
      <path d="M118 96c-3-20 8-34 27-40 3 20-7 35-27 40Z" opacity=".72" />
      <path d="M102 114c-20-1-32-12-36-31 20 0 33 11 36 31Z" opacity=".5" />
      <path d="M92 130c16-13 33-13 48-1-15 14-32 14-48 1Z" opacity=".62" />
      <path d="M80 154c-20 3-34-6-42-23 20-5 35 4 42 23Z" opacity=".42" />
      <path d="M74 174c14-15 31-18 47-8-13 16-29 19-47 8Z" opacity=".52" />
      <path d="M67 200c-19 6-34-1-44-16 18-8 34-2 44 16Z" opacity=".36" />
    </g>

    {/* Подставки */}
    <g>
      <path d="M28 262v68h126v-68Z" className="fill-tile-peach" />
      <path d="M28 262v68h126v-68Z" fill="url(#wa-stone)" />
      <ellipse cx="91" cy="262" rx="63" ry="13" className="fill-tile-peach" />
      <ellipse cx="91" cy="262" rx="63" ry="13" fill="#fff" opacity=".35" />

      <path d="M236 240v90h130v-90Z" className="fill-tile-lilac" />
      <path d="M236 240v90h130v-90Z" fill="url(#wa-stone)" />
      <ellipse cx="301" cy="240" rx="65" ry="13" className="fill-tile-lilac" />
      <ellipse cx="301" cy="240" rx="65" ry="13" fill="#fff" opacity=".35" />

      <path d="M122 286v44h146v-44Z" className="fill-tile-sky" />
      <path d="M122 286v44h146v-44Z" fill="url(#wa-stone)" />
      <ellipse cx="195" cy="286" rx="73" ry="14" className="fill-tile-sky" />
      <ellipse cx="195" cy="286" rx="73" ry="14" fill="#fff" opacity=".4" />
    </g>

    {/* Баночка с кремом слева: открытая, крем завитком */}
    <g>
      <ellipse cx="92" cy="263" rx="42" ry="6" fill="#000" opacity=".1" />
      <path d="M54 224h74v26c0 8-6 13-14 13H68c-8 0-14-5-14-13Z" fill="url(#wa-jar)" />
      <ellipse cx="91" cy="224" rx="37" ry="8" fill="#f7e9c8" />
      <ellipse cx="91" cy="223" rx="31" ry="6" fill="#e9d2a0" />
      <path
        d="M62 222c2-13 14-16 24-15-4-8 3-15 12-15-3 6 1 9 7 11 9 3 15 9 15 19-16 7-43 7-58 0Z"
        fill="url(#wa-cream)"
      />
      <path
        d="M73 218c9 3 24 3 36-1M84 209c6 2 13 2 19 0"
        fill="none"
        stroke="#e6d3c4"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <rect x="74" y="238" width="34" height="11" rx="3" fill="#fff" opacity=".75" />
    </g>

    {/* Тюбик */}
    <g transform="rotate(4 322 180)">
      <path d="M302 140h46l-6 84h-34Z" fill="url(#wa-tube)" />
      <path d="M300 133h50v8h-50Z" fill="#eab798" />
      <rect x="309" y="224" width="32" height="16" rx="4" fill="url(#wa-cap)" />
      <path d="M313 168h24M316 176h18" stroke="#c98863" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="325" cy="196" r="6" fill="#fff" opacity=".7" />
    </g>

    {/* Флакон с помпой */}
    <g>
      <ellipse cx="278" cy="241" rx="32" ry="5" fill="#000" opacity=".1" />
      <path d="M276 130v-16h-22c-4 0-6-2-6-6h36c6 0 9 3 9 8v14Z" fill="url(#wa-cap)" />
      <rect x="264" y="128" width="28" height="14" rx="4" fill="url(#wa-cap)" />
      <path
        d="M250 160c0-11 7-18 18-18h20c11 0 18 7 18 18v70c0 7-4 11-11 11h-34c-7 0-11-4-11-11Z"
        fill="url(#wa-pump)"
      />
      <rect x="260" y="174" width="36" height="42" rx="5" fill="#fff" opacity=".72" />
      <path
        d="M267 185h22M267 193h16M267 201h19"
        stroke="#8f8cc6"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </g>

    {/* Сыворотка с пипеткой – главный предмет */}
    <g>
      <ellipse cx="190" cy="288" rx="36" ry="6" fill="#000" opacity=".12" />
      <path d="M180 92c0-8 4-13 10-13s10 5 10 13v24h-20Z" fill="#f3efe6" />
      <path d="M183 90c0-5 2-8 5-8v32h-5Z" fill="#fff" />
      <rect x="175" y="114" width="30" height="26" rx="4" fill="url(#wa-cap)" />
      <path d="M181 118v18M187 118v18M193 118v18M199 118v18" stroke="#d6d1c5" strokeWidth="1.4" />
      <path
        d="M176 140h28v10c0 4 3 7 8 10 8 4 11 10 11 18v97c0 8-5 13-13 13h-40c-8 0-13-5-13-13v-97c0-8 3-14 11-18 5-3 8-6 8-10Z"
        fill="url(#wa-glass)"
      />
      <path d="M163 184c0-6 2-10 7-13v104c-4 0-7-3-7-8Z" fill="#fff" opacity=".28" />
      <rect x="166" y="196" width="48" height="58" rx="5" fill="#fff" opacity=".93" />
      <path d="M190 206c6 8 9 12 9 17a9 9 0 0 1-18 0c0-5 3-9 9-17Z" fill="#7fc0a6" />
      <path d="M175 242h30M180 248h20" stroke="#9db8ac" strokeWidth="2.2" strokeLinecap="round" />
    </g>

    {/* Мазок крема и капли на переднем плане */}
    <g>
      <path
        d="M226 300c10-9 30-10 42-3 9 5 20 2 28 7 7 5-2 12-14 12-20 1-46 3-58-3-5-3-4-8 2-13Z"
        fill="url(#wa-cream)"
      />
      <path
        d="M236 305c12-5 24-4 34 0"
        fill="none"
        stroke="#e6d3c4"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path d="M232 96c5 7 8 11 8 15a8 8 0 0 1-16 0c0-4 3-8 8-15Z" fill="#a9d4ea" opacity=".9" />
      <path d="M152 72c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11Z" fill="#a9d4ea" opacity=".7" />
      <circle cx="248" cy="74" r="4" fill="#a9d4ea" opacity=".6" />
    </g>
  </svg>
);
