import type { CSSProperties } from "react";

const lamps = [
  { left: 10.1, top: 48, color: "#64c8ff", delay: -0.2 },
  { left: 14.3, top: 56, color: "#fff6dc", delay: -1.1 },
  { left: 18.3, top: 52, color: "#55bfff", delay: -2.4 },
  { left: 21.5, top: 44, color: "#c2aaff", delay: -0.8 },
  { left: 26.1, top: 37, color: "#fff4d6", delay: -3.1 },
  { left: 28.9, top: 51, color: "#59c4ff", delay: -1.7 },
  { left: 32.2, top: 59, color: "#c2aaff", delay: -2.9 },
  { left: 36.8, top: 57, color: "#fff4d6", delay: -0.5 },
  { left: 39.8, top: 52, color: "#65c7ff", delay: -2.1 },
  { left: 43.4, top: 55, color: "#b79fff", delay: -3.5 },
  { left: 48.7, top: 45, color: "#fff4d6", delay: -1.4 },
  { left: 51.6, top: 53, color: "#55bfff", delay: -2.6 },
  { left: 55.9, top: 59, color: "#fff4d6", delay: -0.9 },
  { left: 59.9, top: 56, color: "#b79fff", delay: -3.3 },
  { left: 63.5, top: 49, color: "#fff6dc", delay: -1.9 },
  { left: 66.1, top: 44, color: "#59c4ff", delay: -0.4 },
  { left: 69.8, top: 49, color: "#fff4d6", delay: -2.7 },
  { left: 73.6, top: 57, color: "#bca4ff", delay: -1.2 },
  { left: 77.5, top: 58, color: "#55bfff", delay: -3.7 },
  { left: 81.5, top: 55, color: "#c2aaff", delay: -2.2 },
  { left: 85.7, top: 49, color: "#fff4d6", delay: -0.6 },
  { left: 89.5, top: 55, color: "#55bfff", delay: -3.0 },
];

export function HolidayGarland() {
  return (
    <div className="holiday-garland" aria-hidden="true">
      <img
        className="holiday-garland-art"
        src="/images/holiday-garland-transparent.webp"
        alt=""
        draggable={false}
      />
      {lamps.map((lamp) => (
        <span
          key={lamp.left}
          className="holiday-garland-glow"
          style={
            {
              left: `${lamp.left}%`,
              top: `${lamp.top}%`,
              color: lamp.color,
              animationDelay: `${lamp.delay}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
