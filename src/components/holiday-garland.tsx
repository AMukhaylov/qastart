import type { CSSProperties } from "react";

const lamps = [
  { left: 13.95, top: 55, color: "#fff6dc", delay: -0.2 },
  { left: 17.8, top: 58, color: "#55bfff", delay: -1.1 },
  { left: 21.3, top: 52, color: "#b59aff", delay: -2.4 },
  { left: 25.9, top: 23, color: "#64c8ff", delay: -0.8 },
  { left: 28.4, top: 40, color: "#c2aaff", delay: -3.1 },
  { left: 31.7, top: 57, color: "#59c4ff", delay: -1.7 },
  { left: 36.1, top: 62, color: "#fff4d6", delay: -2.9 },
  { left: 39.5, top: 60, color: "#65c7ff", delay: -0.5 },
  { left: 43.2, top: 44, color: "#b79fff", delay: -2.1 },
  { left: 48.5, top: 22, color: "#62c5ff", delay: -3.5 },
  { left: 52.1, top: 36, color: "#fff4d6", delay: -1.4 },
  { left: 55.7, top: 60, color: "#55bfff", delay: -2.6 },
  { left: 59.7, top: 67, color: "#fff4d6", delay: -0.9 },
  { left: 62.3, top: 59, color: "#b79fff", delay: -3.3 },
  { left: 65.8, top: 45, color: "#fff6dc", delay: -1.9 },
  { left: 69.7, top: 34, color: "#59c4ff", delay: -0.4 },
  { left: 73.8, top: 47, color: "#fff4d6", delay: -2.7 },
  { left: 77.1, top: 59, color: "#bca4ff", delay: -1.2 },
  { left: 80.6, top: 54, color: "#55bfff", delay: -3.7 },
  { left: 83.1, top: 43, color: "#c2aaff", delay: -2.2 },
];

export function HolidayGarland() {
  return (
    <div className="holiday-garland" aria-hidden="true">
      <img
        className="holiday-garland-art"
        src="/images/holiday-garland-reference.png"
        alt=""
        draggable={false}
      />
      {lamps.map((lamp, index) => (
        <span
          key={index}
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
