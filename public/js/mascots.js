'use strict';
/* Five animated neo-tribal / sigil mascots. All share CSS classes from style.css. */

const XM_MASCOTS = {
  /* 1. Сигіль-Кіт (класичний неотрайбал) */
  cat: {
    name: 'Сигіль-Кіт',
    svg: `
      <defs><g id="xm-half">
        <path class="m-blade" d="M172 66C128 26 66 28 40 72c-16 28-6 60 22 62-16-16-14-40 4-56 26-22 66-18 98 10Z"/>
        <path class="m-blade" d="M40 72 12 50l18 42Z"/>
        <path class="m-blade" d="M66 78 42 34l34 34Z"/>
        <path class="m-blade" d="M40 96 8 104l30 16Z"/>
        <path class="m-blade" d="M162 112c-44-24-88-8-100 36-8 30 8 56 34 60-22-18-22-44-8-64 18-24 50-26 78-10Z"/>
        <path class="m-blade" d="M62 148 26 142l30 26Z"/>
        <path class="m-blade" d="M62 190 34 226l40-20Z"/>
        <path class="m-blade" d="M96 208c-24 32-14 80 22 104-14-30-12-60 10-80Z"/>
        <path class="m-blade" d="M82 288 58 320l46-14Z"/>
        <path class="m-filigree" d="M150 76c-46-32-96-14-98 28-2 22 12 34 26 30"/>
        <path class="m-filigree" d="M118 232c-30 18-40 50-24 76"/>
        <path class="m-blade" d="M118 104 96 44l46 42-22 30Z"/>
        <path class="m-blade" d="M106 156 62 144l36 32Z"/>
        <path class="m-blade" d="M104 132c22-8 44 2 58 14-22-6-40-6-58 2Z"/>
        <path class="m-eye" d="M116 146 156 158 138 172 110 160Z"/>
        <path class="m-blade" d="M100 190 56 196l40 8Z"/>
      </g></defs>
      <g class="m-tendrils"><use href="#xm-half"/><use href="#xm-half" transform="translate(360,0) scale(-1,1)"/></g>
      <path class="m-blade m-crown" d="M180 8 194 70 180 58 166 70Z"/>
      <path class="m-blade m-chin" d="M180 256v70l-12-44h24Z"/>
      <path class="m-mask" d="M180 84 226 106 238 158 220 214 180 256 140 214 122 158 134 106Z"/>
      <path class="m-blade" d="M180 100 192 126 180 120 168 126Z"/>
      <path class="m-blade" d="M180 176 190 196 170 196Z"/>
      <path class="m-mouth" d="M154 212 166 226 180 216 194 226 206 212"/>
      <path class="m-filigree" d="M180 60v22M180 264v26M180 118v44"/>
      <circle class="m-dot" cx="180" cy="42" r="3"/><circle class="m-dot" cx="180" cy="314" r="3"/>`
  },

  /* 2. Кривавий Клык (череп із іклами та шипами) */
  fang: {
    name: 'Кривавий Клык',
    svg: `
      <defs><g id="xm-half">
        <path class="m-blade" d="M174 54 132 24 144 72 96 48 122 96 68 92 112 128 62 152 118 164 88 214 142 190 132 244 168 202Z"/>
        <path class="m-blade" d="M96 48 62 18 82 66Z"/>
        <path class="m-blade" d="M62 152 20 140 52 178Z"/>
        <path class="m-blade" d="M88 214 48 248 108 234Z"/>
        <path class="m-filigree" d="M164 66c-48-8-84 24-78 62 4 26 24 40 42 40"/>
        <path class="m-filigree" d="M68 232c22-12 34-36 30-62"/>
        <path class="m-blade" d="M112 134 156 148 136 174 100 158Z"/>
        <path class="m-eye" d="M120 142 152 152 138 166 110 154Z"/>
        <path class="m-blade" d="M118 212 144 226 136 296 126 238 108 274Z"/>
        <path class="m-blade" d="M148 232 164 240 158 286Z"/>
      </g></defs>
      <g class="m-tendrils"><use href="#xm-half"/><use href="#xm-half" transform="translate(360,0) scale(-1,1)"/></g>
      <path class="m-blade m-crown" d="M180 10 196 84 180 70 164 84Z"/>
      <path class="m-blade m-chin" d="M180 220 198 314 180 286 162 314Z"/>
      <path class="m-mask" d="M180 74 232 104 240 168 212 224 180 256 148 224 120 168 128 104Z"/>
      <path class="m-blade" d="M180 100 194 140 180 132 166 140Z"/>
      <path class="m-blade" d="M180 166 190 190 170 190Z"/>
      <path class="m-mouth" d="M152 216 166 232 180 218 194 232 208 216"/>
      <circle class="m-dot" cx="180" cy="48" r="4"/><circle class="m-dot" cx="180" cy="300" r="4"/>`
  },

  /* 3. Попільний Вовк (гострі вуха, грива, морда) */
  wolf: {
    name: 'Попільний Вовк',
    svg: `
      <defs><g id="xm-half">
        <path class="m-blade" d="M164 88 120 18 132 92 76 52 110 116 48 112 96 154 42 194 106 192 76 250 132 218 122 280 164 232Z"/>
        <path class="m-blade" d="M76 52 42 24 60 76Z"/>
        <path class="m-blade" d="M48 112 10 96 42 136Z"/>
        <path class="m-blade" d="M42 194 6 210 52 218Z"/>
        <path class="m-filigree" d="M152 84c-36-32-74-10-72 30 2 28 22 44 44 46"/>
        <path class="m-blade" d="M112 148 156 160 134 174 106 162Z"/>
        <path class="m-eye" d="M118 150 154 160 138 170 110 158Z"/>
        <path class="m-blade" d="M100 190 62 178 96 206Z"/>
        <path class="m-blade" d="M120 224 136 244 130 282 116 248Z"/>
        <path class="m-filigree" d="M96 234c-36 20-46 56-28 80"/>
      </g></defs>
      <g class="m-tendrils"><use href="#xm-half"/><use href="#xm-half" transform="translate(360,0) scale(-1,1)"/></g>
      <path class="m-blade m-crown" d="M180 36 194 98 180 86 166 98Z"/>
      <path class="m-blade m-chin" d="M180 250 196 316 180 296 164 316Z"/>
      <path class="m-mask" d="M180 80 224 106 234 158 212 206 180 258 148 206 126 158 136 106Z"/>
      <path class="m-blade" d="M180 176 192 200 168 200Z"/>
      <path class="m-mouth" d="M146 214 162 228 180 218 198 228 214 214"/>
      <path class="m-filigree" d="M180 118v40M180 264v30"/>
      <circle class="m-dot" cx="180" cy="58" r="3"/>`
  },

  /* 4. Око Безодні (щупальця, роги, центральне око) */
  eye: {
    name: 'Око Безодні',
    svg: `
      <defs><g id="xm-half">
        <path class="m-blade" d="M172 68C126 16 54 26 34 82c-14 40 8 74 40 72-20-18-18-48 2-64 26-22 66-16 96 14Z"/>
        <path class="m-blade" d="M34 82 10 56 22 104Z"/>
        <path class="m-blade" d="M158 108c-52-16-104 8-110 58-4 36 22 66 56 64-26-14-32-42-16-66 18-28 50-34 80-20Z"/>
        <path class="m-blade" d="M48 166 12 180 50 194Z"/>
        <path class="m-filigree" d="M150 90c-54-26-108 4-106 52 2 34 28 56 58 54"/>
        <path class="m-filigree" d="M96 232c-34 24-38 62-14 84"/>
        <path class="m-blade" d="M74 230 42 276 92 256Z"/>
        <path class="m-blade" d="M100 254 84 316 126 268Z"/>
        <path class="m-blade" d="M112 152 156 168 134 182 104 166Z"/>
        <path class="m-eye" d="M116 156 154 168 138 178 110 164Z"/>
      </g></defs>
      <g class="m-tendrils"><use href="#xm-half"/><use href="#xm-half" transform="translate(360,0) scale(-1,1)"/></g>
      <path class="m-blade m-crown" d="M180 6 192 70 180 56 168 70Z"/>
      <path class="m-blade m-chin" d="M180 244 196 318 180 300 164 318Z"/>
      <path class="m-mask" d="M180 92 244 166 180 240 116 166Z"/>
      <path class="m-eye" d="M180 130 214 166 180 202 146 166Z"/>
      <path class="m-blade" d="M180 150a16 16 0 1 1 0 32 16 16 0 0 1 0-32Z" style="fill:var(--mascot-ink)"/>
      <circle class="m-dot" cx="180" cy="44" r="4"/><circle class="m-dot" cx="180" cy="308" r="4"/>`
  },

  /* 5. Піксель-Сигіль (ретро / кібер кубічний моб) */
  pixel: {
    name: 'Піксель-Сигіль',
    svg: `
      <defs><g id="xm-half">
        <rect class="m-blade" x="64" y="52" width="30" height="30"/>
        <rect class="m-blade" x="94" y="32" width="36" height="36"/>
        <rect class="m-blade" x="130" y="52" width="34" height="30"/>
        <rect class="m-blade" x="34" y="82" width="30" height="60"/>
        <rect class="m-blade" x="64" y="142" width="30" height="30"/>
        <rect class="m-blade" x="94" y="172" width="36" height="46"/>
        <rect class="m-blade" x="34" y="218" width="30" height="30"/>
        <rect class="m-blade" x="64" y="248" width="30" height="30"/>
        <rect class="m-filigree" x="18" y="112" width="16" height="12" style="fill:var(--mascot-ink);stroke:none"/>
        <rect class="m-filigree" x="18" y="192" width="16" height="12" style="fill:var(--mascot-ink);stroke:none"/>
        <rect class="m-eye" x="114" y="130" width="34" height="18"/>
        <rect class="m-blade" x="130" y="218" width="34" height="30"/>
        <rect class="m-blade" x="130" y="248" width="34" height="30"/>
      </g></defs>
      <g class="m-tendrils"><use href="#xm-half"/><use href="#xm-half" transform="translate(360,0) scale(-1,1)"/></g>
      <rect class="m-blade m-crown" x="164" y="8" width="32" height="44"/>
      <rect class="m-blade m-chin" x="164" y="278" width="32" height="42"/>
      <rect class="m-mask" x="122" y="72" width="116" height="152" style="fill:none;stroke-width:4"/>
      <rect class="m-eye" x="132" y="130" width="34" height="18"/>
      <rect class="m-blade" x="166" y="176" width="28" height="14"/>
      <rect class="m-dot" x="176" y="24" width="8" height="8" style="fill:var(--mascot-eye)"/>
      <rect class="m-dot" x="176" y="312" width="8" height="8" style="fill:var(--mascot-eye)"/>`
  }
};
