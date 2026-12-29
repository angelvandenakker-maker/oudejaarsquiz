/* ==========================================================================
   OUD & NIEUW QUIZ 2026 — Gouden Sterrenslinger, Dorpje, Avatars & Echte QR
   ========================================================================== */

window.KerstArt = {
  /**
   * Chic Oud & Nieuw golden fairy-lights garland with hanging sparkling gold stars
   * and warm champagne light orbs along the top edge.
   */
  pineGarlandSVG() {
    return `
      <svg viewBox="0 0 1600 84" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="bulbGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#fffbe6"/>
            <stop offset="45%" stop-color="#ffd57a"/>
            <stop offset="100%" stop-color="#e59a24" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="goldStar" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#fff4cc"/>
            <stop offset="50%" stop-color="#f4c46a"/>
            <stop offset="100%" stop-color="#b8761c"/>
          </linearGradient>
          <linearGradient id="topVeil" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#050a18" stop-opacity="0.88"/>
            <stop offset="100%" stop-color="#050a18" stop-opacity="0"/>
          </linearGradient>
        </defs>

        <!-- Soft midnight veil behind fairy lights -->
        <rect width="1600" height="58" fill="url(#topVeil)"/>

        <!-- Delicate double golden festoon wires -->
        <path d="M0,10 Q160,46 320,14 Q480,48 640,14 Q800,50 960,14 Q1120,48 1280,14 Q1440,46 1600,10"
              fill="none" stroke="rgba(244,196,106,0.55)" stroke-width="1.6"/>
        <path d="M0,18 Q200,38 400,18 Q600,40 800,16 Q1000,40 1200,18 Q1400,38 1600,18"
              fill="none" stroke="rgba(255,231,179,0.28)" stroke-width="1.1"/>

        <!-- Hanging Golden New Year Stars -->
        ${[
          [320, 44, 1.0],
          [640, 48, 1.15],
          [960, 48, 1.15],
          [1280, 44, 1.0]
        ].map(([x, y, s]) => `
          <g>
            <line x1="${x}" y1="14" x2="${x}" y2="${y - 10}" stroke="rgba(244,196,106,0.7)" stroke-width="1.3"/>
            <g transform="translate(${x}, ${y}) scale(${s})">
              <polygon points="0,-12 3.2,-3.6 12,-3.6 4.8,1.8 7.4,10.5 0,5.2 -7.4,10.5 -4.8,1.8 -12,-3.6 -3.2,-3.6"
                       fill="url(#goldStar)" stroke="#fff6d6" stroke-width="0.6"/>
            </g>
          </g>
        `).join('')}

        <!-- Warm glowing champagne fairy light bulbs -->
        ${[
          [75, 23], [160, 34], [245, 24],
          [400, 25], [480, 36], [560, 25],
          [720, 26], [800, 37], [880, 26],
          [1040, 25], [1120, 36], [1200, 25],
          [1360, 24], [1440, 34], [1525, 23]
        ].map(([x, y]) => `
          <g class="fairy-bulb">
            <circle cx="${x}" cy="${y}" r="16" fill="url(#bulbGlow)" opacity="0.72"/>
            <circle cx="${x}" cy="${y}" r="4.2" fill="#fff8dc"/>
          </g>
        `).join('')}
      </svg>
    `;
  },

  /**
   * Cozy Dutch winter village silhouette under the New Year's Eve starry sky
   * with warm flickering candlelit windows and clock tower.
   */
  winterVillageSVG() {
    return `
      <svg viewBox="0 0 1600 280" preserveAspectRatio="xMidYMax slice" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="hillBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#1b2d58" stop-opacity="0.85"/>
            <stop offset="100%" stop-color="#0c152e"/>
          </linearGradient>
          <linearGradient id="hillMid" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#122142"/>
            <stop offset="100%" stop-color="#080f22"/>
          </linearGradient>
          <linearGradient id="roofEdge" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#f4d898" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#8da6d4" stop-opacity="0.25"/>
          </linearGradient>
          <radialGradient id="warmLantern" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#ffd580" stop-opacity="0.85"/>
            <stop offset="100%" stop-color="#ffaa33" stop-opacity="0"/>
          </radialGradient>
        </defs>

        <!-- Distant horizon hills -->
        <path d="M0,210 Q220,126 460,178 T940,158 T1360,172 T1600,134 L1600,280 L0,280 Z" fill="url(#hillBack)"/>

        <!-- Silhouetted winter trees -->
        <g fill="#0b172c">
          <polygon points="85,220 115,128 145,220"/>
          <polygon points="140,230 168,148 196,230"/>
          <polygon points="45,235 68,162 91,235"/>
          <polygon points="1410,225 1442,124 1474,225"/>
          <polygon points="1465,232 1495,148 1525,232"/>
          <polygon points="1520,230 1546,160 1572,230"/>
          <polygon points="1220,230 1244,158 1268,230"/>
          <polygon points="420,225 444,150 468,225"/>
        </g>

        <!-- Cozy Dutch Gabled House Left -->
        <g transform="translate(215, 138)">
          <circle cx="72" cy="-12" r="8" fill="#dbe6fa" class="smoke-puff"/>
          <circle cx="76" cy="-24" r="10" fill="#dbe6fa" class="smoke-puff-2"/>
          <rect x="65" y="0" width="12" height="26" fill="#0d1730"/>
          <path d="M0,45 L45,8 L90,45 L90,115 L0,115 Z" fill="#0d1833"/>
          <path d="M-4,46 L45,5 L94,46 L88,50 L45,13 L2,50 Z" fill="url(#roofEdge)"/>
          <rect x="18" y="54" width="18" height="22" rx="3" fill="#ffca6b" class="win-flicker-1"/>
          <rect x="52" y="54" width="18" height="22" rx="3" fill="#ffbe55" class="win-flicker-2"/>
          <rect x="37" y="28" width="14" height="14" rx="7" fill="#ffd98a" class="win-flicker-3"/>
          <circle cx="45" cy="72" r="48" fill="url(#warmLantern)" opacity="0.3"/>
        </g>

        <!-- Cozy House Left-Center -->
        <g transform="translate(322, 162)">
          <path d="M0,34 L34,6 L68,34 L68,90 L0,90 Z" fill="#101e3d"/>
          <path d="M-4,35 L34,3 L72,35 L66,39 L34,10 L2,39 Z" fill="url(#roofEdge)"/>
          <rect x="14" y="42" width="14" height="16" rx="2" fill="#ffd27d" class="win-flicker-2"/>
          <rect x="40" y="42" width="14" height="16" rx="2" fill="#ffc460" class="win-flicker-1"/>
        </g>

        <!-- Iconic Midnight Clock Tower Right-Center -->
        <g transform="translate(1110, 94)">
          <polygon points="36,0 16,66 56,66" fill="#0b152c"/>
          <rect x="18" y="64" width="36" height="114" fill="#0b152c"/>
          <circle cx="36" cy="86" r="10" fill="#ffe4a3" class="win-flicker-1"/>
          <line x1="36" y1="86" x2="36" y2="79" stroke="#1b243d" stroke-width="1.6" stroke-linecap="round"/>
          <line x1="36" y1="86" x2="36" y2="78" stroke="#1b243d" stroke-width="1.6" stroke-linecap="round"/>
          <rect x="28" y="108" width="16" height="28" rx="8" fill="#ffc866" class="win-flicker-3"/>
          <circle cx="36" cy="96" r="50" fill="url(#warmLantern)" opacity="0.28"/>
        </g>

        <!-- Cozy Village Houses Right -->
        <g transform="translate(1275, 144)">
          <circle cx="24" cy="-10" r="7" fill="#dbe6fa" class="smoke-puff-2"/>
          <rect x="18" y="0" width="11" height="24" fill="#0d1730"/>
          <path d="M0,42 L48,6 L96,42 L96,110 L0,110 Z" fill="#0d1833"/>
          <path d="M-4,43 L48,3 L100,43 L94,48 L48,11 L2,48 Z" fill="url(#roofEdge)"/>
          <rect x="16" y="52" width="18" height="20" rx="3" fill="#ffc866" class="win-flicker-3"/>
          <rect x="44" y="52" width="18" height="20" rx="3" fill="#ffda8c" class="win-flicker-1"/>
          <rect x="72" y="52" width="14" height="20" rx="3" fill="#ffbe55" class="win-flicker-2"/>
          <circle cx="52" cy="70" r="52" fill="url(#warmLantern)" opacity="0.3"/>
        </g>

        <!-- Foreground Rolling Horizon -->
        <path d="M0,226 Q260,192 540,228 T1080,220 T1600,214 L1600,280 L0,280 Z" fill="url(#hillMid)"/>
        <path d="M0,250 Q380,222 790,252 T1600,238 L1600,280 L0,280 Z" fill="#070d1e"/>
        <path d="M0,226 Q260,192 540,228 T1080,220 T1600,214 L1600,220 Q1340,228 1080,225 T540,233 T0,231 Z" fill="rgba(244,196,106,0.2)"/>
      </svg>
    `;
  },

  /**
   * Handcrafted adorable Oud & Nieuw SVG fallback portraits
   */
  avatarFallbackSVG(id) {
    const svgs = {
      oliebol: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <circle cx="22" cy="24" r="1.8" fill="#ffe7b3"/><circle cx="98" cy="30" r="1.6" fill="#ffe7b3"/>
          <!-- Golden Oliebol body -->
          <path d="M24,78 Q22,46 58,42 Q96,44 96,76 Q94,104 60,104 Q26,104 24,78 Z" fill="#c97b36"/>
          <!-- Powdered sugar snow cap -->
          <path d="M32,58 Q44,42 60,42 Q78,42 88,58 Q78,64 68,58 Q58,66 48,58 Q38,64 32,58 Z" fill="#faf4e8"/>
          <!-- Tiny golden party hat -->
          <polygon points="58,14 44,42 74,40" fill="#f4c46a" stroke="#fff2cc" stroke-width="1.5"/>
          <circle cx="58" cy="14" r="5" fill="#fff6d6"/>
          <!-- Cute eyes & smile -->
          <circle cx="48" cy="72" r="4" fill="#1b2236"/><circle cx="72" cy="72" r="4" fill="#1b2236"/>
          <circle cx="49.5" cy="70.5" r="1.4" fill="#fff"/><circle cx="73.5" cy="70.5" r="1.4" fill="#fff"/>
          <circle cx="38" cy="78" r="5" fill="#e67e7e" opacity="0.45"/><circle cx="82" cy="78" r="5" fill="#e67e7e" opacity="0.45"/>
          <path d="M51,82 Q60,91 69,82" stroke="#2c1908" stroke-width="3" fill="none" stroke-linecap="round"/>
        </svg>`,
      champagne: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <circle cx="26" cy="26" r="2" fill="#ffe7b3"/><circle cx="94" cy="22" r="2.2" fill="#ffe7b3"/>
          <!-- Champagne flute -->
          <path d="M40,28 L80,28 L73,74 Q60,86 47,74 Z" fill="rgba(255,244,210,0.22)" stroke="#ffe7b3" stroke-width="2.5"/>
          <path d="M43,42 L77,42 L72,73 Q60,83 48,73 Z" fill="#f4c46a"/>
          <!-- Bubbles -->
          <circle cx="52" cy="34" r="3" fill="#fff4cc"/><circle cx="66" cy="22" r="3.5" fill="#ffe7b3"/>
          <circle cx="60" cy="30" r="2.2" fill="#fff"/>
          <!-- Stem & base -->
          <line x1="60" y1="81" x2="60" y2="104" stroke="#ffe7b3" stroke-width="3.5"/>
          <ellipse cx="60" cy="105" rx="20" ry="5" fill="#f4c46a"/>
          <!-- Festive bow tie -->
          <polygon points="48,88 60,93 48,98" fill="#c03940"/><polygon points="72,88 60,93 72,98" fill="#c03940"/>
          <circle cx="60" cy="93" r="3" fill="#ffe7b3"/>
          <!-- Cute face on glass -->
          <circle cx="53" cy="57" r="3.2" fill="#1b2236"/><circle cx="67" cy="57" r="3.2" fill="#1b2236"/>
          <path d="M54,66 Q60,72 66,66" stroke="#1b2236" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </svg>`,
      snowflake: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <g stroke="#e6f3ff" stroke-width="4.5" stroke-linecap="round">
            <line x1="60" y1="16" x2="60" y2="104"/>
            <line x1="22" y1="38" x2="98" y2="82"/>
            <line x1="98" y1="38" x2="22" y2="82"/>
          </g>
          <circle cx="60" cy="60" r="22" fill="#d8eeff" stroke="#ffe7b3" stroke-width="2"/>
          <circle cx="52" cy="57" r="3.5" fill="#1b2236"/><circle cx="68" cy="57" r="3.5" fill="#1b2236"/>
          <circle cx="45" cy="63" r="4" fill="#f0929b" opacity="0.5"/><circle cx="75" cy="63" r="4" fill="#f0929b" opacity="0.5"/>
          <path d="M53,66 Q60,72 67,66" stroke="#1b2236" stroke-width="2.6" fill="none" stroke-linecap="round"/>
        </svg>`,
      cat: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <polygon points="32,48 26,18 52,36" fill="#d9a066"/><polygon points="88,48 94,18 68,36" fill="#d9a066"/>
          <circle cx="60" cy="68" r="32" fill="#e6b073"/>
          <!-- Golden star party glasses -->
          <polygon points="45,50 48,59 58,59 50,65 53,74 45,68 37,74 40,65 32,59 42,59" fill="none" stroke="#ffe499" stroke-width="2.5"/>
          <polygon points="75,50 78,59 88,59 80,65 83,74 75,68 67,74 70,65 62,59 72,59" fill="none" stroke="#ffe499" stroke-width="2.5"/>
          <line x1="56" y1="62" x2="64" y2="62" stroke="#ffe499" stroke-width="2.5"/>
          <circle cx="45" cy="63" r="3" fill="#1b2236"/><circle cx="75" cy="63" r="3" fill="#1b2236"/>
          <polygon points="56,74 64,74 60,79" fill="#d96b78"/>
          <path d="M53,82 Q60,87 67,82" stroke="#4a2c14" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        </svg>`,
      owl: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <ellipse cx="60" cy="76" rx="34" ry="34" fill="#8b6b52"/>
          <ellipse cx="60" cy="84" rx="22" ry="20" fill="#ebd6bc"/>
          <polygon points="60,12 45,42 75,42" fill="#f4c46a"/>
          <circle cx="60" cy="12" r="5" fill="#fff6d6"/>
          <circle cx="47" cy="62" r="12" fill="#faf3e0"/><circle cx="73" cy="62" r="12" fill="#faf3e0"/>
          <circle cx="47" cy="62" r="5.5" fill="#1a2036"/><circle cx="73" cy="62" r="5.5" fill="#1a2036"/>
          <polygon points="55,69 65,69 60,78" fill="#e69a35"/>
        </svg>`,
      star: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <polygon points="60,14 73,44 106,47 81,69 89,102 60,84 31,102 39,69 14,47 47,44"
                   fill="#f4c46a" stroke="#fff4cc" stroke-width="2.5"/>
          <circle cx="50" cy="58" r="4" fill="#1b2236"/><circle cx="70" cy="58" r="4" fill="#1b2236"/>
          <circle cx="42" cy="66" r="5" fill="#e67e7e" opacity="0.45"/><circle cx="78" cy="66" r="5" fill="#e67e7e" opacity="0.45"/>
          <path d="M51,69 Q60,78 69,69" stroke="#2c1d06" stroke-width="3" fill="none" stroke-linecap="round"/>
        </svg>`,
      rocket: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <!-- Sparks -->
          <circle cx="60" cy="105" r="7" fill="#ffe7b3"/><circle cx="48" cy="108" r="4" fill="#f4c46a"/><circle cx="72" cy="108" r="4" fill="#f4c46a"/>
          <!-- Rocket Cone -->
          <polygon points="60,14 36,44 84,44" fill="#c03940"/>
          <!-- Rocket Body -->
          <rect x="40" y="44" width="40" height="48" rx="8" fill="#f4c46a"/>
          <rect x="40" y="54" width="40" height="10" fill="#c03940"/>
          <!-- Happy face -->
          <circle cx="52" cy="72" r="3.4" fill="#1b2236"/><circle cx="68" cy="72" r="3.4" fill="#1b2236"/>
          <path d="M53,80 Q60,86 67,80" stroke="#1b2236" stroke-width="2.5" fill="none" stroke-linecap="round"/>
        </svg>`,
      penguin: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <ellipse cx="60" cy="74" rx="33" ry="36" fill="#1c2944"/>
          <ellipse cx="60" cy="82" rx="22" ry="24" fill="#f7f3eb"/>
          <path d="M32,48 Q60,16 88,48 Z" fill="#c03940"/>
          <circle cx="60" cy="24" r="6" fill="#ffe7b3"/>
          <rect x="33" y="84" width="54" height="11" rx="5" fill="#c03940"/>
          <circle cx="50" cy="60" r="3.8" fill="#1b2236"/><circle cx="70" cy="60" r="3.8" fill="#1b2236"/>
          <polygon points="54,67 66,67 60,74" fill="#f4a63a"/>
        </svg>`,
      snowman: `
        <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
          <rect width="120" height="120" fill="#0e1836"/>
          <circle cx="60" cy="96" r="28" fill="#f2f7ff"/>
          <circle cx="60" cy="60" r="23" fill="#ffffff"/>
          <rect x="40" y="34" width="40" height="5" rx="2" fill="#1b243b"/>
          <rect x="46" y="16" width="28" height="20" rx="4" fill="#1b243b"/>
          <rect x="46" y="29" width="28" height="5" fill="#c03940"/>
          <rect x="40" y="77" width="40" height="9" rx="4" fill="#c03940"/>
          <circle cx="52" cy="56" r="3.2" fill="#1b2236"/><circle cx="68" cy="56" r="3.2" fill="#1b2236"/>
          <polygon points="60,60 76,64 60,67" fill="#e87a24"/>
          <path d="M52,69 Q60,74 68,69" stroke="#1b2236" stroke-width="2.2" fill="none" stroke-linecap="round"/>
        </svg>`
    };
    return svgs[id] || svgs.star;
  },

  /**
   * High-craft atmospheric vector media illustrations for Photo & Video example questions
   */
  mediaSVG(key) {
    if (key === 'winter-olympics') {
      return `
        <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="alpSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0f1c3f"/>
              <stop offset="52%" stop-color="#3a335c"/>
              <stop offset="82%" stop-color="#d6855c"/>
              <stop offset="100%" stop-color="#f7c888"/>
            </linearGradient>
            <linearGradient id="iceFloor" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#a8d4f0"/>
              <stop offset="50%" stop-color="#d6eefc"/>
              <stop offset="100%" stop-color="#7faad1"/>
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#alpSky)"/>
          <polygon points="0,280 120,120 230,220 350,95 490,210 620,105 740,185 800,150 800,295 0,295" fill="#1e2d52"/>
          <polygon points="120,120 175,170 140,175 120,148 92,180" fill="#eef4ff" opacity="0.82"/>
          <polygon points="350,95 412,155 372,158 350,128 310,165" fill="#fff2e2" opacity="0.88"/>
          <polygon points="620,105 680,152 642,158 620,132 578,162" fill="#ffe9d1" opacity="0.82"/>
          <g opacity="0.9">
            <circle cx="160" cy="86" r="28" fill="#ffe7b3" opacity="0.22"/><circle cx="160" cy="86" r="8" fill="#fff8e0"/>
            <circle cx="645" cy="82" r="28" fill="#ffe7b3" opacity="0.22"/><circle cx="645" cy="82" r="8" fill="#fff8e0"/>
          </g>
          <rect y="278" width="800" height="172" fill="url(#iceFloor)"/>
          <ellipse cx="420" cy="390" rx="520" ry="75" fill="none" stroke="rgba(255,255,255,0.65)" stroke-width="4"/>
          <ellipse cx="420" cy="405" rx="460" ry="60" fill="none" stroke="rgba(192,57,64,0.45)" stroke-width="5"/>
          <g transform="translate(335, 195)">
            <path d="M-40,152 Q-10,136 22,148 M-25,162 Q10,144 46,154" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity="0.85"/>
            <path d="M58,86 L20,146 L52,152" stroke="#e86a17" stroke-width="18" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <path d="M74,86 L128,142 L152,138" stroke="#c8530b" stroke-width="17" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
            <line x1="8" y1="154" x2="64" y2="156" stroke="#18243d" stroke-width="5" stroke-linecap="round"/>
            <line x1="118" y1="146" x2="170" y2="140" stroke="#18243d" stroke-width="5" stroke-linecap="round"/>
            <path d="M46,84 Q88,42 142,54 Q146,74 102,94 Z" fill="#f37421"/>
            <circle cx="152" cy="54" r="20" fill="#ff7b24"/>
            <ellipse cx="163" cy="54" rx="9" ry="6" fill="#132245"/>
            <path d="M98,64 L44,58" stroke="#d95d12" stroke-width="11" stroke-linecap="round"/>
          </g>
        </svg>`;
    }

    if (key === 'sinterklaas-2026') {
      return `
        <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="sintSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#09122b"/>
              <stop offset="65%" stop-color="#1c2a54"/>
              <stop offset="100%" stop-color="#362847"/>
            </linearGradient>
            <radialGradient id="sintMoon" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stop-color="#fff8dc"/>
              <stop offset="70%" stop-color="#f5cc74"/>
              <stop offset="100%" stop-color="#f4c46a" stop-opacity="0"/>
            </radialGradient>
          </defs>
          <rect width="800" height="450" fill="url(#sintSky)"/>
          <!-- Glowing full moon behind Dutch rooftops -->
          <circle cx="585" cy="135" r="95" fill="url(#sintMoon)" opacity="0.35"/>
          <circle cx="585" cy="135" r="52" fill="#ffe8a8"/>
          <!-- Stars -->
          <circle cx="110" cy="70" r="2.5" fill="#fff"/><circle cx="240" cy="95" r="2" fill="#ffe7b3"/>
          <circle cx="380" cy="60" r="2.8" fill="#ffe7b3"/><circle cx="710" cy="88" r="2.2" fill="#fff"/>
          <!-- Iconic Red Velvet Mitre with Gold Cross Left-Center -->
          <g transform="translate(260, 118)">
            <path d="M80,0 L156,115 L142,200 L18,200 L4,115 Z" fill="#a81d25" stroke="#f4c46a" stroke-width="5"/>
            <rect x="68" y="34" width="24" height="145" rx="4" fill="#f4c46a"/>
            <rect x="26" y="102" width="108" height="22" rx="4" fill="#f4c46a"/>
            <rect x="14" y="186" width="132" height="20" rx="5" fill="#d99a32"/>
          </g>
          <!-- Golden Staff Hook Accent -->
          <path d="M475,335 L475,155 C475,112 528,112 528,150 C528,178 498,184 495,164" fill="none" stroke="#f4c46a" stroke-width="11" stroke-linecap="round"/>
          <!-- Silhouetted Dutch Stepped Rooftops at Bottom -->
          <path d="M0,450 L0,360 L70,320 L140,360 L140,340 L215,295 L290,340 L290,365 L520,365 L580,315 L640,365 L640,345 L720,305 L800,350 L800,450 Z" fill="#080e21"/>
          <rect x="198" y="355" width="18" height="24" rx="2" fill="#ffd27d"/>
          <rect x="226" y="355" width="18" height="24" rx="2" fill="#ffc460"/>
          <rect x="572" y="368" width="16" height="22" rx="2" fill="#ffd27d"/>
          <rect x="708" y="356" width="18" height="24" rx="2" fill="#ffc460"/>
        </svg>`;
    }

    if (key === 'vogel-2026') {
      return `
        <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="meadowSky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#0d1a3a"/>
              <stop offset="55%" stop-color="#283d63"/>
              <stop offset="100%" stop-color="#d49964"/>
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="url(#meadowSky)"/>
          <!-- Soft golden twilight sun/moon glow -->
          <circle cx="560" cy="240" r="115" fill="#ffe2a8" opacity="0.22"/>
          <circle cx="560" cy="240" r="54" fill="#ffdf9e" opacity="0.82"/>
          <!-- Distant Dutch Orchard Trees & Rolling Meadow -->
          <path d="M0,335 Q240,285 520,325 T800,305 L800,450 L0,450 Z" fill="#182b2e"/>
          <path d="M0,375 Q320,345 620,382 T800,365 L800,450 L0,450 Z" fill="#0d1a1f"/>
          <!-- Wooden Fence Post Foreground Left -->
          <rect x="255" y="255" width="44" height="195" rx="6" fill="#2e2118"/>
          <rect x="120" y="310" width="280" height="16" rx="4" fill="#3a291e"/>
          <!-- Mysterious Small Bird Silhouette Perched on Post (no species spoiler!) -->
          <g transform="translate(232, 145)">
            <ellipse cx="45" cy="72" rx="34" ry="44" fill="#181c2c"/>
            <circle cx="45" cy="36" r="26" fill="#1d2236"/>
            <!-- Two glowing golden eyes -->
            <circle cx="35" cy="34" r="6" fill="#ffd86b"/><circle cx="35" cy="34" r="2.6" fill="#0a0e1a"/>
            <circle cx="55" cy="34" r="6" fill="#ffd86b"/><circle cx="55" cy="34" r="2.6" fill="#0a0e1a"/>
            <polygon points="41,42 49,42 45,50" fill="#e69b38"/>
          </g>
          <!-- Warm floating fireflies/twilight dust -->
          <circle cx="170" cy="180" r="3" fill="#ffe7b3" opacity="0.7"/>
          <circle cx="410" cy="145" r="2.5" fill="#ffe7b3" opacity="0.8"/>
          <circle cx="660" cy="160" r="3" fill="#ffe7b3" opacity="0.65"/>
        </svg>`;
    }

    if (key === 'office-books') {
      return `
        <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="lampGlow" cx="68%" cy="34%" r="55%">
              <stop offset="0%" stop-color="#ffe29e" stop-opacity="0.65"/>
              <stop offset="50%" stop-color="#2c355c" stop-opacity="0.82"/>
              <stop offset="100%" stop-color="#0b132b"/>
            </radialGradient>
            <linearGradient id="deskWood" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#5a3822"/>
              <stop offset="100%" stop-color="#2e1b0f"/>
            </linearGradient>
          </defs>
          <rect width="800" height="450" fill="#0d1633"/>
          <rect width="800" height="450" fill="url(#lampGlow)"/>
          <!-- Starry window left -->
          <rect x="70" y="48" width="210" height="230" rx="12" fill="#101e44" stroke="#f4c46a" stroke-width="4" opacity="0.85"/>
          <line x1="175" y1="48" x2="175" y2="278" stroke="#f4c46a" stroke-width="3" opacity="0.7"/>
          <line x1="70" y1="162" x2="280" y2="162" stroke="#f4c46a" stroke-width="3" opacity="0.7"/>
          <circle cx="118" cy="96" r="3" fill="#ffe7b3"/><circle cx="222" cy="112" r="2.5" fill="#fff"/>
          <circle cx="135" cy="205" r="2" fill="#ffe7b3"/><circle cx="240" cy="82" r="2.5" fill="#ffe7b3"/>
          <!-- Warm wooden office desk -->
          <rect y="310" width="800" height="140" fill="url(#deskWood)"/>
          <line x1="0" y1="310" x2="800" y2="310" stroke="#a66c38" stroke-width="3"/>
          <!-- Cozy Stack of Colorful Books -->
          <g transform="translate(150, 215)">
            <rect x="0" y="70" width="220" height="32" rx="5" fill="#9e2a2f" stroke="#f4c46a" stroke-width="1.5"/>
            <rect x="18" y="40" width="195" height="30" rx="5" fill="#1f5444" stroke="#e6dcc8" stroke-width="1.5"/>
            <rect x="8" y="12" width="180" height="28" rx="5" fill="#2b447a" stroke="#f4c46a" stroke-width="1.5"/>
            <line x1="30" y1="86" x2="170" y2="86" stroke="#ffe7b3" stroke-width="2" opacity="0.6"/>
            <line x1="42" y1="55" x2="160" y2="55" stroke="#ffe7b3" stroke-width="2" opacity="0.5"/>
          </g>
          <!-- Steaming Coffee Mug -->
          <g transform="translate(415, 255)">
            <path d="M16,-14 Q10,-28 18,-42 M32,-12 Q26,-26 34,-40" stroke="#faf3e0" stroke-width="2.5" fill="none" opacity="0.55" stroke-linecap="round"/>
            <rect x="0" y="0" width="52" height="60" rx="8" fill="#faf3e0"/>
            <path d="M52,14 Q70,14 70,30 Q70,46 52,46" fill="none" stroke="#faf3e0" stroke-width="6"/>
            <rect x="6" y="8" width="40" height="8" rx="4" fill="#6b3e26"/>
          </g>
          <!-- Warm Brass Desk Lamp -->
          <g transform="translate(555, 130)">
            <ellipse cx="62" cy="185" rx="46" ry="11" fill="#b87e28"/>
            <path d="M62,182 L88,92 L36,46" stroke="#d49435" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
            <path d="M6,56 Q34,14 68,54 Z" fill="#f4c46a" stroke="#fff0c2" stroke-width="2"/>
            <ellipse cx="36" cy="56" rx="22" ry="6" fill="#fff6d6"/>
          </g>
        </svg>`;
    }

    // Festive Golden New Year's Eve Concert Stage
    return `
      <svg viewBox="0 0 800 450" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="stageWarm" cx="50%" cy="40%" r="65%">
            <stop offset="0%" stop-color="#f5ba5b" stop-opacity="0.52"/>
            <stop offset="55%" stop-color="#221b3d" stop-opacity="0.85"/>
            <stop offset="100%" stop-color="#090e22"/>
          </radialGradient>
        </defs>
        <rect width="800" height="450" fill="#0b1128"/>
        <rect width="800" height="450" fill="url(#stageWarm)"/>
        ${[140, 400, 660].map(cx => `
          <g>
            <path d="M${cx - 65},310 L${cx - 65},120 A65,65 0 0 1 ${cx + 65},120 L${cx + 65},310 Z" fill="#101f42" stroke="#f4c46a" stroke-width="3" opacity="0.82"/>
            <circle cx="${cx - 22}" cy="115" r="3" fill="#ffe7b3"/>
            <circle cx="${cx + 18}" cy="145" r="2.5" fill="#fff"/>
            <circle cx="${cx - 10}" cy="195" r="2" fill="#ffe7b3"/>
          </g>
        `).join('')}
        ${[[100,80,18],[240,65,12],[340,95,16],[490,70,20],[610,90,14],[710,75,18],[280,160,11],[540,150,14]].map(([x,y,r]) => `
          <circle cx="${x}" cy="${y}" r="${r}" fill="#ffd782" opacity="0.3"/>
        `).join('')}
        <rect y="315" width="800" height="135" fill="#161124"/>
        <ellipse cx="400" cy="340" rx="280" ry="38" fill="rgba(244,196,106,0.2)"/>
        <g transform="translate(382, 165)">
          <rect x="14" y="68" width="8" height="130" fill="#d49435"/>
          <ellipse cx="18" cy="198" rx="34" ry="8" fill="#8a5a19"/>
          <rect x="2" y="10" width="32" height="52" rx="16" fill="#f4c46a" stroke="#fff0c2" stroke-width="2"/>
          <line x1="6" y1="24" x2="30" y2="24" stroke="#5e3d0d" stroke-width="2"/>
          <line x1="6" y1="34" x2="30" y2="34" stroke="#5e3d0d" stroke-width="2"/>
          <line x1="6" y1="44" x2="30" y2="44" stroke="#5e3d0d" stroke-width="2"/>
        </g>
        <path d="M70,340 L70,255 Q150,245 205,285 L245,285 L245,340 Z" fill="#090b14"/>
        <rect x="85" y="340" width="10" height="44" fill="#090b14"/>
        <rect x="220" y="340" width="10" height="44" fill="#090b14"/>
      </svg>`;
  },

  /**
   * Real camera-scannable QR Code SVG pointing to the Player join URL
   */
  qrCodeSVG(text = 'NY2027') {
    if (typeof window.qrcode === 'function') {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(String(text));
        qr.make();
        const count = qr.getModuleCount();
        const pad = 2;
        const viewSize = (count + pad * 2) * 10;
        let rects = '';
        for (let r = 0; r < count; r++) {
          for (let c = 0; c < count; c++) {
            if (qr.isDark(r, c)) {
              rects += `<rect x="${(c + pad) * 10}" y="${(r + pad) * 10}" width="10.2" height="10.2" rx="1.6" fill="#0d1730"/>`;
            }
          }
        }
        return `<svg viewBox="0 0 ${viewSize} ${viewSize}" xmlns="http://www.w3.org/2000/svg"><rect width="${viewSize}" height="${viewSize}" fill="#faf3e0"/>${rects}</svg>`;
      } catch (_) {}
    }

    const size = 21;
    let seed = 0;
    for (let i = 0; i < text.length; i++) seed = (seed * 31 + text.charCodeAt(i)) >>> 0;
    const isFinder = (r, c) => {
      const inTL = r < 7 && c < 7;
      const inTR = r < 7 && c >= size - 7;
      const inBL = r >= size - 7 && c < 7;
      if (!(inTL || inTR || inBL)) return null;
      const lr = r < 7 ? r : r - (size - 7);
      const lc = c < 7 ? c : c - (size - 7);
      return (lr === 0 || lr === 6 || lc === 0 || lc === 6 || (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4));
    };

    let rects = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        const f = isFinder(r, c);
        let filled = f !== null ? f : ((r < 8 && c < 8) || (r < 8 && c >= size - 8) || (r >= size - 8 && c < 8)) ? false : (((seed = (seed * 1664525 + 1013904223) >>> 0) >>> 24) & 1) === 1;
        if (filled) rects += `<rect x="${c * 10 + 5}" y="${r * 10 + 5}" width="9" height="9" rx="2" fill="#0d1730"/>`;
      }
    }
    return `<svg viewBox="0 0 220 220" xmlns="http://www.w3.org/2000/svg"><rect width="220" height="220" fill="#faf3e0"/>${rects}</svg>`;
  }
};
