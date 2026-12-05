"use client";

import { ArrowUpRight } from "lucide-react";

export function CornerArrow({ className = "" }: { className?: string }) {
  return (
    <ArrowUpRight
      className={`w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${className}`}
    />
  );
}

/**
 * Smooth glowing SVG sparkline inspired by the Solar telemetry overlay.
 */
export function MiniSparkline({
  color = "#e85d24",
  className = "",
}: {
  color?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 120 40"
      fill="none"
      className={`w-24 h-8 overflow-visible ${className}`}
      aria-hidden="true"
    >
      <path
        d="M2 28 C 16 28, 22 14, 36 18 C 50 22, 58 34, 72 22 C 86 10, 96 6, 118 14"
        stroke={color}
        strokeWidth="1.75"
        strokeLinecap="round"
        opacity="0.9"
      />
      <circle cx="118" cy="14" r="2.75" fill={color} />
    </svg>
  );
}

/**
 * Precision tick-bar signal strip inspired by Solar & Veri waveform rulers.
 */
export function SignalTickMeter({
  active = false,
  bars = 18,
  accentColor = "#e85d24",
}: {
  active?: boolean;
  bars?: number;
  accentColor?: string;
}) {
  const heights = [38, 65, 45, 85, 55, 92, 42, 72, 60, 96, 48, 78, 36, 88, 64, 52, 82, 46];
  return (
    <div className="flex items-end gap-[3px] h-7" aria-hidden="true">
      {Array.from({ length: bars }).map((_, idx) => {
        const h = heights[idx % heights.length];
        const isHighlight = idx % 5 === 1 || idx % 7 === 3;
        return (
          <span
            key={idx}
            style={{
              height: `${h}%`,
              backgroundColor: isHighlight ? accentColor : "currentColor",
              animationDelay: `${idx * 75}ms`,
            }}
            className={`w-[2.5px] rounded-full transition-all duration-300 ${
              isHighlight ? "opacity-95" : "opacity-25"
            } ${active ? "eq-bar" : ""}`}
          />
        );
      })}
    </div>
  );
}

/**
 * Semi-circle gauge arc (Solar CO2 / MI card style).
 */
export function ArcGauge({
  percent,
  color = "#e85d24",
  label,
  value,
}: {
  percent: number;
  color?: string;
  label: string;
  value: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const r = 34;
  const circumference = Math.PI * r;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center pt-1">
      <div className="relative w-24 h-14 flex items-end justify-center">
        <svg viewBox="0 0 80 46" className="w-24 h-14 overflow-visible">
          <path
            d="M 6 42 A 34 34 0 0 1 74 42"
            fill="none"
            stroke="rgba(0,0,0,0.1)"
            strokeWidth="4.5"
            strokeLinecap="round"
          />
          <path
            d="M 6 42 A 34 34 0 0 1 74 42"
            fill="none"
            stroke={color}
            strokeWidth="4.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute bottom-0 text-center">
          <div className="text-lg font-semibold tabular-nums leading-none">
            {value}
          </div>
        </div>
      </div>
      <div className="text-[11px] opacity-60 mt-1">{label}</div>
    </div>
  );
}
