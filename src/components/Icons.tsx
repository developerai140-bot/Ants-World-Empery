import React from 'react';

export function AntTitleLockup() {
  return (
    <svg
      viewBox="0 0 560 155"
      className="w-full max-w-[460px] h-auto drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)]"
      role="img"
      aria-label="Ant World Empery"
    >
      {/* Carved Amber Crest Emblem */}
      <g transform="translate(280 34)">
        <polygon
          points="0,-28 24,-10 16,18 -16,18 -24,-10"
          fill="#2d1c10"
          stroke="#e8b24c"
          strokeWidth="2.5"
        />
        <polygon
          points="0,-21 17,-8 11,12 -11,12 -17,-8"
          fill="#4a2c14"
          stroke="#f7d37e"
          strokeWidth="1"
          opacity="0.9"
        />
        {/* Stylized Ant Silhouette */}
        <circle cx="0" cy="-7" r="4.5" fill="#f7c85c" />
        <ellipse cx="0" cy="1" rx="3.4" ry="4.5" fill="#e89f2e" />
        <ellipse cx="0" cy="9.5" rx="4.8" ry="5.6" fill="#d97b18" />
        <path
          d="M-4,-9 L-10,-15 M4,-9 L10,-15 M-3.5,0 L-12,-3 M3.5,0 L12,-3 M-4,3 L-13,6 M4,3 L13,6"
          stroke="#f7d37e"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </g>

      {/* Ornamental Divider */}
      <line x1="88" y1="68" x2="232" y2="68" stroke="#e5b14a" strokeWidth="1.5" opacity="0.8" />
      <polygon points="280,63 287,68 280,73 273,68" fill="#f7c95c" />
      <line x1="328" y1="68" x2="472" y2="68" stroke="#e5b14a" strokeWidth="1.5" opacity="0.8" />

      {/* Main Title Typography */}
      <text
        x="280"
        y="112"
        textAnchor="middle"
        fill="#fae6b4"
        stroke="#1b1109"
        strokeWidth="6"
        paintOrder="stroke fill"
        style={{
          fontFamily: "'Cinzel', Georgia, serif",
          fontWeight: 800,
          fontSize: '42px',
          letterSpacing: '2.5px',
        }}
      >
        ANT WORLD
      </text>
      <text
        x="280"
        y="142"
        textAnchor="middle"
        fill="#e8a738"
        stroke="#1b1109"
        strokeWidth="4"
        paintOrder="stroke fill"
        style={{
          fontFamily: "'Cinzel', Georgia, serif",
          fontWeight: 700,
          fontSize: '23px',
          letterSpacing: '9px',
        }}
      >
        EMPERY
      </text>
    </svg>
  );
}

export function LeafIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M5 19C5 10.5 11.5 4 20 4C20 12.5 13.5 19 5 19Z"
        fill="#58bf46"
        stroke="#182b12"
        strokeWidth="1.8"
      />
      <path d="M5.5 18.5L15 9" stroke="#d8f7b8" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export function WoodIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <rect
        x="3"
        y="8"
        width="18"
        height="8"
        rx="3.5"
        fill="#9a683a"
        stroke="#24160a"
        strokeWidth="1.8"
      />
      <ellipse cx="6.5" cy="12" rx="2" ry="3.6" fill="#d4aa74" stroke="#24160a" strokeWidth="1.2" />
      <path d="M11 10.5H17M12 13.8H18" stroke="#5c3a1d" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

export function AmberIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <polygon
        points="12,2.5 19.5,9 17,20.5 7,20.5 4.5,9"
        fill="#f59f1f"
        stroke="#2b1704"
        strokeWidth="1.8"
      />
      <polygon points="12,5 16.5,9.5 12,18 7.5,9.5" fill="#ffd466" opacity="0.72" />
    </svg>
  );
}

export function AntCasteIcon({
  caste,
  className = 'w-5 h-5',
}: {
  caste: 'worker' | 'soldier' | 'spitter' | 'queen';
  className?: string;
}) {
  const fill =
    caste === 'worker'
      ? '#c97b3e'
      : caste === 'soldier'
        ? '#cf4632'
        : caste === 'spitter'
          ? '#6ee040'
          : '#f2b844';
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <circle cx="12" cy="6.2" r="2.9" fill={fill} stroke="#1a0e07" strokeWidth="1.5" />
      <ellipse cx="12" cy="11.5" rx="2.4" ry="2.8" fill={fill} stroke="#1a0e07" strokeWidth="1.5" />
      <ellipse cx="12" cy="17.5" rx="3.4" ry="3.8" fill={fill} stroke="#1a0e07" strokeWidth="1.5" />
      <path
        d="M9.2 10.5L5 8.5M14.8 10.5L19 8.5M9.5 12.2L4.5 13M14.5 12.2L19.5 13M9.2 15.5L5 18.5M14.8 15.5L19 18.5"
        stroke="#f0d7a8"
        strokeWidth="1.35"
        strokeLinecap="round"
      />
      {caste === 'soldier' && (
        <path d="M10.2 3.8L8.2 1.8M13.8 3.8L15.8 1.8" stroke="#f7e2b2" strokeWidth="1.6" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function TurretIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M6 20L8.5 12H15.5L18 20H6Z"
        fill="#7d5330"
        stroke="#1c1108"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="9" r="4.8" fill="#76e038" stroke="#182e0b" strokeWidth="1.7" />
      <path d="M12 6.5V4M15.5 7.5L19 6" stroke="#d9ffba" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function CrownIcon({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none">
      <path
        d="M3 18L5 7L9.5 12L12 5L14.5 12L19 7L21 18H3Z"
        fill="#f2b83e"
        stroke="#261705"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RotatePhoneIcon({ className = 'w-20 h-20' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <rect
        x="18"
        y="8"
        width="28"
        height="48"
        rx="5"
        fill="#2e1f13"
        stroke="#ebb650"
        strokeWidth="3"
      />
      <rect x="22" y="14" width="20" height="33" rx="2" fill="#4f351e" />
      <circle cx="32" cy="51" r="2.2" fill="#f5ca6e" />
      <path
        d="M27 28L32 23L37 28"
        stroke="#f5ca6e"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
