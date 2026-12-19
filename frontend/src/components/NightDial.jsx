import React, { useEffect, useRef, useState } from "react";
import {
  formatHourRangeReadout,
  getColdestReadingIndex,
  getSelectedHourTag,
  parseForecastHourParts,
} from "../dialTime";

function formatHourTick(isoString) {
  const parts = parseForecastHourParts(isoString);
  if (!parts) return "--:--";
  return `${String(parts.hour).padStart(2, "0")}:00`;
}

function polarToXY(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + r * Math.cos(rad),
    y: cy + r * Math.sin(rad),
  };
}

export default function NightDial({
  readings = [],
  dangerHours = [],
  thresholdC,
  minTempC,
  verdictLabel,
  status = "green",
  t,
}) {
  const svgRef = useRef(null);
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  // Default to the coldest hour so the farmer sees the critical moment first.
  useEffect(() => {
    const minIdx = getColdestReadingIndex(readings);
    if (minIdx >= 0) {
      setSelectedIdx(minIdx);
    }
  }, [readings]);

  if (!readings.length) {
    return null;
  }

  const size = 350;
  const cx = size / 2;
  const cy = size / 2;
  const innerR = 56;
  const outerR = 112;

  const temps = readings.map((r) => r.temp_c);
  const allVals = typeof thresholdC === "number" ? [...temps, thresholdC] : temps;
  const minDomain = Math.min(...allVals) - 2;
  const maxDomain = Math.max(...allVals) + 2;
  const span = Math.max(maxDomain - minDomain, 4);

  const radiusForTemp = (temp) =>
    innerR + ((temp - minDomain) / span) * (outerR - innerR);

  const n = readings.length;
  const angleForIndex = (i) => (i / n) * 360;

  const dangerTimeSet = new Set(dangerHours.map((d) => d.time));
  const riskColorMap = {
    red: "#E5484D",
    yellow: "#FFC83D",
    green: "#34B27B",
    grey: "#8E9AAE",
  };
  const riskColor = riskColorMap[status] || "#7BD8FF";

  const ringPoints = readings.map((r, i) => {
    const angle = angleForIndex(i);
    const rad = radiusForTemp(r.temp_c);
    return polarToXY(cx, cy, rad, angle);
  });

  const pathData =
    ringPoints
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ") + " Z";

  const thresholdRadius =
    typeof thresholdC === "number" ? radiusForTemp(thresholdC) : null;

  const activeReading = readings[selectedIdx] || readings[0];
  const activePoint = ringPoints[selectedIdx] || ringPoints[0];
  const { range24, range12 } = formatHourRangeReadout(activeReading.time, t);
  const hourTag = getSelectedHourTag(readings, selectedIdx);
  const tagText =
    hourTag === "now"
      ? t.dial_tag_now
      : hourTag === "coldest"
      ? t.dial_tag_coldest
      : null;

  const scrubFromClientXY = (clientX, clientY) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * size - cx;
    const y = ((clientY - rect.top) / rect.height) * size - cy;
    let deg = (Math.atan2(y, x) * 180) / Math.PI + 90;
    if (deg < 0) deg += 360;
    const idx = Math.round((deg / 360) * n) % n;
    setSelectedIdx(idx);
  };

  const handleKeyDown = (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev + 1) % n);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((prev) => (prev - 1 + n) % n);
    }
  };

  return (
    <section className="glass-panel dial-panel">
      <div className="dial-panel__head">
        <div>
          <h2 className="panel-title">{t.dial_title}</h2>
          <p className="panel-sub">{t.dial_subtitle}</p>
        </div>
        <div className="dial-readout-wrap">
          <div className="dial-readout" aria-live="polite">
            <div className="dial-readout__top">
              <span className="dial-readout__time">{range24}</span>
              {tagText && (
                <span
                  className={`dial-readout__tag ${
                    hourTag === "now"
                      ? "dial-readout__tag--now"
                      : "dial-readout__tag--coldest"
                  }`}
                >
                  {tagText}
                </span>
              )}
            </div>
            {range12 && <span className="dial-readout__sub">{range12}</span>}
            <span className="dial-readout__temp">{activeReading.temp_c}°C</span>
          </div>
          <p className="dial-readout__caption">{t.dial_forecast_caption}</p>
        </div>
      </div>

      <div className="dial-wrap">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${size} ${size}`}
          className="night-dial"
          role="slider"
          tabIndex={0}
          aria-label={t.dial_title}
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={selectedIdx}
          aria-valuetext={`${range24} (${range12}) ${activeReading.temp_c}°C`}
          onKeyDown={handleKeyDown}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            setIsDragging(true);
            scrubFromClientXY(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (isDragging) {
              scrubFromClientXY(e.clientX, e.clientY);
            }
          }}
          onPointerUp={() => setIsDragging(false)}
          onPointerCancel={() => setIsDragging(false)}
        >
          <defs>
            <radialGradient id="dialGlow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="rgba(123, 216, 255, 0.16)" />
              <stop offset="100%" stopColor="rgba(16, 27, 59, 0.05)" />
            </radialGradient>
            <filter id="dangerGlow" x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* Background dial disk */}
          <circle cx={cx} cy={cy} r={outerR + 8} fill="url(#dialGlow)" stroke="rgba(232,246,255,0.16)" strokeWidth="1" />
          <circle cx={cx} cy={cy} r={(innerR + outerR) / 2} fill="none" stroke="rgba(232,246,255,0.09)" strokeWidth="1" />

          {/* Glowing radial highlight for danger hours */}
          {readings.map((r, i) => {
            const isDanger = dangerTimeSet.has(r.time);
            const isNear =
              !isDanger &&
              status === "yellow" &&
              typeof thresholdC === "number" &&
              r.temp_c <= thresholdC + 2;
            if (!isDanger && !isNear) return null;

            const angle = angleForIndex(i);
            const pOuter = polarToXY(cx, cy, outerR + 4, angle);
            const pInner = polarToXY(cx, cy, innerR - 4, angle);
            return (
              <line
                key={`glow-${r.time}`}
                x1={pInner.x}
                y1={pInner.y}
                x2={pOuter.x}
                y2={pOuter.y}
                stroke={isDanger ? "#E5484D" : "#FFC83D"}
                strokeWidth="10"
                strokeLinecap="round"
                opacity="0.28"
                filter="url(#dangerGlow)"
              />
            );
          })}

          {/* Hour tick labels every 3 hours */}
          {readings.map((r, i) => {
            if (i % 3 !== 0) return null;
            const angle = angleForIndex(i);
            const tickIn = polarToXY(cx, cy, outerR + 8, angle);
            const tickOut = polarToXY(cx, cy, outerR + 14, angle);
            const labelPt = polarToXY(cx, cy, outerR + 26, angle);
            return (
              <g key={`tick-${r.time}`}>
                <line
                  x1={tickIn.x}
                  y1={tickIn.y}
                  x2={tickOut.x}
                  y2={tickOut.y}
                  stroke="rgba(232,246,255,0.4)"
                  strokeWidth="1.4"
                />
                <text
                  x={labelPt.x}
                  y={labelPt.y + 4}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#E8F6FF"
                  opacity="0.82"
                >
                  {formatHourTick(r.time)}
                </text>
              </g>
            );
          })}

          {/* Dashed crop danger threshold ring */}
          {thresholdRadius !== null && (
            <circle
              cx={cx}
              cy={cy}
              r={thresholdRadius}
              fill="none"
              stroke={status === "green" ? "rgba(232,246,255,0.45)" : riskColor}
              strokeWidth="1.8"
              strokeDasharray="5 4"
            />
          )}

          {/* 24-hour temperature loop */}
          <path
            d={pathData}
            fill="rgba(123, 216, 255, 0.12)"
            stroke="#7BD8FF"
            strokeWidth="2.8"
            strokeLinejoin="round"
          />

          {/* Individual hour nodes */}
          {readings.map((r, i) => {
            const pt = ringPoints[i];
            const isDanger = dangerTimeSet.has(r.time);
            const isSelected = i === selectedIdx;
            return (
              <circle
                key={r.time}
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 6.5 : isDanger ? 4.4 : 2.6}
                fill={isDanger ? "#E5484D" : isSelected ? "#7BD8FF" : "#E8F6FF"}
                stroke="#101B3B"
                strokeWidth={isSelected ? 2 : 1}
              />
            );
          })}

          {/* Scrubber indicator line to active point */}
          <line
            x1={cx}
            y1={cy}
            x2={activePoint.x}
            y2={activePoint.y}
            stroke="rgba(123, 216, 255, 0.55)"
            strokeWidth="1.4"
            strokeDasharray="3 3"
          />

          {/* Center verdict circle */}
          <circle
            cx={cx}
            cy={cy}
            r={innerR - 6}
            fill="rgba(16, 27, 59, 0.9)"
            stroke={riskColor}
            strokeWidth="2.5"
          />
          <text
            x={cx}
            y={cy - 14}
            textAnchor="middle"
            fontSize="10.5"
            fill="#E8F6FF"
            opacity="0.78"
          >
            {t.dial_min_label}
          </text>
          <text
            x={cx}
            y={cy + 9}
            textAnchor="middle"
            fontSize="22"
            fontWeight="800"
            fill="#E8F6FF"
          >
            {typeof minTempC === "number" ? `${minTempC}°` : "--"}
          </text>
          <text
            x={cx}
            y={cy + 27}
            textAnchor="middle"
            fontSize="11.5"
            fontWeight="700"
            fill={riskColor}
          >
            {verdictLabel}
          </text>
        </svg>
      </div>

      <div className="dial-legend">
        {typeof thresholdC === "number" && (
          <span className="dial-legend__item">
            <span className="legend-dash" style={{ borderColor: riskColor }} />
            {t.dial_threshold_label}: {thresholdC}°C
          </span>
        )}
        {dangerHours.length > 0 && (
          <span className="dial-legend__item">
            <span className="legend-dot legend-dot--red" />
            {t.dial_danger_legend}: {dangerHours.length}
          </span>
        )}
      </div>

      <details className="hours-collapse">
        <summary className="hours-collapse__summary">{t.dial_hours_toggle}</summary>
        <ul className="hours-list">
          {readings.map((r) => {
            const isDanger = dangerTimeSet.has(r.time);
            const rowRange = formatHourRangeReadout(r.time, t);
            return (
              <li
                key={r.time}
                className={`hours-list__row ${
                  isDanger ? "hours-list__row--danger" : ""
                }`}
              >
                <span>{rowRange.range12 || formatHourTick(r.time)}</span>
                <span>{r.temp_c}°C</span>
              </li>
            );
          })}
        </ul>
      </details>
    </section>
  );
}
