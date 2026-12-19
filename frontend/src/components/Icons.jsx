import React from "react";

export function BrandLogo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {/* Snowflake half (left) */}
      <g stroke="#7BD8FF" strokeWidth="2" strokeLinecap="round">
        <line x1="16" y1="4" x2="16" y2="28" />
        <line x1="7" y1="10" x2="16" y2="16" />
        <line x1="7" y1="22" x2="16" y2="16" />
        <line x1="6" y1="16" x2="16" y2="16" />
        <polyline points="13,6.5 16,9 19,6.5" />
        <polyline points="8.5,8.5 10.5,12 7,13" />
      </g>
      {/* Wheat stalk (right) in Wheat Gold */}
      <g stroke="#E9B949" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 26c3-4 5-10 5-19" />
        <path d="M22.5 10c2.2 0 3.5 1.3 3.5 3.3-2.2 0-3.5-1.3-3.5-3.3Z" fill="#E9B949" />
        <path d="M21.5 14.5c2.2 0 3.5 1.3 3.5 3.3-2.2 0-3.5-1.3-3.5-3.3Z" fill="#E9B949" />
        <path d="M20 19c2 0 3.2 1.2 3.2 3-2 0-3.2-1.2-3.2-3Z" fill="#E9B949" />
      </g>
    </svg>
  );
}

