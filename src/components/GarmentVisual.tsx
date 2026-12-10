import { useState } from 'react';
import type { Garment } from '../types/wardrobe';
import { resolveStudioCutoutUrl } from '../utils/cutoutResolver';

interface GarmentVisualProps {
  garment: Garment;
  className?: string;
}

function TechnicalFlatSvg({ garment }: { garment: Garment }) {
  const fill = garment.primaryColor;
  const stroke = garment.accentColor;
  const isHuashang = garment.sourceModule === 'huashang';
  const safeId = garment.id.replace(/[^a-zA-Z0-9_-]/g, '');

  return (
    <svg
      viewBox="0 0 240 320"
      className="w-full h-full p-4"
      role="img"
      aria-label={`${garment.name} 廓形档案图`}
    >
      <defs>
        <pattern
          id={`weave-${safeId}`}
          width="6"
          height="6"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M0 3 H6 M3 0 V6"
            stroke="rgba(28,25,22,0.045)"
            strokeWidth="0.6"
          />
        </pattern>
        <linearGradient id={`studio-light-${safeId}`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.22" />
          <stop offset="52%" stopColor="#FFFFFF" stopOpacity="0.02" />
          <stop offset="100%" stopColor="#1B1917" stopOpacity="0.14" />
        </linearGradient>
        <radialGradient id={`ground-shadow-${safeId}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#1B1917" stopOpacity="0.13" />
          <stop offset="100%" stopColor="#1B1917" stopOpacity="0" />
        </radialGradient>
        <filter id={`soft-drop-${safeId}`} x="-12%" y="-8%" width="124%" height="120%">
          <feDropShadow dx="0" dy="5" stdDeviation="5.5" floodColor="#2A2620" floodOpacity="0.11" />
        </filter>
      </defs>

      {/* Subtle studio paper contact shadow */}
      <ellipse
        cx="120"
        cy={garment.silhouette === 'loafers' || garment.silhouette === 'boots' ? 250 : 284}
        rx={garment.silhouette === 'loafers' ? 84 : 62}
        ry={garment.silhouette === 'loafers' ? 12 : 9}
        fill={`url(#ground-shadow-${safeId})`}
      />

      {garment.silhouette === 'shirt' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M84 52 L42 74 L24 226 L56 230 L72 122 L70 264 L170 264 L168 122 L184 230 L216 226 L198 74 L156 52 L120 68 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <path
            d="M84 52 L42 74 L24 226 L56 230 L72 122 L70 264 L170 264 L168 122 L184 230 L216 226 L198 74 L156 52 L120 68 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <path
            d="M84 52 L42 74 L24 226 L56 230 L72 122 L70 264 L170 264 L168 122 L184 230 L216 226 L198 74 L156 52 L120 68 Z"
            fill={`url(#weave-${safeId})`}
          />
          {isHuashang ? (
            <>
              <path
                d="M96 42 L144 42 L146 58 L94 58 Z"
                fill={fill}
                stroke={stroke}
                strokeWidth="1.4"
              />
              <path
                d="M120 58 Q154 78 160 116 L160 264"
                fill="none"
                stroke={stroke}
                strokeWidth="1.3"
              />
              {[76, 98, 126, 158, 190].map((cy, idx) => (
                <path
                  key={cy}
                  d={`M${idx < 2 ? 132 + idx * 10 : 151} ${cy} h16`}
                  stroke={stroke}
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
              ))}
            </>
          ) : (
            <>
              {/* Collar & yoke tailoring detail */}
              <path
                d="M84 52 L120 68 L156 52 L144 40 L120 50 L96 40 Z"
                fill={fill}
                stroke={stroke}
                strokeWidth="1.3"
              />
              <path
                d="M94 56 L118 72 L106 84 L84 62 Z M146 56 L122 72 L134 84 L156 62 Z"
                fill="#FFFFFF"
                fillOpacity="0.45"
                stroke={stroke}
                strokeWidth="0.9"
              />
              <rect x="116" y="68" width="8" height="196" fill={stroke} opacity="0.08" />
              <line x1="120" y1="68" x2="120" y2="264" stroke={stroke} strokeWidth="1" opacity="0.7" />
              {/* Chest welt pocket & sleeve cuffs */}
              <path d="M134 114 H156 V134 Q145 140 134 134 Z" fill="none" stroke={stroke} strokeWidth="0.95" opacity="0.65" />
              <line x1="27" y1="210" x2="57" y2="214" stroke={stroke} strokeWidth="1" opacity="0.55" />
              <line x1="183" y1="214" x2="213" y2="210" stroke={stroke} strokeWidth="1" opacity="0.55" />
              {[96, 128, 160, 192, 224].map((cy) => (
                <circle key={cy} cx="120" cy={cy} r="2.1" fill={stroke} opacity="0.82" />
              ))}
            </>
          )}
        </g>
      )}

      {garment.silhouette === 'tee' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M84 56 L36 86 L50 144 L76 130 L74 264 L166 264 L164 130 L190 144 L204 86 L156 56 Q120 78 84 56 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.35"
          />
          <path
            d="M84 56 L36 86 L50 144 L76 130 L74 264 L166 264 L164 130 L190 144 L204 86 L156 56 Q120 78 84 56 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <path
            d="M84 56 L36 86 L50 144 L76 130 L74 264 L166 264 L164 130 L190 144 L204 86 L156 56 Q120 78 84 56 Z"
            fill={`url(#weave-${safeId})`}
          />
          {/* Ribbed neckline, shoulder drop seams & subtle linen drape lines */}
          <path d="M84 56 Q120 82 156 56" fill="none" stroke={stroke} strokeWidth="2.1" opacity="0.8" />
          <path d="M89 58 Q120 74 151 58" fill="none" stroke={stroke} strokeWidth="0.85" opacity="0.5" />
          <line x1="76" y1="74" x2="76" y2="130" stroke={stroke} strokeWidth="0.8" opacity="0.35" />
          <line x1="164" y1="74" x2="164" y2="130" stroke={stroke} strokeWidth="0.8" opacity="0.35" />
          <line x1="74" y1="254" x2="166" y2="254" stroke={stroke} strokeWidth="0.8" strokeDasharray="3 2" opacity="0.45" />
          <path d="M98 118 Q96 178 92 252" fill="none" stroke={stroke} strokeWidth="0.7" opacity="0.22" />
          <path d="M144 126 Q146 184 148 252" fill="none" stroke={stroke} strokeWidth="0.7" opacity="0.22" />
        </g>
      )}

      {garment.silhouette === 'knit' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M94 36 L146 36 L152 60 L196 82 L212 224 L182 228 L168 128 L168 262 L72 262 L72 128 L58 228 L28 224 L44 82 L88 60 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.45"
          />
          <path
            d="M94 36 L146 36 L152 60 L196 82 L212 224 L182 228 L168 128 L168 262 L72 262 L72 128 L58 228 L28 224 L44 82 L88 60 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <line x1="94" y1="54" x2="146" y2="54" stroke={stroke} strokeWidth="1.2" opacity="0.6" />
          {[88, 104, 120, 136, 152].map((x) => (
            <line
              key={x}
              x1={x}
              y1="66"
              x2={x}
              y2="258"
              stroke={stroke}
              strokeWidth="0.9"
              opacity="0.35"
            />
          ))}
        </g>
      )}

      {(garment.silhouette === 'coat' || garment.silhouette === 'blazer') && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d={
              garment.silhouette === 'coat'
                ? 'M82 44 L36 70 L20 226 L54 230 L68 126 L58 294 L182 294 L172 126 L186 230 L220 226 L204 70 L158 44 L120 96 Z'
                : 'M82 48 L38 72 L24 218 L56 222 L70 124 L66 254 L174 254 L170 124 L184 222 L216 218 L202 72 L158 48 L120 102 Z'
            }
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
          />
          <path
            d={
              garment.silhouette === 'coat'
                ? 'M82 44 L36 70 L20 226 L54 230 L68 126 L58 294 L182 294 L172 126 L186 230 L220 226 L204 70 L158 44 L120 96 Z'
                : 'M82 48 L38 72 L24 218 L56 222 L70 124 L66 254 L174 254 L170 124 L184 222 L216 218 L202 72 L158 48 L120 102 Z'
            }
            fill={`url(#studio-light-${safeId})`}
          />
          <path
            d="M82 46 L120 98 L158 46 L144 106 L120 98 L96 106 Z"
            fill={stroke}
            opacity="0.28"
          />
          <line
            x1="120"
            y1="98"
            x2="120"
            y2={garment.silhouette === 'coat' ? '294' : '254'}
            stroke={stroke}
            strokeWidth="1.2"
          />
          <circle cx="108" cy="144" r="3" fill={stroke} />
          <circle cx="132" cy="144" r="3" fill={stroke} />
          <circle cx="108" cy="182" r="3" fill={stroke} />
          <circle cx="132" cy="182" r="3" fill={stroke} />
        </g>
      )}

      {garment.silhouette === 'jacket' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M82 58 L38 80 L24 218 L58 222 L72 128 L72 232 L168 232 L168 128 L182 222 L216 218 L202 80 L158 58 L120 82 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M82 58 L38 80 L24 218 L58 222 L72 128 L72 232 L168 232 L168 128 L182 222 L216 218 L202 80 L158 58 L120 82 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <path
            d="M82 58 L120 82 L158 58 L142 98 L120 82 L98 98 Z"
            fill={stroke}
            opacity="0.35"
          />
          <line x1="120" y1="82" x2="120" y2="232" stroke="#C5B084" strokeWidth="1.9" />
          <rect x="82" y="168" width="26" height="4" rx="2" fill={stroke} />
          <rect x="132" y="168" width="26" height="4" rx="2" fill={stroke} />
        </g>
      )}

      {(garment.silhouette === 'trousers' || garment.silhouette === 'wide-pants') && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M74 44 L166 44 L178 278 L132 278 L120 132 L108 278 L62 278 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.45"
          />
          <path
            d="M74 44 L166 44 L178 278 L132 278 L120 132 L108 278 L62 278 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <line x1="74" y1="58" x2="166" y2="58" stroke={stroke} strokeWidth="1.3" />
          <line x1="96" y1="62" x2="88" y2="274" stroke={stroke} strokeWidth="0.9" opacity="0.45" />
          <line x1="144" y1="62" x2="152" y2="274" stroke={stroke} strokeWidth="0.9" opacity="0.45" />
        </g>
      )}

      {garment.silhouette === 'skirt' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M80 48 L160 48 L192 278 L48 278 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
          />
          <path
            d="M80 48 L160 48 L192 278 L48 278 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <line x1="78" y1="64" x2="162" y2="64" stroke={stroke} strokeWidth="1.4" />
          {isHuashang ? (
            <>
              <path
                d="M100 64 L140 64 L146 278 L94 278 Z"
                fill="none"
                stroke={stroke}
                strokeWidth="1.4"
              />
              {[72, 84, 156, 168].map((x) => (
                <line
                  key={x}
                  x1={x}
                  y1="66"
                  x2={x < 120 ? x - 14 : x + 14}
                  y2="276"
                  stroke={stroke}
                  strokeWidth="1"
                  opacity="0.6"
                />
              ))}
              <rect
                x="52"
                y="244"
                width="136"
                height="22"
                fill={stroke}
                opacity="0.32"
              />
              <line x1="52" y1="244" x2="188" y2="244" stroke={stroke} strokeWidth="1.4" />
            </>
          ) : (
            [92, 106, 120, 134, 148].map((x) => (
              <line
                key={x}
                x1={x}
                y1="64"
                x2={120 + (x - 120) * 1.45}
                y2="276"
                stroke={stroke}
                strokeWidth="1"
                opacity="0.45"
              />
            ))
          )}
        </g>
      )}

      {garment.silhouette === 'dress' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M90 42 L106 42 L108 64 Q120 72 132 64 L134 42 L150 42 L156 108 L174 286 L66 286 L84 108 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.5"
          />
          <path
            d="M90 42 L106 42 L108 64 Q120 72 132 64 L134 42 L150 42 L156 108 L174 286 L66 286 L84 108 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <line x1="86" y1="126" x2="154" y2="126" stroke={stroke} strokeWidth="1" opacity="0.45" />
        </g>
      )}

      {garment.silhouette === 'boots' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          <path
            d="M88 64 L138 64 L142 188 L188 212 C196 216 196 238 184 242 L78 242 L78 192 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.6"
          />
          <path
            d="M88 64 L138 64 L142 188 L188 212 C196 216 196 238 184 242 L78 242 L78 192 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          <rect x="76" y="242" width="114" height="16" rx="3" fill="#181616" />
          <rect x="106" y="88" width="20" height="72" rx="10" fill={stroke} opacity="0.45" />
        </g>
      )}

      {garment.silhouette === 'loafers' && (
        <g filter={`url(#soft-drop-${safeId})`}>
          {/* Architectural penny loafer profile with leather vamp sheen & stitched welt */}
          <path
            d="M54 154 C58 186 84 192 116 174 L158 183 C188 191 206 205 204 228 L48 228 C44 202 48 172 54 154 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.4"
          />
          <path
            d="M54 154 C58 186 84 192 116 174 L158 183 C188 191 206 205 204 228 L48 228 C44 202 48 172 54 154 Z"
            fill={`url(#studio-light-${safeId})`}
          />
          {/* Subtle calfskin specular highlight on toe box */}
          <path
            d="M148 190 Q178 198 194 214"
            fill="none"
            stroke="#FFFFFF"
            strokeOpacity="0.22"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          {/* Moc-toe hand-stitching arc */}
          <path
            d="M126 184 Q158 192 178 206"
            fill="none"
            stroke={stroke}
            strokeOpacity="0.55"
            strokeWidth="1"
            strokeDasharray="2.5 2"
          />
          {/* Penny keeper strap with subtle cutout */}
          <path
            d="M108 178 L142 183 L138 202 L104 196 Z"
            fill={fill}
            stroke={stroke}
            strokeWidth="1.1"
          />
          <ellipse cx="123" cy="190" rx="6" ry="2.2" fill={stroke} opacity="0.85" />
          {/* Stacked heel & leather welt sole */}
          <path d="M46 228 H204 V237 H100 L96 244 H48 Z" fill="#141315" />
          <line x1="48" y1="229" x2="203" y2="229" stroke="#9B8258" strokeOpacity="0.45" strokeWidth="1" />
        </g>
      )}
    </svg>
  );
}

