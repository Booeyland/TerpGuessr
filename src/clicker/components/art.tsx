import { memo } from "react";

/** Palette for the original pixel sprites in data/generators.ts. */
const PALETTE: Record<string, string> = {
  k: "#131413",
  w: "#f7f5ee",
  r: "#ee3835",
  R: "#a8231f",
  g: "#f4c64f",
  G: "#b58a1d",
  s: "#e8b98c",
  S: "#b5835a",
  n: "#6b4426",
  b: "#9a7040",
  d: "#4e3720",
  y: "#9a9c92",
  z: "#4a4c45",
  u: "#4b8fe0",
  c: "#7fd3e6",
  p: "#9b6fe0",
  P: "#5a3a9a",
  e: "#53b36b",
  o: "#f08a3c",
};

export const Sprite = memo(function Sprite({
  rows,
  size = 40,
  className = "",
}: {
  rows: string[];
  size?: number;
  className?: string;
}) {
  const width = Math.max(...rows.map((r) => r.length));
  const rects: React.ReactNode[] = [];
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (PALETTE[ch])
        rects.push(
          <rect
            key={`${x}-${y}`}
            x={x}
            y={y}
            width={1.04}
            height={1.04}
            fill={PALETTE[ch]}
          />,
        );
    }),
  );
  return (
    <svg
      className={`sprite ${className}`}
      viewBox={`0 0 ${width} ${rows.length}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      {rects}
    </svg>
  );
});

/**
 * An original, stylized bronze turtle on a granite plinth. The nose is
 * polished gold, like a well-rubbed statue nose.
 */
export const TestudoArt = memo(function TestudoArt({
  golden = false,
  className = "",
}: {
  golden?: boolean;
  className?: string;
}) {
  const shell = golden ? "#f4c64f" : "#8a6436";
  const shellDark = golden ? "#c08f1e" : "#5e4426";
  const shellLight = golden ? "#ffe9a3" : "#b48a52";
  const skin = golden ? "#e9b73a" : "#7a5a33";
  return (
    <svg
      className={`testudo-art ${className}`}
      viewBox="0 0 320 250"
      aria-hidden="true"
    >
      {!golden && (
        <g className="plinth">
          <rect x="34" y="178" width="252" height="20" rx="4" fill="#5a5c54" />
          <rect x="46" y="196" width="228" height="46" rx="3" fill="#3f413b" />
          <rect
            x="128"
            y="208"
            width="64"
            height="20"
            rx="2"
            fill="#f4c64f"
            opacity=".85"
          />
          <rect x="138" y="215" width="44" height="3" rx="1" fill="#6b5115" />
          <rect x="146" y="221" width="28" height="2" rx="1" fill="#6b5115" />
        </g>
      )}
      <g className="turtle-body">
        {/* legs */}
        <rect x="78" y="146" width="34" height="36" rx="13" fill={skin} />
        <rect x="196" y="146" width="34" height="36" rx="13" fill={skin} />
        <rect x="118" y="152" width="26" height="28" rx="11" fill={shellDark} />
        <rect x="166" y="152" width="26" height="28" rx="11" fill={shellDark} />
        {/* tail */}
        <path d="M54 146 L30 158 L58 158 Z" fill={skin} />
        {/* neck and head */}
        <path
          d="M228 128 Q252 108 262 104 L274 136 Q252 146 232 152 Z"
          fill={skin}
        />
        <ellipse cx="270" cy="112" rx="33" ry="24" fill={skin} />
        <ellipse
          cx="276"
          cy="104"
          rx="20"
          ry="9"
          fill={shellLight}
          opacity=".35"
        />
        <circle cx="275" cy="105" r="5" fill="#161512" />
        <circle cx="277" cy="103" r="1.6" fill="#fff" opacity=".8" />
        <path
          d="M282 124 Q292 126 299 120"
          stroke="#2d2113"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
        <ellipse
          className="testudo-nose"
          cx="300"
          cy="112"
          rx="8"
          ry="7"
          fill="#ffd866"
        />
        <ellipse cx="302" cy="109" rx="3" ry="2" fill="#fff6cf" />
        {/* shell */}
        <path d="M50 152 Q56 58 152 50 Q248 56 250 152 Z" fill={shell} />
        <path
          d="M44 150 Q150 166 256 150 L256 160 Q150 176 44 160 Z"
          fill={shellDark}
        />
        <g
          fill="none"
          stroke={shellDark}
          strokeWidth="5"
          strokeLinejoin="round"
        >
          <path d="M120 74 L182 74 L204 110 L182 146 L120 146 L98 110 Z" />
          <path d="M120 74 L104 58 M182 74 L196 58 M204 110 L246 112 M98 110 L56 112 M120 146 L106 152 M182 146 L196 152" />
          <path d="M72 82 L98 110 M228 82 L204 110" />
        </g>
        <path
          d="M84 80 Q118 56 160 56"
          stroke={shellLight}
          strokeWidth="7"
          fill="none"
          strokeLinecap="round"
          opacity=".7"
        />
      </g>
    </svg>
  );
});

/** Flat, stylized, fictional backdrops. No real photographs or logos. */
export const Scene = memo(function Scene({ id }: { id: string }) {
  const common = {
    className: `scene scene-${id}`,
    viewBox: "0 0 400 300",
    preserveAspectRatio: "xMidYMax slice",
    "aria-hidden": true,
  } as const;
  switch (id) {
    case "plaza":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#1b1f24" />
          <rect x="30" y="120" width="150" height="120" fill="#2c2f2a" />
          <rect x="210" y="90" width="170" height="150" fill="#33362f" />
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={225 + i * 25}
              y="105"
              width="12"
              height="125"
              fill="#262823"
            />
          ))}
          <rect y="240" width="400" height="60" fill="#3b3d36" />
          {Array.from({ length: 10 }, (_, i) => (
            <rect
              key={i}
              x={i * 42}
              y="250"
              width="30"
              height="4"
              fill="#4b4d45"
            />
          ))}
        </svg>
      );
    case "union":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#202629" />
          <rect x="40" y="130" width="320" height="110" fill="#5a3a2c" />
          <rect x="170" y="80" width="60" height="60" fill="#5a3a2c" />
          <circle cx="200" cy="108" r="17" fill="#f7f5ee" opacity=".85" />
          <path
            d="M200 96v12l8 5"
            stroke="#202629"
            strokeWidth="3"
            fill="none"
          />
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={60 + i * 38}
              y="150"
              width="20"
              height="34"
              fill="#f4c64f"
              opacity=".35"
            />
          ))}
          <rect y="240" width="400" height="60" fill="#2e4a2e" />
        </svg>
      );
    case "route1":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#17151f" />
          {[
            ["#ee3835", 20, 120],
            ["#4b8fe0", 120, 100],
            ["#f4c64f", 230, 130],
            ["#53b36b", 320, 110],
          ].map(([c, x, y]) => (
            <g key={String(x)}>
              <rect
                x={Number(x)}
                y={Number(y)}
                width="80"
                height={210 - Number(y)}
                fill="#2a2833"
              />
              <rect
                x={Number(x) + 8}
                y={Number(y) + 10}
                width="64"
                height="14"
                fill={String(c)}
                opacity=".75"
              />
            </g>
          ))}
          <rect y="210" width="400" height="90" fill="#2b2b2b" />
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={i * 55}
              y="252"
              width="30"
              height="5"
              fill="#f4c64f"
            />
          ))}
        </svg>
      );
    case "row":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#1d2420" />
          {[0, 1, 2, 3].map((i) => (
            <g key={i} transform={`translate(${10 + i * 98} 0)`}>
              <path d="M0 150 L45 110 L90 150 Z" fill="#7a2d25" />
              <rect x="6" y="150" width="78" height="90" fill="#8a4a38" />
              {[0, 1, 2, 3].map((c) => (
                <rect
                  key={c}
                  x={14 + c * 18}
                  y="155"
                  width="6"
                  height="85"
                  fill="#f7f5ee"
                  opacity=".8"
                />
              ))}
            </g>
          ))}
          <rect y="240" width="400" height="60" fill="#2f4f2f" />
        </svg>
      );
    case "stadium":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#121821" />
          {[60, 340].map((x) => (
            <g key={x}>
              <rect x={x} y="40" width="6" height="130" fill="#4a4c45" />
              <rect x={x - 18} y="30" width="42" height="18" fill="#f7f5ee" />
            </g>
          ))}
          <path d="M0 170 Q200 120 400 170 L400 240 L0 240 Z" fill="#3a1f1f" />
          <path
            d="M0 190 Q200 145 400 190"
            stroke="#ee3835"
            strokeWidth="6"
            fill="none"
          />
          <rect y="240" width="400" height="60" fill="#2f5d2f" />
        </svg>
      );
    case "arena":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#141418" />
          <path d="M40 240 Q200 60 360 240 Z" fill="#3a3c45" />
          <path
            d="M80 240 Q200 110 320 240"
            stroke="#f4c64f"
            strokeWidth="4"
            fill="none"
          />
          <rect y="240" width="400" height="60" fill="#2b2b2b" />
        </svg>
      );
    case "temple":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#231c10" />
          <path d="M60 110 L200 50 L340 110 Z" fill="#c8a14a" />
          <rect x="60" y="110" width="280" height="14" fill="#e4c46e" />
          {Array.from({ length: 7 }, (_, i) => (
            <rect
              key={i}
              x={74 + i * 40}
              y="124"
              width="14"
              height="110"
              fill="#e9d59a"
            />
          ))}
          <rect x="40" y="234" width="320" height="16" fill="#c8a14a" />
          <rect y="250" width="400" height="50" fill="#3a2e18" />
        </svg>
      );
    case "space":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#070812" />
          {Array.from({ length: 40 }, (_, i) => (
            <circle
              key={i}
              cx={(i * 97) % 400}
              cy={(i * 53) % 230}
              r={(i % 3) * 0.6 + 0.6}
              fill="#f7f5ee"
              opacity=".7"
            />
          ))}
          <circle cx="330" cy="70" r="40" fill="#ee3835" opacity=".8" />
          <path
            d="M280 80 Q330 60 380 60"
            stroke="#f4c64f"
            strokeWidth="5"
            fill="none"
          />
          <path d="M0 260 Q200 220 400 260 L400 300 L0 300 Z" fill="#3c3f4a" />
        </svg>
      );
    case "turtleverse":
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#120a1f" />
          {[150, 115, 80, 45].map((r, i) => (
            <circle
              key={r}
              cx="200"
              cy="140"
              r={r}
              fill="none"
              stroke={["#5a3a9a", "#9b6fe0", "#7fd3e6", "#f4c64f"][i]}
              strokeWidth="5"
              opacity=".55"
            />
          ))}
          {Array.from({ length: 12 }, (_, i) => (
            <ellipse
              key={i}
              cx={200 + Math.cos(i / 1.9) * 170}
              cy={140 + Math.sin(i / 1.9) * 110}
              rx="10"
              ry="6"
              fill="#9a7040"
              opacity=".6"
            />
          ))}
          <rect y="262" width="400" height="38" fill="#2a1c3f" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <rect width="400" height="300" fill="#1a2027" />
          <rect x="140" y="110" width="120" height="110" fill="#6b3a2c" />
          <rect
            x="185"
            y="70"
            width="30"
            height="45"
            fill="#f7f5ee"
            opacity=".85"
          />
          <path d="M170 110 Q200 60 230 110 Z" fill="#a5b3a6" />
          {Array.from({ length: 6 }, (_, i) => (
            <rect
              key={i}
              x={150 + i * 19}
              y="135"
              width="8"
              height="85"
              fill="#f7f5ee"
              opacity=".8"
            />
          ))}
          <rect x="20" y="150" width="90" height="70" fill="#5b352a" />
          <rect x="290" y="150" width="90" height="70" fill="#5b352a" />
          <rect y="220" width="400" height="80" fill="#2f5d2f" />
          <rect x="185" y="220" width="30" height="80" fill="#8b8d84" />
        </svg>
      );
  }
});
