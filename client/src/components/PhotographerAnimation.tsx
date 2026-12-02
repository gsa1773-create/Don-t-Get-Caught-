import React from 'react';

/**
 * 스마트폰을 들고 역동적이고 다양한 포즈(웅크려 찍기, 점프하며 찍기, 앉아서 찍기)로
 * 사진을 촬영하는 여학생 캐릭터의 루프 SVG + CSS 키프레임 애니메이션
 */
export const PhotographerAnimation: React.FC = () => {
  return (
    <div className="relative flex flex-col items-center justify-center select-none">
      {/* 배경 네온 글로우 */}
      <div className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-tr from-rose-500/25 via-amber-400/20 to-sky-400/25 blur-3xl scale-110" />

      <svg
        viewBox="0 0 400 340"
        className="relative w-[340px] h-[290px] sm:w-[400px] sm:h-[340px] drop-shadow-[0_14px_30px_rgba(0,0,0,0.45)]"
        role="img"
        aria-label="역동적인 포즈로 스마트폰 촬영을 하는 여학생 애니메이션"
      >
        <defs>
          <radialGradient id="stageGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.28" />
            <stop offset="60%" stopColor="#fb7185" stopOpacity="0.1" />
            <stop offset="100%" stopColor="#0f172a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="hairGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#312e81" />
            <stop offset="100%" stopColor="#1e1b4b" />
          </linearGradient>
          <linearGradient id="skirtGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
          <linearGradient id="phoneGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0284c7" />
          </linearGradient>
        </defs>

        {/* 배경 스포트라이트 & 만화 집중선 */}
        <circle cx="200" cy="175" r="148" fill="url(#stageGlow)" />
        <g className="speedlines-motion" stroke="#f8fafc" strokeLinecap="round" opacity="0.5">
          <line x1="200" y1="22" x2="200" y2="54" strokeWidth="3" stroke="#fde047" />
          <line x1="312" y1="62" x2="288" y2="86" strokeWidth="3" stroke="#fb7185" />
          <line x1="354" y1="168" x2="322" y2="168" strokeWidth="3" stroke="#38bdf8" />
          <line x1="318" y1="262" x2="292" y2="242" strokeWidth="2.5" stroke="#fde047" />
          <line x1="88" y1="62" x2="112" y2="86" strokeWidth="3" stroke="#38bdf8" />
          <line x1="46" y1="168" x2="78" y2="168" strokeWidth="3" stroke="#fb7185" />
          <line x1="82" y1="262" x2="108" y2="242" strokeWidth="2.5" stroke="#fde047" />
        </g>

        {/* 뷰파인더 코너 브래킷 */}
        <g stroke="#38bdf8" strokeWidth="3" fill="none" opacity="0.55">
          <path d="M 48 52 L 48 34 L 68 34" />
          <path d="M 352 52 L 352 34 L 332 34" />
          <path d="M 48 292 L 48 310 L 68 310" />
          <path d="M 352 292 L 352 310 L 332 310" />
        </g>

        {/* 바닥 그림자 */}
        <ellipse
          cx="200"
          cy="308"
          rx="86"
          ry="13"
          fill="#020617"
          className="shadow-motion"
        />

        {/* ============================================================
            포즈 1: 웅크려 로우앵글로 찍기 (Crouch / Squat Shot)
           ============================================================ */}
        <g className="pose-slot-1">
          <g className="pose-crouch-motion">
            {/* 포니테일 뒤로 휘날림 */}
            <path
              d="M 164 134 C 122 118, 102 152, 118 182 C 132 170, 145 162, 166 154 Z"
              fill="url(#hairGrad)"
            />
            {/* 리본 머리끈 */}
            <circle cx="163" cy="142" r="7" fill="#fb7185" />

            {/* 뒷다리 (무릎 굽힘) */}
            <path
              d="M 176 232 L 138 258 L 154 294"
              stroke="#fed7aa"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            {/* 뒷발 양말 & 운동화 */}
            <path
              d="M 149 282 L 156 296"
              stroke="#ffffff"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <ellipse cx="165" cy="298" rx="19" ry="9" fill="#f43f5e" />
            <path d="M 150 301 L 181 301" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />

            {/* 앞다리 (깊게 웅크린 스쿼트 자세) */}
            <path
              d="M 206 230 L 236 254 L 222 295"
              stroke="#ffedd5"
              strokeWidth="17"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 226 280 L 222 296"
              stroke="#ffffff"
              strokeWidth="15"
              strokeLinecap="round"
            />
            <ellipse cx="232" cy="299" rx="20" ry="9" fill="#f43f5e" />
            <path d="M 216 302 L 249 302" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />

            {/* 플리츠 스커트 */}
            <path
              d="M 166 205 L 222 204 L 236 244 Q 196 252 152 240 Z"
              fill="url(#skirtGrad)"
            />
            <path d="M 180 206 L 175 243 M 198 206 L 198 246 M 214 206 L 221 243" stroke="#1e40af" strokeWidth="2.5" opacity="0.6" />

            {/* 상체 (앞으로 역동적으로 숙임 - 교복 블라우스 & 세일러 카라) */}
            <path
              d="M 172 162 L 222 166 L 218 210 L 166 208 Z"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            <path d="M 176 162 L 222 166 L 204 190 L 182 184 Z" fill="#1d4ed8" />
            {/* 빨간 스카프 리본 */}
            <path d="M 196 178 L 212 192 L 198 200 L 188 188 Z" fill="#f43f5e" />

            {/* 머리 & 얼굴 */}
            <circle cx="195" cy="136" r="31" fill="#ffedd5" />
            {/* 앞머리 & 단발 윤곽 */}
            <path
              d="M 163 136 C 163 102, 224 98, 227 132 C 218 122, 206 119, 194 123 C 184 118, 173 123, 163 136 Z"
              fill="url(#hairGrad)"
            />
            {/* 윙크하며 집중하는 표정 */}
            <circle cx="208" cy="139" r="3.6" fill="#1e1b4b" />
            <circle cx="209.2" cy="137.8" r="1.2" fill="#ffffff" />
            <path d="M 186 139 Q 192 135 198 139" stroke="#1e1b4b" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <circle cx="215" cy="147" r="4" fill="#fda4af" opacity="0.7" />
            <path d="M 198 151 Q 204 156 210 151" stroke="#be123c" strokeWidth="2.5" fill="none" strokeLinecap="round" />

            {/* 양팔 앞으로 뻗어 스마트폰 잡기 */}
            <path
              d="M 182 178 L 226 186 L 264 176"
              stroke="#ffffff"
              strokeWidth="14"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 218 176 L 244 192 L 268 182"
              stroke="#ffedd5"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />

            {/* 손에 든 스마트폰 (로우 앵글 위로 살짝 기울임) */}
            <g transform="translate(260, 152) rotate(-14)">
              <rect x="0" y="0" width="22" height="40" rx="5" fill="#0f172a" stroke="#38bdf8" strokeWidth="2.5" />
              <rect x="3" y="4" width="16" height="32" rx="3" fill="url(#phoneGrad)" opacity="0.85" />
              <circle cx="17" cy="9" r="3" fill="#fde047" />
            </g>

            {/* 플래시 번쩍임 */}
            <g className="camera-flash-burst" transform="translate(292, 154)">
              <polygon
                points="0,-24 6,-6 24,0 6,6 0,24 -6,6 -24,0 -6,-6"
                fill="#fef08a"
              />
              <circle cx="0" cy="0" r="8" fill="#ffffff" />
            </g>

            {/* 포즈 배지 */}
            <g transform="translate(264, 245)">
              <rect x="0" y="0" width="96" height="26" rx="13" fill="#f43f5e" />
              <text x="48" y="17" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800">
                웅크려 찰칵!
              </text>
            </g>
          </g>
        </g>

        {/* ============================================================
            포즈 2: 공중 점프하며 찍기 (Dynamic Jump Shot)
           ============================================================ */}
        <g className="pose-slot-2">
          <g className="pose-jump-motion">
            {/* 공중 점프 궤적선 */}
            <path d="M 150 250 Q 156 270 144 286" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" fill="none" strokeDasharray="5 6" />
            <path d="M 248 242 Q 254 264 242 282" stroke="#fde047" strokeWidth="3.5" strokeLinecap="round" fill="none" strokeDasharray="5 6" />

            {/* 휘날리는 포니테일 */}
            <path
              d="M 170 92 C 120 72, 94 102, 108 134 C 128 124, 146 118, 172 114 Z"
              fill="url(#hairGrad)"
            />
            <circle cx="168" cy="100" r="7" fill="#fb7185" />

            {/* 공중에서 접은 두 다리 */}
            <path
              d="M 184 196 L 146 218 L 166 248"
              stroke="#fed7aa"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <ellipse cx="174" cy="252" rx="18" ry="9" transform="rotate(24 174 252)" fill="#f43f5e" />

            <path
              d="M 212 194 L 250 210 L 234 246"
              stroke="#ffedd5"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <ellipse cx="228" cy="252" rx="18" ry="9" transform="rotate(-22 228 252)" fill="#f43f5e" />

            {/* 펄럭이는 스커트 */}
            <path
              d="M 172 164 L 224 162 L 246 200 Q 198 212 148 198 Z"
              fill="url(#skirtGrad)"
            />

            {/* 상체 (공중에서 역동적으로 기울어짐) */}
            <path
              d="M 176 120 L 224 122 L 222 168 L 174 166 Z"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            <path d="M 178 120 L 224 122 L 204 146 L 184 142 Z" fill="#1d4ed8" />
            <path d="M 198 136 L 216 148 L 202 158 L 190 144 Z" fill="#f43f5e" />

            {/* 머리 & 신난 표정 */}
            <circle cx="200" cy="96" r="30" fill="#ffedd5" />
            <path
              d="M 169 96 C 170 62, 228 60, 231 94 C 220 84, 208 82, 198 85 C 188 80, 178 85, 169 96 Z"
              fill="url(#hairGrad)"
            />
            {/* 반짝이는 두 눈 */}
            <circle cx="192" cy="98" r="3.6" fill="#1e1b4b" />
            <circle cx="212" cy="98" r="3.6" fill="#1e1b4b" />
            <circle cx="193.2" cy="96.8" r="1.3" fill="#ffffff" />
            <circle cx="213.2" cy="96.8" r="1.3" fill="#ffffff" />
            <circle cx="184" cy="105" r="4" fill="#fda4af" opacity="0.7" />
            <circle cx="220" cy="105" r="4" fill="#fda4af" opacity="0.7" />
            <path d="M 196 108 Q 202 117 208 108 Z" fill="#f43f5e" />

            {/* 왼팔은 균형 잡기, 오른팔은 스마트폰 높이/아래로 겨누기 */}
            <path
              d="M 178 134 L 140 116 L 126 102"
              stroke="#ffffff"
              strokeWidth="13"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <circle cx="124" cy="100" r="7" fill="#ffedd5" />

            <path
              d="M 222 134 L 262 126 L 284 144"
              stroke="#ffffff"
              strokeWidth="13"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />

            {/* 공중에서 아래를 향해 겨눈 스마트폰 */}
            <g transform="translate(278, 128) rotate(26)">
              <rect x="0" y="0" width="22" height="40" rx="5" fill="#0f172a" stroke="#fde047" strokeWidth="2.5" />
              <rect x="3" y="4" width="16" height="32" rx="3" fill="url(#phoneGrad)" />
              <circle cx="16" cy="9" r="3" fill="#fef08a" />
            </g>

            {/* 플래시 번쩍임 */}
            <g className="camera-flash-burst" transform="translate(306, 152)">
              <polygon
                points="0,-26 7,-7 26,0 7,7 0,26 -7,7 -26,0 -7,-7"
                fill="#fef08a"
              />
              <circle cx="0" cy="0" r="9" fill="#ffffff" />
            </g>

            {/* 포즈 배지 */}
            <g transform="translate(262, 66)">
              <rect x="0" y="0" width="96" height="26" rx="13" fill="#0284c7" />
              <text x="48" y="17" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800">
                점프 찰칵!
              </text>
            </g>
          </g>
        </g>

        {/* ============================================================
            포즈 3: 앉아서 비스듬히 줌인 찍기 (Seated Action Shot)
           ============================================================ */}
        <g className="pose-slot-3">
          <g className="pose-sit-motion">
            {/* 포니테일 */}
            <path
              d="M 224 146 C 266 132, 286 164, 270 194 C 254 182, 240 174, 222 164 Z"
              fill="url(#hairGrad)"
            />
            <circle cx="225" cy="154" r="7" fill="#fb7185" />

            {/* 바닥에 앉은 다리 자세 */}
            <path
              d="M 204 252 L 246 276 L 216 296"
              stroke="#fed7aa"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 186 254 L 146 274 L 166 298"
              stroke="#ffedd5"
              strokeWidth="16"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <ellipse cx="164" cy="300" rx="19" ry="9" fill="#f43f5e" />
            <ellipse cx="212" cy="298" rx="19" ry="9" fill="#f43f5e" />

            {/* 스커트 */}
            <path
              d="M 172 224 L 222 224 L 240 264 Q 196 274 154 264 Z"
              fill="url(#skirtGrad)"
            />

            {/* 상체 (옆으로 살짝 기울임) */}
            <path
              d="M 172 176 L 220 174 L 222 228 L 172 228 Z"
              fill="#ffffff"
              stroke="#e2e8f0"
              strokeWidth="2"
            />
            <path d="M 172 176 L 220 174 L 200 200 L 180 198 Z" fill="#1d4ed8" />
            <path d="M 192 192 L 206 206 L 194 214 L 184 202 Z" fill="#f43f5e" />

            {/* 머리 (살짝 갸웃) */}
            <circle cx="192" cy="148" r="31" fill="#ffedd5" />
            <path
              d="M 160 148 C 162 114, 222 112, 224 146 C 212 135, 200 132, 190 136 C 180 132, 170 136, 160 148 Z"
              fill="url(#hairGrad)"
            />
            {/* 왼쪽을 보며 집중 촬영 표정 */}
            <circle cx="180" cy="151" r="3.6" fill="#1e1b4b" />
            <circle cx="179" cy="149.8" r="1.2" fill="#ffffff" />
            <path d="M 194 151 Q 200 147 206 151" stroke="#1e1b4b" strokeWidth="2.8" fill="none" strokeLinecap="round" />
            <circle cx="173" cy="159" r="4" fill="#fda4af" opacity="0.7" />
            <path d="M 184 164 Q 190 169 196 164" stroke="#be123c" strokeWidth="2.5" fill="none" strokeLinecap="round" />

            {/* 양손으로 왼쪽으로 스마트폰 겨누기 */}
            <path
              d="M 176 190 L 138 192 L 116 178"
              stroke="#ffffff"
              strokeWidth="13"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
            <path
              d="M 206 192 L 154 202 L 122 186"
              stroke="#ffedd5"
              strokeWidth="12"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />

            {/* 가로/기울여 잡은 스마트폰 */}
            <g transform="translate(92, 162) rotate(12)">
              <rect x="0" y="0" width="38" height="22" rx="5" fill="#0f172a" stroke="#34d399" strokeWidth="2.5" />
              <rect x="4" y="3" width="30" height="16" rx="3" fill="url(#phoneGrad)" />
              <circle cx="9" cy="8" r="3" fill="#fde047" />
            </g>

            {/* 플래시 번쩍임 */}
            <g className="camera-flash-burst" transform="translate(86, 164)">
              <polygon
                points="0,-24 6,-6 24,0 6,6 0,24 -6,6 -24,0 -6,-6"
                fill="#fef08a"
              />
              <circle cx="0" cy="0" r="8" fill="#ffffff" />
            </g>

            {/* 포즈 배지 */}
            <g transform="translate(44, 240)">
              <rect x="0" y="0" width="98" height="26" rx="13" fill="#10b981" />
              <text x="49" y="17" textAnchor="middle" fill="#fff" fontSize="12" fontWeight="800">
                앉아서 찰칵!
              </text>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};
