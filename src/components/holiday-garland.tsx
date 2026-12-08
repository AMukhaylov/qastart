import type { CSSProperties } from "react";

const desktopLamps = [
  { x: 218, y: 38, drop: 13, color: "#fff6dc" },
  { x: 278, y: 52, drop: 12, color: "#72caff" },
  { x: 338, y: 62, drop: 14, color: "#cbbaff" },
  { x: 398, y: 65, drop: 12, color: "#fff4d6" },
  { x: 458, y: 58, drop: 13, color: "#6dc8ff" },
  { x: 518, y: 45, drop: 12, color: "#c8b7ff" },
  { x: 578, y: 31, drop: 14, color: "#fff5dc" },
  { x: 638, y: 24, drop: 12, color: "#72caff" },
  { x: 698, y: 27, drop: 13, color: "#cbbaff" },
  { x: 758, y: 38, drop: 12, color: "#fff4d6" },
  { x: 818, y: 51, drop: 14, color: "#6dc8ff" },
  { x: 878, y: 62, drop: 12, color: "#c8b7ff" },
  { x: 938, y: 66, drop: 13, color: "#fff5dc" },
  { x: 998, y: 59, drop: 12, color: "#72caff" },
  { x: 1058, y: 46, drop: 14, color: "#cbbaff" },
  { x: 1118, y: 33, drop: 12, color: "#fff4d6" },
  { x: 1178, y: 24, drop: 13, color: "#6dc8ff" },
  { x: 1238, y: 27, drop: 12, color: "#c8b7ff" },
  { x: 1298, y: 38, drop: 14, color: "#fff5dc" },
  { x: 1358, y: 51, drop: 12, color: "#72caff" },
];

const mobileLamps = [
  { x: 84, y: 22, drop: 9, color: "#fff5dc" },
  { x: 111, y: 30, drop: 8, color: "#72caff" },
  { x: 139, y: 34, drop: 9, color: "#cbbaff" },
  { x: 167, y: 30, drop: 8, color: "#fff4d6" },
  { x: 195, y: 22, drop: 9, color: "#6dc8ff" },
  { x: 223, y: 30, drop: 8, color: "#c8b7ff" },
  { x: 251, y: 34, drop: 9, color: "#fff5dc" },
  { x: 279, y: 30, drop: 8, color: "#72caff" },
  { x: 307, y: 22, drop: 9, color: "#cbbaff" },
];

function PineBranches({ mobile = false }: { mobile?: boolean }) {
  return (
    <g className="holiday-pine">
      <path d={mobile ? "M-14 8 C18 19 43 34 83 42" : "M-28 15 C52 26 112 57 222 68"} />
      <path
        className="holiday-pine-light"
        d={mobile ? "M-12 15 C20 25 46 37 75 48" : "M-20 27 C54 38 114 66 192 76"}
      />
      <path
        className="holiday-needle"
        d={
          mobile
            ? "M9 13 3 2m17 18L13 7m22 18L31 12m17 14 2-15m5 21 11-12m-5 18 18-9M5 24-5 17m25 14-8 9m26-1 8 12m1-24 13-9m4 27 16-5"
            : "M24 25 11 7m36 24L33 4m40 35L59 14m47 38 1-27m11 32 21-24m-12 33 29-19M13 38-5 27m57 23-15 17m44-1 16 24m7-42 23-20m-10 48 30-10m-3 15 34-4m-91-28L75 24"
        }
      />
      <path
        className="holiday-needle"
        d={
          mobile
            ? "M11 18 0 27m38 2-10 12m30-5 1 14m9-23 13-8m-1 24 17-3"
            : "M35 32 7 44m72 5L54 75m51-14-2 28m17-35 25-18m-6 44 31-4m-3 14 40-3m-93-36L95 27"
        }
      />
      <path
        className="holiday-tinsel"
        d={
          mobile
            ? "M2 9c9 20 24 20 30 3s15-9 22 9 19 18 31 7"
            : "M4 13c24 42 57 39 72 5s39-21 56 19 45 39 71 15"
        }
      />
      <circle
        className="holiday-sparkle"
        cx={mobile ? 42 : 105}
        cy={mobile ? 17 : 32}
        r={mobile ? 1.4 : 2}
      />
      <circle
        className="holiday-sparkle"
        cx={mobile ? 64 : 169}
        cy={mobile ? 39 : 62}
        r={mobile ? 1.1 : 1.7}
      />
    </g>
  );
}

