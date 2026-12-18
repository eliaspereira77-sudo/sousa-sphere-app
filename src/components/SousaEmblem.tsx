import React, { useId } from 'react';

interface SousaEmblemProps {
  className?: string;
  size?: number;
}

/**
 * Escudo Oficial do Ecossistema SOUSA 2.0 (Brasão Soberano)
 * Versão vívida de alto contraste: dupla borda marfim/ouro imperial, azul cobalto vibrante,
 * brilho dourado lateral, raios atrás da cruz 3D, faixa curva com pontas "SOUSA 2.0",
 * cartucho inferior com "SOUSA", divisor estrelado e "2." + "0" hexagonal facetado.
 */
export const SousaEmblem: React.FC<SousaEmblemProps> = ({ className = '', size = 40 }) => {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const idIvory = `${uid}-ivory`;
  const idRim = `${uid}-rim`;
  const idNavy = `${uid}-navy`;
  const idLeftGlow = `${uid}-lglow`;
  const idRightGlow = `${uid}-rglow`;
  const idAura = `${uid}-aura`;
  const idCross = `${uid}-cross`;
  const idCartouche = `${uid}-cart`;
  const idGold = `${uid}-gold`;
  const idLine = `${uid}-line`;
  const idClip = `${uid}-clip`;
  const idArc = `${uid}-arc`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 240 256"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      role="img"
      aria-label="Brasão Oficial SOUSA 2.0"
    >
      <defs>
        <linearGradient id={idIvory} x1="120" y1="6" x2="120" y2="248" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#FFF2BD" />
          <stop offset="100%" stopColor="#F5CA42" />
        </linearGradient>
        <linearGradient id={idRim} x1="28" y1="12" x2="212" y2="240" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFAA8" />
          <stop offset="34%" stopColor="#FFE01B" />
          <stop offset="70%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#FFF080" />
        </linearGradient>
        <radialGradient id={idNavy} cx="120" cy="60" r="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B8CFF" />
          <stop offset="36%" stopColor="#1952B8" />
          <stop offset="74%" stopColor="#0C2A75" />
          <stop offset="100%" stopColor="#061442" />
        </radialGradient>
        <radialGradient id={idLeftGlow} cx="18" cy="148" r="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE14D" stopOpacity="0.92" />
          <stop offset="52%" stopColor="#FFAE00" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#FFAE00" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={idRightGlow} cx="222" cy="148" r="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE14D" stopOpacity="0.92" />
          <stop offset="52%" stopColor="#FFAE00" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#FFAE00" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={idAura} cx="120" cy="46" r="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="28%" stopColor="#FFEA6E" stopOpacity="0.88" />
          <stop offset="62%" stopColor="#FFAE00" stopOpacity="0.38" />
          <stop offset="100%" stopColor="#FFAE00" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={idCross} x1="101" y1="26" x2="139" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFCD1" />
          <stop offset="44%" stopColor="#FFE026" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id={idCartouche} x1="120" y1="112" x2="120" y2="237" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#143D99" />
          <stop offset="52%" stopColor="#0B2366" />
          <stop offset="100%" stopColor="#06133D" />
        </linearGradient>
        <linearGradient id={idGold} x1="120" y1="124" x2="120" y2="225" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFBE0" />
          <stop offset="34%" stopColor="#FFE338" />
          <stop offset="68%" stopColor="#FFB703" />
          <stop offset="100%" stopColor="#D47D04" />
        </linearGradient>
        <linearGradient id={idLine} x1="42" y1="168" x2="198" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFE01B" stopOpacity="0" />
          <stop offset="26%" stopColor="#FFEB66" stopOpacity="0.86" />
          <stop offset="50%" stopColor="#FFFFFF" stopOpacity="1" />
          <stop offset="74%" stopColor="#FFEB66" stopOpacity="0.86" />
          <stop offset="100%" stopColor="#FFE01B" stopOpacity="0" />
        </linearGradient>
        <clipPath id={idClip}>
          <path d="M48 11 H192 C215 11 228 24 228 47 V142 C228 189 185 220 120 245 C55 220 12 189 12 142 V47 C12 24 25 11 48 11 Z" />
        </clipPath>
        <path id={idArc} d="M68 69.5 Q120 58 172 69.5" />
      </defs>

      <path
        d="M48 9 H192 C217 9 230 22 230 47 V142 C230 191 186 222 120 247 C54 222 10 191 10 142 V47 C10 22 23 9 48 9 Z"
        fill={`url(#${idIvory})`}
        stroke="#B87D0A"
        strokeWidth="1.4"
      />
      <path
        d="M48 12 H192 C214 12 227 24 227 47 V142 C227 188 184 219 120 244 C56 219 13 188 13 142 V47 C13 24 26 12 48 12 Z"
        fill={`url(#${idNavy})`}
        stroke={`url(#${idRim})`}
        strokeWidth="4"
      />

      <g clipPath={`url(#${idClip})`}>
        <ellipse cx="18" cy="148" rx="46" ry="58" fill={`url(#${idLeftGlow})`} />
        <ellipse cx="222" cy="148" rx="46" ry="58" fill={`url(#${idRightGlow})`} />
        <circle cx="120" cy="46" r="62" fill={`url(#${idAura})`} />
        <ellipse cx="120" cy="47" rx="92" ry="4.5" fill="#FFF9CC" fillOpacity="0.4" />
        <g stroke="#FFFCE0" strokeLinecap="round">
          <line x1="120" y1="6" x2="120" y2="86" strokeWidth="1.4" strokeOpacity="0.72" />
          <line x1="90" y1="16" x2="150" y2="76" strokeWidth="1.15" strokeOpacity="0.58" />
          <line x1="150" y1="16" x2="90" y2="76" strokeWidth="1.15" strokeOpacity="0.58" />
          <line x1="103" y1="10" x2="137" y2="82" strokeWidth="1" strokeOpacity="0.48" />
          <line x1="137" y1="10" x2="103" y2="82" strokeWidth="1" strokeOpacity="0.48" />
        </g>

        <path
          d="M114.5 26 H125.5 V41 H139 V51.5 H125.5 V107 H114.5 V51.5 H101 V41 H114.5 Z"
          fill={`url(#${idCross})`}
          stroke="#8A4B00"
          strokeWidth="1.15"
        />

        <line x1="15" y1="67.5" x2="64" y2="67.5" stroke={`url(#${idRim})`} strokeWidth="2" />
        <line x1="176" y1="67.5" x2="225" y2="67.5" stroke={`url(#${idRim})`} strokeWidth="2" />
        <path d="M68 62 L52 59.5 L57 65 L50 69.5 L67 73.5 Z" fill={`url(#${idRim})`} stroke="#8A4B00" strokeWidth="0.9" />
        <path d="M172 62 L188 59.5 L183 65 L190 69.5 L173 73.5 Z" fill={`url(#${idRim})`} stroke="#8A4B00" strokeWidth="0.9" />

        <path
          d="M62 60 Q120 48 178 60 L174 75 Q120 63 66 75 Z"
          fill="#0B2264"
          stroke={`url(#${idRim})`}
          strokeWidth="2.2"
        />
        <text
          fill="#FFF9D6"
          fontSize="11.4"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
          letterSpacing="0.9"
        >
          <textPath href={`#${idArc}`} startOffset="50%" textAnchor="middle">
            SOUSA 2.0
          </textPath>
        </text>

        <path
          d="M48 117 Q120 107 192 117 C209 119 219 130 219 148 V154 C219 191 180 217 120 237 C60 217 21 191 21 154 V148 C21 130 31 119 48 117 Z"
          fill={`url(#${idCartouche})`}
          stroke={`url(#${idRim})`}
          strokeWidth="2.8"
        />
        <circle cx="120" cy="112" r="2.6" fill="#FFFFFF" opacity="0.96" />

        <text
          x="120"
          y="158.5"
          textAnchor="middle"
          fill={`url(#${idGold})`}
          stroke="#8A4B00"
          strokeWidth="0.65"
          fontSize="40"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
          letterSpacing="2.2"
        >
          SOUSA
        </text>

        <rect x="42" y="167" width="156" height="1.8" fill={`url(#${idLine})`} />
        <path d="M120 162.5 L121.4 166.9 L126.2 168 L121.4 169.1 L120 173.5 L118.6 169.1 L113.8 168 L118.6 166.9 Z" fill="#FFFFFF" />

        <text
          x="86"
          y="216"
          textAnchor="middle"
          fill={`url(#${idGold})`}
          stroke="#8A4B00"
          strokeWidth="0.7"
          fontSize="50"
          fontWeight="900"
          fontFamily="system-ui, -apple-system, 'Segoe UI', sans-serif"
        >
          2
        </text>
        <circle cx="112" cy="211" r="6.2" fill={`url(#${idGold})`} stroke="#8A4B00" strokeWidth="0.75" />

        <g>
          <polygon
            points="150,168 176,183 176,211 150,226 124,211 124,183"
            fill="#06143E"
            stroke={`url(#${idRim})`}
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <circle cx="147" cy="198" r="14.5" fill="#071642" />
          <path d="M134 203 A14 14 0 0 1 142 185" stroke="#A6EAFF" strokeWidth="1.9" strokeLinecap="round" fill="none" />
          <polygon points="150,171 172,184 156,193 147,183" fill="#FFF7B0" />
          <polygon points="156,193 172,184 166,202 151,197" fill="#5ED4FF" />
          <polygon points="156,193 151,197 146,186" fill="#FFFFFF" fillOpacity="0.96" />
          <polygon points="172,184 173,205 166,202" fill="#2580E8" />
          <polygon points="166,202 173,205 151,213 151,197" fill="#1449A8" />
          <path d="M124 183 L131 187 L131 206 L150 216 L150 225 L124 211 Z" fill={`url(#${idGold})`} stroke="#8A4B00" strokeWidth="0.65" />
          <path d="M150 216 L176 203 L176 211 L150 226 Z" fill="#F59E0B" stroke="#8A4B00" strokeWidth="0.65" />
          <polygon points="139,167 144,166 152,190 147,192" fill="#1752B5" stroke="#B5EBFF" strokeWidth="0.95" />
        </g>
      </g>
    </svg>
  );
};
