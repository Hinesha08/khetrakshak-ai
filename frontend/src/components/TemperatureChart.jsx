import React from "react";

function formatHourLabel(isoString) {
  if (!isoString) return "";
  const match = String(isoString).match(/T(\d{2}:\d{2})/);
  return match ? match[1] : String(isoString).slice(0, 5);
}

export default function TemperatureChart({
  readings = [],
  dangerHours = [],
  thresholdC,
  t,
}) {
  if (!readings.length) {
    return null;
  }

  const width = 360;
  const height = 210;
  const pad = { top: 22, right: 16, bottom: 34, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const temps = readings.map((r) => r.temp_c);
  const allValues =
    typeof thresholdC === "number" ? [...temps, thresholdC] : temps;
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const minVal = Math.floor(rawMin - 1.5);
  const maxVal = Math.ceil(rawMax + 1.5);
  const span = Math.max(maxVal - minVal, 2);

  const xForIndex = (idx) => {
    if (readings.length === 1) return pad.left + plotW / 2;
    return pad.left + (idx / (readings.length - 1)) * plotW;
  };

  const yForTemp = (temp) =>
    pad.top + ((maxVal - temp) / span) * plotH;

  const dangerTimeSet = new Set(dangerHours.map((d) => d.time));
  const stepWidth =
    readings.length > 1 ? plotW / (readings.length - 1) : plotW * 0.5;

  const linePoints = readings
    .map((r, i) => `${xForIndex(i).toFixed(1)},${yForTemp(r.temp_c).toFixed(1)}`)
    .join(" ");

  const thresholdY =
    typeof thresholdC === "number" ? yForTemp(thresholdC) : null;

  const yTicks = [minVal, Math.round((minVal + maxVal) / 2), maxVal];

  return (
    <div className="card chart-card">
      <h3 className="card__title">{t.chart_title}</h3>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="temp-chart"
        role="img"
        aria-label={t.chart_title}
      >
        {/* Horizontal grid lines */}
        {yTicks.map((tick) => {
          const y = yForTemp(tick);
          return (
            <g key={tick}>
              <line
                x1={pad.left}
                y1={y}
                x2={width - pad.right}
                y2={y}
                stroke="#e0dcd1"
                strokeWidth="1"
              />
              <text
                x={pad.left - 6}
                y={y + 4}
                textAnchor="end"
                fontSize="11"
                fill="#5c574f"
              >
                {tick}°
              </text>
            </g>
          );
        })}

        {/* Shaded danger hours */}
        {readings.map((r, i) => {
          if (!dangerTimeSet.has(r.time)) return null;
          const cx = xForIndex(i);
          const xStart = Math.max(pad.left, cx - stepWidth / 2);
          const xEnd = Math.min(width - pad.right, cx + stepWidth / 2);
          return (
            <rect
              key={`danger-${r.time}`}
              x={xStart}
              y={pad.top}
              width={Math.max(xEnd - xStart, 6)}
              height={plotH}
              fill="rgba(198, 40, 40, 0.16)"
            />
          );
        })}

        {/* Threshold line */}
        {thresholdY !== null && (
          <g>
            <line
              x1={pad.left}
              y1={thresholdY}
              x2={width - pad.right}
              y2={thresholdY}
              stroke="#b71c1c"
              strokeWidth="1.8"
              strokeDasharray="5 4"
            />
            <text
              x={width - pad.right}
              y={Math.max(pad.top + 10, thresholdY - 5)}
              textAnchor="end"
              fontSize="10.5"
              fontWeight="600"
              fill="#b71c1c"
            >
              {t.chart_threshold_label}: {thresholdC}°C
            </text>
          </g>
        )}

        {/* Temperature curve */}
        <polyline
          fill="none"
          stroke="#2e7d32"
          strokeWidth="2.8"
          strokeLinejoin="round"
          strokeLinecap="round"
          points={linePoints}
        />

        {/* Data points and sparse x-axis labels */}
        {readings.map((r, i) => {
          const cx = xForIndex(i);
          const cy = yForTemp(r.temp_c);
          const isDanger = dangerTimeSet.has(r.time);
          const showLabel =
            i === 0 ||
            i === readings.length - 1 ||
            i % Math.max(1, Math.floor(readings.length / 4)) === 0;

          return (
            <g key={r.time}>
              <circle
                cx={cx}
                cy={cy}
                r={isDanger ? 4.2 : 3}
                fill={isDanger ? "#c62828" : "#1b5e20"}
                stroke="#ffffff"
                strokeWidth="1.2"
              />
              {showLabel && (
                <text
                  x={cx}
                  y={height - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fill="#5c574f"
                >
                  {formatHourLabel(r.time)}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {dangerHours.length > 0 && (
        <div className="chart-legend">
          <span className="chart-legend__swatch" />
          <span>
            {t.chart_danger_legend}: {dangerHours.length}
          </span>
        </div>
      )}
    </div>
  );
}