function Lamps({ mobile = false }: { mobile?: boolean }) {
  const lamps = mobile ? mobileLamps : desktopLamps;
  return (
    <g>
      {lamps.map((lamp, index) => {
        const delay = `${-((index * 0.47) % 4.2)}s`;
        const style = { color: lamp.color, animationDelay: delay } as CSSProperties;
        return (
          <g key={`${lamp.x}-${lamp.color}`} className="holiday-lamp" style={style}>
            <path className="holiday-lamp-wire" d={`M${lamp.x} ${lamp.y}v${lamp.drop - 3}`} />
            <path
              className="holiday-lamp-body"
              d={`M${lamp.x} ${lamp.y + lamp.drop - 4}c-4 0-5 4-3 7l3 5 3-5c2-3 1-7-3-7Z`}
            />
            <circle className="holiday-lamp-core" cx={lamp.x} cy={lamp.y + lamp.drop} r="1.7" />
          </g>
        );
      })}
    </g>
  );
}

function Ornaments({ mobile = false }: { mobile?: boolean }) {
  const ornaments = mobile
    ? [
        { x: 38, y: 45, r: 7 },
        { x: 59, y: 53, r: 5 },
      ]
    : [
        { x: 72, y: 70, r: 15 },
        { x: 111, y: 81, r: 11 },
        { x: 138, y: 61, r: 8 },
      ];
  return (
    <g>
      {ornaments.map((ornament, index) => (
        <g key={`${ornament.x}-${index}`}>
          <path
            className="holiday-ornament-string"
            d={`M${ornament.x} ${ornament.y - ornament.r - (mobile ? 8 : 13)}v${mobile ? 8 : 13}`}
          />
          <path
            className="holiday-ornament-cap"
            d={`M${ornament.x - 3} ${ornament.y - ornament.r}h6v${mobile ? 3 : 5}h-6z`}
          />
          <circle className="holiday-ornament" cx={ornament.x} cy={ornament.y} r={ornament.r} />
          <ellipse
            className="holiday-ornament-shine"
            cx={ornament.x - ornament.r * 0.34}
            cy={ornament.y - ornament.r * 0.35}
            rx={mobile ? 1.2 : 2.8}
            ry={mobile ? 2 : 4}
          />
        </g>
      ))}
    </g>
  );
}

export function HolidayGarland() {
  return (
    <div className="holiday-garland" aria-hidden="true">
      <svg
        className="holiday-garland-desktop"
        viewBox="0 0 1600 120"
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="holiday-pine-gradient" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#526f52" />
            <stop offset="0.55" stopColor="#263d35" />
            <stop offset="1" stopColor="#81956d" />
          </linearGradient>
          <linearGradient id="holiday-blue-ornament" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#83d8ff" />
            <stop offset="0.35" stopColor="#255cff" />
            <stop offset="1" stopColor="#170e9f" />
          </linearGradient>
        </defs>
        <g className="holiday-wire">
          <path d="M145 25 C260 63 355 78 470 59 S665 8 800 35 S1010 79 1130 58 S1340 7 1455 25" />
        </g>
        <Lamps />
        <PineBranches />
        <g transform="translate(1600 0) scale(-1 1)">
          <PineBranches />
          <Ornaments />
        </g>
        <Ornaments />
      </svg>
      <svg
        className="holiday-garland-mobile"
        viewBox="0 0 390 76"
        preserveAspectRatio="none"
        focusable="false"
      >
        <defs>
          <linearGradient id="holiday-pine-gradient-mobile" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#526f52" />
            <stop offset="0.55" stopColor="#263d35" />
            <stop offset="1" stopColor="#81956d" />
          </linearGradient>
          <linearGradient id="holiday-blue-ornament-mobile" x1="0" x2="1" y1="0" y2="1">
            <stop stopColor="#83d8ff" />
            <stop offset="0.35" stopColor="#255cff" />
            <stop offset="1" stopColor="#170e9f" />
          </linearGradient>
        </defs>
        <g className="holiday-wire">
          <path d="M55 12 C115 30 145 42 195 27 S275 5 335 12" />
        </g>
        <Lamps mobile />
        <PineBranches mobile />
        <g transform="translate(390 0) scale(-1 1)">
          <PineBranches mobile />
          <Ornaments mobile />
        </g>
        <Ornaments mobile />
      </svg>
    </div>
  );
}
