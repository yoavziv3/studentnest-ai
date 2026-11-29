"use client";

/**
 * Draggable range with two thumbs (or one when `single`). Built on native range inputs, so keyboard arrows,
 * screen readers and touch work without extra code. Laid out right-to-left: the low value is on the right.
 */
export function RangeSlider({ min, max, step, value, onChange, single, labelLow, labelHigh, format }: {
  min: number; max: number; step: number;
  value: [number, number];
  onChange: (v: [number, number]) => void;
  single?: boolean;
  labelLow: string; labelHigh: string;
  format: (v: number) => string;
}) {
  const [lo, hi] = value;
  const pct = (v: number) => ((v - min) / (max - min)) * 100;
  return (
    <div className="range-slider" dir="rtl">
      <div className="rail" />
      <div className="fill" style={{ right: `${single ? 0 : pct(lo)}%`, left: `${100 - pct(hi)}%` }} />
      {!single && (
        <input type="range" min={min} max={max} step={step} value={lo} aria-label={labelLow} aria-valuetext={format(lo)}
          style={{ zIndex: lo > max - (max - min) / 4 ? 3 : 2 }}
          onChange={(e) => onChange([Math.min(Number(e.target.value), hi), hi])} />
      )}
      <input type="range" min={min} max={max} step={step} value={hi} aria-label={labelHigh} aria-valuetext={format(hi)}
        style={{ zIndex: 2 }}
        onChange={(e) => onChange([lo, single ? Number(e.target.value) : Math.max(Number(e.target.value), lo)])} />
    </div>
  );
}
