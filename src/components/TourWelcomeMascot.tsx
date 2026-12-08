import { useId } from "react";

interface TourWelcomeMascotProps {
  className?: string;
}

/**
 * Expressive animated cartoon cloud mascot giving a welcoming double thumbs-up,
 * styled like an unconventional rubber-hose / animated sticker greeting.
 */
export default function TourWelcomeMascot({ className = "w-52 h-36" }: TourWelcomeMascotProps) {
  const uid = useId().replace(/:/g, "");
  const haloId = `wb-mascot-halo-${uid}`;
  const bodyGradId = `wb-mascot-body-${uid}`;
  const leftEyeClipId = `wb-mascot-eye-l-${uid}`;
  const rightEyeClipId = `wb-mascot-eye-r-${uid}`;

  return (
    <div
      className={`relative flex items-center justify-center select-none pointer-events-none ${className}`}
      aria-hidden="true"
    >
      <style>{`
        @keyframes wbMascotPopIn {
          0% {
            transform: scale(0.45) translateY(18px) rotate(-7deg);
            opacity: 0;
          }
          58% {
            transform: scale(1.07) translateY(-5px) rotate(2.5deg);
            opacity: 1;
          }
          80% {
            transform: scale(0.97) translateY(2px) rotate(-1deg);
            opacity: 1;
          }
          100% {
            transform: scale(1) translateY(0) rotate(0deg);
            opacity: 1;
          }
        }

        @keyframes wbMascotFloat {
          0%, 100% {
            transform: translateY(0px) rotate(0deg) scale(1, 1);
          }
          18% {
            transform: translateY(-7px) rotate(-2.2deg) scale(1.02, 0.985);
          }
          36% {
            transform: translateY(2px) rotate(1.4deg) scale(0.985, 1.018);
          }
          58% {
            transform: translateY(-6px) rotate(2.4deg) scale(1.018, 0.988);
          }
          78% {
            transform: translateY(2px) rotate(-1.2deg) scale(0.99, 1.012);
          }
        }

        @keyframes wbMascotHandLeft {
          0%, 100% {
            transform: rotate(0deg) translate(0px, 0px) scale(1);
          }
          16% {
            transform: rotate(11deg) translate(-2px, -6px) scale(1.055);
          }
          32% {
            transform: rotate(-5deg) translate(1px, 3px) scale(0.97);
          }
          48% {
            transform: rotate(8deg) translate(-1px, -4px) scale(1.035);
          }
          66% {
            transform: rotate(-3deg) translate(1px, 2px) scale(0.985);
          }
          82% {
            transform: rotate(4deg) translate(0px, -2px) scale(1.015);
          }
        }

        @keyframes wbMascotHandRight {
          0%, 100% {
            transform: rotate(0deg) translate(0px, 0px) scale(1);
          }
          14% {
            transform: rotate(5deg) translate(-1px, 2px) scale(0.98);
          }
          32% {
            transform: rotate(-12deg) translate(2px, -6px) scale(1.055);
          }
          48% {
            transform: rotate(5deg) translate(-1px, 3px) scale(0.975);
          }
          66% {
            transform: rotate(-9deg) translate(2px, -4px) scale(1.04);
          }
          84% {
            transform: rotate(3deg) translate(0px, 1px) scale(0.99);
          }
        }

        @keyframes wbMascotBlink {
          0%, 14%, 38%, 73%, 86%, 100% {
            transform: translateY(0px);
          }
          22%, 32% {
            transform: translateY(-2.4px);
          }
          78%, 81% {
            transform: translateY(24px);
          }
        }

        @keyframes wbMascotPupils {
          0%, 100% {
            transform: translate(0px, 0px);
          }
          20%, 34% {
            transform: translate(-1.8px, -1.2px);
          }
          52%, 66% {
            transform: translate(2.1px, 0.4px);
          }
          84% {
            transform: translate(0px, -0.5px);
          }
        }

        @keyframes wbMascotBrows {
          0%, 100% {
            transform: translateY(0px);
          }
          18%, 34% {
            transform: translateY(-2.6px);
          }
          54%, 66% {
            transform: translateY(-1.8px);
          }
        }

        @keyframes wbMascotSmile {
          0%, 100% {
            transform: scale(1, 1);
          }
          18%, 34% {
            transform: scale(1.08, 1.14);
          }
          58% {
            transform: scale(1.06, 1.1);
          }
        }

        @keyframes wbMascotPopLeft {
          0%, 8%, 34%, 100% {
            opacity: 0;
            transform: scale(0.45) translate(6px, 8px);
          }
          16% {
            opacity: 1;
            transform: scale(1.08) translate(-1px, -2px);
          }
          26% {
            opacity: 0.85;
            transform: scale(1.0) translate(-2px, -3px);
          }
        }

        @keyframes wbMascotPopRight {
          0%, 22%, 50%, 100% {
            opacity: 0;
            transform: scale(0.45) translate(-6px, 8px);
          }
          32% {
            opacity: 1;
            transform: scale(1.08) translate(2px, -2px);
          }
          42% {
            opacity: 0.85;
            transform: scale(1.0) translate(3px, -3px);
          }
        }

        .wb-mascot-stage {
          animation: wbMascotPopIn 0.58s cubic-bezier(0.22, 1, 0.36, 1) both;
          transform-origin: center center;
        }

        .wb-mascot-body {
          animation: wbMascotFloat 3.2s ease-in-out infinite;
          transform-box: view-box;
          transform-origin: 182px 122px;
        }

        .wb-mascot-hand-left {
          animation: wbMascotHandLeft 3.2s ease-in-out infinite;
          transform-box: view-box;
          transform-origin: 155px 118px;
        }

        .wb-mascot-hand-right {
          animation: wbMascotHandRight 3.2s ease-in-out infinite;
          transform-box: view-box;
          transform-origin: 212px 138px;
        }

        .wb-mascot-lid {
          animation: wbMascotBlink 3.6s ease-in-out infinite;
        }

        .wb-mascot-pupils {
          animation: wbMascotPupils 3.6s ease-in-out infinite;
        }

        .wb-mascot-brows {
          animation: wbMascotBrows 3.2s ease-in-out infinite;
        }

        .wb-mascot-smile {
          animation: wbMascotSmile 3.2s ease-in-out infinite;
          transform-box: view-box;
          transform-origin: 188px 142px;
        }

        .wb-mascot-pop-left {
          animation: wbMascotPopLeft 3.2s ease-out infinite;
          transform-box: view-box;
          transform-origin: 84px 28px;
        }

        .wb-mascot-pop-right {
          animation: wbMascotPopRight 3.2s ease-out infinite;
          transform-box: view-box;
          transform-origin: 282px 76px;
        }

        @media (prefers-reduced-motion: reduce) {
          .wb-mascot-stage,
          .wb-mascot-body,
          .wb-mascot-hand-left,
          .wb-mascot-hand-right,
          .wb-mascot-lid,
          .wb-mascot-pupils,
          .wb-mascot-brows,
          .wb-mascot-smile,
          .wb-mascot-pop-left,
          .wb-mascot-pop-right {
            animation: none !important;
          }
          .wb-mascot-pop-left,
          .wb-mascot-pop-right {
            opacity: 0 !important;
          }
        }
      `}</style>

      <svg
        viewBox="36 2 280 218"
        className="w-full h-full overflow-visible wb-mascot-stage drop-shadow-[0_14px_28px_rgba(2,6,23,0.45)]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <radialGradient id={haloId} cx="50%" cy="52%" r="50%">
            <stop offset="0%" stopColor="#dc3545" stopOpacity="0.34" />
            <stop offset="28%" stopColor="#dc3545" stopOpacity="0.20" />
            <stop offset="54%" stopColor="#f43f5e" stopOpacity="0.09" />
            <stop offset="78%" stopColor="#dc3545" stopOpacity="0.025" />
            <stop offset="100%" stopColor="#dc3545" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={bodyGradId} gradientUnits="userSpaceOnUse" x1="0" y1="22" x2="0" y2="202">
            <stop offset="0%" stopColor="#fff2f4" />
            <stop offset="55%" stopColor="#fdecee" />
            <stop offset="100%" stopColor="#ffd5dc" />
          </linearGradient>
          <clipPath id={leftEyeClipId}>
            <ellipse cx="180" cy="113" rx="10.2" ry="15.8" transform="rotate(26 180 113)" />
          </clipPath>
          <clipPath id={rightEyeClipId}>
            <ellipse cx="198" cy="119" rx="11.2" ry="17.2" transform="rotate(26 198 119)" />
          </clipPath>
        </defs>

        {/* Soft brand-red ambient glow behind the mascot */}
        <ellipse cx="182" cy="118" rx="118" ry="80" fill={`url(#${haloId})`} />

        {/* Playful comic greeting action ticks near left & right thumbs */}
        <g className="wb-mascot-pop-left" strokeLinecap="round">
          <path d="M 74 26 L 63 18" stroke="#ff7b89" strokeWidth="2.8" />
          <path d="M 88 15 L 86 5" stroke="#dc3545" strokeWidth="2.8" />
          <path d="M 65 44 L 54 42" stroke="#fdecee" strokeWidth="2.6" />
        </g>

        <g className="wb-mascot-pop-right" strokeLinecap="round">
          <path d="M 284 68 L 293 58" stroke="#dc3545" strokeWidth="2.8" />
          <path d="M 295 82 L 306 78" stroke="#ff7b89" strokeWidth="2.8" />
          <path d="M 271 64 L 273 53" stroke="#fdecee" strokeWidth="2.6" />
        </g>

        {/* Whole floating & bouncing cloud character */}
        <g className="wb-mascot-body">
          {/* RIGHT ARM & OVERSIZED THUMBS-UP HAND */}
          <g className="wb-mascot-hand-right">
            {/* Deep-overlapped arm bridge so rotation never creates a seam */}
            <path
              d="M 196 124
                 C 216 125 236 124 254 121
                 L 246 177
                 C 228 167 212 155 196 144 Z"
              fill={`url(#${bodyGradId})`}
            />
            <path
              d="M 218 125 C 232 125 244 123 254 121"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 211 151 C 222 161 233 171 244 179"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Right thumb pointing up-right */}
            <path
              d="M 248 122
                 C 254 105 264 83 274 78
                 C 282 75 287 83 284 97
                 C 282 106 279 112 276 119"
              fill={`url(#${bodyGradId})`}
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Right foreshortened scalloped fist */}
            <path
              d="M 255 125
                 C 254 114 268 106 280 110
                 C 295 115 298 135 295 154
                 C 292 173 282 190 268 197
                 C 254 204 238 197 238 183
                 C 238 175 243 169 249 166
                 C 242 159 245 146 254 142
                 C 250 136 251 129 255 125 Z"
              fill={`url(#${bodyGradId})`}
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* LEFT ARM & OVERSIZED THUMBS-UP HAND */}
          <g className="wb-mascot-hand-left">
            {/* Deep-overlapped arm bridge so rotation never creates a seam */}
            <path
              d="M 119 79
                 C 138 91 155 101 174 110
                 L 168 138
                 C 150 138 133 140 116 142 Z"
              fill={`url(#${bodyGradId})`}
            />
            <path
              d="M 124 81 C 135 90 146 98 158 104"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M 121 140 C 132 139 142 138 150 138"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Left tall chunky thumb pointing up-left */}
            <path
              d="M 85 73
                 C 85 51 87 28 97 23
                 C 105 19 111 28 112 44
                 C 112 50 112 56 111 61"
              fill={`url(#${bodyGradId})`}
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Left huge foreshortened scalloped fist */}
            <path
              d="M 103 54
                 C 118 51 133 59 133 73
                 C 133 80 128 86 121 89
                 C 135 93 142 108 139 122
                 C 137 130 132 135 126 138
                 C 131 148 124 161 109 164
                 C 94 167 79 157 74 141
                 C 69 123 70 100 76 82
                 C 81 67 90 57 103 54 Z"
              fill={`url(#${bodyGradId})`}
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* CENTER FLUFFY CLOUD HEAD & BODY */}
          <g>
            {/* Cloud silhouette fill */}
            <path
              d="M 155 104
                 C 154 94 164 89 172 93
                 C 176 81 193 80 200 91
                 C 209 82 227 89 227 104
                 C 227 111 223 116 219 120
                 C 225 125 225 137 217 143
                 C 216 147 214 150 211 151
                 C 210 163 195 169 186 161
                 C 178 170 161 168 159 157
                 C 148 157 144 145 151 138
                 C 147 134 146 128 147 123
                 C 148 115 151 108 155 104 Z"
              fill={`url(#${bodyGradId})`}
            />
            {/* Top head puffs + right cheek contour */}
            <path
              d="M 155 104
                 C 154 94 164 89 172 93
                 C 176 81 193 80 200 91
                 C 209 82 227 89 227 104
                 C 227 111 223 116 219 120
                 C 224 124 224 132 220 137"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {/* Left cheek crease curve */}
            <path
              d="M 147 123 C 146 129 148 135 151 138"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            {/* Bottom scalloped cloud puffs */}
            <path
              d="M 151 138
                 C 144 145 148 157 159 157
                 C 161 168 178 170 186 161
                 C 195 169 210 163 211 151
                 C 214 150 217 148 219 145"
              fill="none"
              stroke="#0a0c10"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* EXPRESSIVE FACE */}
          <g>
            {/* Eyebrows */}
            <g className="wb-mascot-brows">
              <path
                d="M 176 92 C 181 88 188 88 192 92"
                fill="none"
                stroke="#0a0c10"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <path
                d="M 212 94 C 218 93 222 98 221 104"
                fill="none"
                stroke="#0a0c10"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>

            {/* Left Eye */}
            <g>
              <ellipse
                cx="180"
                cy="113"
                rx="10.2"
                ry="15.8"
                transform="rotate(26 180 113)"
                fill="#ffffff"
              />
              <g clipPath={`url(#${leftEyeClipId})`}>
                <g className="wb-mascot-pupils">
                  <ellipse
                    cx="183"
                    cy="110"
                    rx="3.8"
                    ry="6.8"
                    transform="rotate(24 183 110)"
                    fill="#0a0c10"
                  />
                </g>
                <g className="wb-mascot-lid">
                  <path
                    d="M 152 46 L 214 56 L 198 110 C 188 106 177 103 162 102 Z"
                    fill="#dc3545"
                    stroke="#0a0c10"
                    strokeWidth="2.3"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
              <ellipse
                cx="180"
                cy="113"
                rx="10.2"
                ry="15.8"
                transform="rotate(26 180 113)"
                fill="none"
                stroke="#0a0c10"
                strokeWidth="2.4"
              />
            </g>

            {/* Right Eye */}
            <g>
              <ellipse
                cx="198"
                cy="119"
                rx="11.2"
                ry="17.2"
                transform="rotate(26 198 119)"
                fill="#ffffff"
              />
              <g clipPath={`url(#${rightEyeClipId})`}>
                <g className="wb-mascot-pupils">
                  <ellipse
                    cx="200"
                    cy="116"
                    rx="4.1"
                    ry="7.2"
                    transform="rotate(24 200 116)"
                    fill="#0a0c10"
                  />
                </g>
                <g className="wb-mascot-lid">
                  <path
                    d="M 170 50 L 234 62 L 218 118 C 206 113 194 111 178 110 Z"
                    fill="#dc3545"
                    stroke="#0a0c10"
                    strokeWidth="2.3"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
              <ellipse
                cx="198"
                cy="119"
                rx="11.2"
                ry="17.2"
                transform="rotate(26 198 119)"
                fill="none"
                stroke="#0a0c10"
                strokeWidth="2.4"
              />
            </g>

            {/* Cheeky welcoming smile */}
            <g className="wb-mascot-smile">
              <path
                d="M 174 139 C 183 145 194 145 203 140"
                fill="none"
                stroke="#0a0c10"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
}