export function GarmentVisual({ garment, className = '' }: GarmentVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const resolved = garment.imageUrl
    ? resolveStudioCutoutUrl(garment.imageUrl)
    : { url: '', hasNativeAlpha: false };
  const showImage = Boolean(resolved.url) && !imgFailed;
  const isLoaded = loadedSrc === resolved.url;

  return (
    <div
      className={`relative overflow-hidden flex items-center justify-center ${
        resolved.hasNativeAlpha
          ? 'bg-gradient-to-b from-[#EDEAE2] via-[#EAE7DF] to-[#E1DDD3]'
          : 'bg-[#ECEAE3]'
      } ${className}`}
    >
      {showImage ? (
        <>
          {resolved.hasNativeAlpha && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-[22%] bottom-[5%] h-[6%] rounded-full bg-[#3A352C]/14 blur-[5px]"
            />
          )}
          <img
            src={resolved.url}
            alt={garment.name}
            referrerPolicy="no-referrer"
            onLoad={() => setLoadedSrc(resolved.url)}
            onError={() => setImgFailed(true)}
            className={`relative z-[1] w-full h-full transition-all duration-300 group-hover:scale-[1.03] ${
              resolved.hasNativeAlpha
                ? 'object-contain object-bottom pt-2 pb-1 px-1 drop-shadow-[0_4px_10px_rgba(32,28,22,0.10)]'
                : 'object-cover'
            } ${isLoaded ? 'opacity-100' : 'opacity-0'}`}
          />
          {resolved.hasNativeAlpha && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[7%] bg-gradient-to-t from-[#E1DDD3] via-[#E1DDD3]/55 to-transparent"
            />
          )}
        </>
      ) : (
        <TechnicalFlatSvg garment={garment} />
      )}
    </div>
  );
}