export function CropIcon({ cropId, size = 34 }) {
  if (cropId === "wheat") {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M18 31V10" stroke="#E9B949" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M18 9c-3-2-4-5-1-7 3 2 2 5 1 7Z" fill="#E9B949" />
        <path d="M18 14c-4 0-6-2-6-5 3 0 6 2 6 5Z" fill="#E9B949" />
        <path d="M18 14c4 0 6-2 6-5-3 0-6 2-6 5Z" fill="#E9B949" />
        <path d="M18 20c-4 0-6-2-6-5 3 0 6 2 6 5Z" fill="#E9B949" />
        <path d="M18 20c4 0 6-2 6-5-3 0-6 2-6 5Z" fill="#E9B949" />
      </svg>
    );
  }
  if (cropId === "apple") {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M18 9c0-3 2-5 5-5" stroke="#E9B949" strokeWidth="2" strokeLinecap="round" />
        <path d="M18 9c-2-2.5-5-3-7-1 2 2 5 2.5 7 1Z" fill="#34B27B" />
        <path
          d="M18 11c-3-1.5-8 0-8 7 0 6 4 12 8 12 1.2 0 2-.5 2-.5s.8.5 2 .5c4 0 6-6 6-12 0-7-5-8.5-10-7Z"
          fill="#E5484D"
          stroke="#E8F6FF"
          strokeWidth="1.2"
        />
      </svg>
    );
  }
  if (cropId === "potato") {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path
          d="M8 20c0-6 5-10 11-10 6 0 9 4 9 9 0 6-4 9-10 9-6 0-10-3-10-8Z"
          fill="#D39D55"
          stroke="#E9B949"
          strokeWidth="1.6"
        />
        <circle cx="14" cy="17" r="1.2" fill="#704B1B" />
        <circle cx="21" cy="21" r="1.2" fill="#704B1B" />
        <circle cx="18" cy="15" r="1" fill="#704B1B" />
      </svg>
    );
  }
  if (cropId === "citrus") {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M18 9c1-3 3.5-4.5 6-4.5-1 2.8-3.2 4.5-6 4.5Z" fill="#34B27B" />
        <circle cx="18" cy="20" r="10" fill="#F59E0B" stroke="#E9B949" strokeWidth="1.5" />
        <circle cx="14.5" cy="17" r="1.1" fill="#FFFBEB" opacity="0.8" />
      </svg>
    );
  }
  if (cropId === "sugarcane") {
    return (
      <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
        <path d="M14 31V7M22 31V10" stroke="#34B27B" strokeWidth="3.2" strokeLinecap="round" />
        <path d="M11 13h6M11 20h6M11 26h6M19 16h6M19 23h6" stroke="#E9B949" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M14 8c-3-2.5-6-2.5-8 0M22 11c3-2.5 6-2.5 8 0" stroke="#7BD8FF" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <circle cx="18" cy="18" r="11" stroke="#8E9AAE" strokeWidth="2" />
      <path d="M12 18h12" stroke="#8E9AAE" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function FrostedWindowIcon({ size = 64 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect
        x="8"
        y="10"
        width="48"
        height="44"
        rx="10"
        fill="rgba(232, 246, 255, 0.14)"
        stroke="#8E9AAE"
        strokeWidth="2.2"
      />
      <line x1="32" y1="10" x2="32" y2="54" stroke="#8E9AAE" strokeWidth="1.8" />
      <line x1="8" y1="32" x2="56" y2="32" stroke="#8E9AAE" strokeWidth="1.8" />
      <path d="M15 24l8-8M39 24l9-9M16 46l7-7M40 47l8-8" stroke="#7BD8FF" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
    </svg>
  );
}

export function StageGrowthStrip({ stageIndex = 0, totalStages = 6 }) {
  const safeTotal = Math.max(2, totalStages);
  return (
    <svg viewBox="0 0 300 48" className="growth-strip" aria-hidden="true">
      <line x1="18" y1="38" x2="282" y2="38" stroke="rgba(232,246,255,0.28)" strokeWidth="2" strokeLinecap="round" />
      {Array.from({ length: safeTotal }).map((_, i) => {
        const x = 26 + (i / (safeTotal - 1)) * 248;
        const h = 10 + (i / (safeTotal - 1)) * 18;
        const active = i === stageIndex;
        return (
          <g key={i}>
            <line
              x1={x}
              y1="38"
              x2={x}
              y2={38 - h}
              stroke={active ? "#7BD8FF" : "#E9B949"}
              strokeWidth={active ? "3" : "2"}
              strokeLinecap="round"
              opacity={active ? 1 : 0.55}
            />
            <circle
              cx={x}
              cy={38 - h}
              r={active ? 5 : 3.2}
              fill={active ? "#7BD8FF" : "#E9B949"}
              opacity={active ? 1 : 0.65}
            />
          </g>
        );
      })}
    </svg>
  );
}

export function IconSprout({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 20h10" />
      <path d="M12 20v-9" />
      <path d="M12 11c0-4.5 3.5-7 7-7 0 4.5-2.5 7-7 7Z" />
      <path d="M12 14c0-3.5-2.5-5.5-6-5.5 0 3.5 2 5.5 6 5.5Z" />
    </svg>
  );
}

export function IconHelp({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function IconBook({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
    </svg>
  );
}

export function IconPin({ size = 20, className = "" }) {
  return (
    <svg width={size} height={size} className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
      <circle cx="12" cy="10" r="3" />
    </svg>
  );
}

export function IconHome({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  );
}

export function IconThermometer({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 14.76V3.5a2.5 2.5 0 0 0-5 0v11.26a4.5 4.5 0 1 0 5 0z" />
    </svg>
  );
}

export function IconAlert({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
      <line x1="12" y1="9" x2="12" y2="13" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function IconCheck({ size = 22 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="m9 12 2 2 4-4" />
    </svg>
  );
}

export function IconLock({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

export function IconRefresh({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8" />
      <path d="M21 3v5h-5" />
      <path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16" />
      <path d="M8 16H3v5" />
    </svg>
  );
}

export function IconArrowRight({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

export function IconArrowLeft({ size = 20 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M19 12H5" />
      <path d="m12 19-7-7 7-7" />
    </svg>
  );
}

export function IconSliders({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <line x1="4" y1="21" x2="4" y2="14" />
      <line x1="4" y1="10" x2="4" y2="3" />
      <line x1="12" y1="21" x2="12" y2="12" />
      <line x1="12" y1="8" x2="12" y2="3" />
      <line x1="20" y1="21" x2="20" y2="16" />
      <line x1="20" y1="12" x2="20" y2="3" />
      <line x1="1" y1="14" x2="7" y2="14" />
      <line x1="9" y1="8" x2="15" y2="8" />
      <line x1="17" y1="16" x2="23" y2="16" />
    </svg>
  );
}

export function IconPlus({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

export function IconUser({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-3.8 3.6-6 8-6s8 2.2 8 6" />
    </svg>
  );
}
