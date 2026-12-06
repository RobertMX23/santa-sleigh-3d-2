import type { GiftInstance } from '../game/types';

interface GiftShapeIconProps {
  gift: GiftInstance;
}

export function GiftShapeIcon({ gift }: GiftShapeIconProps) {
  // Isometric 2.5D projection of the gift's current rotated 3D polycube cells
  const tileW = 13;
  const tileH = 7;
  const depthH = 10;

  // Painter's order: back-to-front, bottom-to-top
  const sorted = [...gift.cells].sort((a, b) => {
    if (a[1] !== b[1]) return a[1] - b[1];
    return a[0] + a[2] - (b[0] + b[2]);
  });

  const projected = sorted.map(([x, y, z]) => {
    const px = (x - z) * (tileW / 2);
    const py = (x + z) * (tileH / 2) - y * depthH;
    return { px, py };
  });

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const p of projected) {
    if (p.px - tileW / 2 < minX) minX = p.px - tileW / 2;
    if (p.px + tileW / 2 > maxX) maxX = p.px + tileW / 2;
    if (p.py - tileH / 2 < minY) minY = p.py - tileH / 2;
    if (p.py + depthH + tileH / 2 > maxY) maxY = p.py + depthH + tileH / 2;
  }

  const pad = 4;
  const vbW = Math.max(38, maxX - minX + pad * 2);
  const vbH = Math.max(32, maxY - minY + pad * 2);
  const ox = (vbW - (maxX - minX)) / 2 - minX;
  const oy = (vbH - (maxY - minY)) / 2 - minY;

  return (
    <svg
      width="48"
      height="36"
      viewBox={`0 0 ${vbW} ${vbH}`}
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {projected.map(({ px, py }, idx) => {
        const cx = px + ox;
        const cy = py + oy;
        const hw = tileW / 2;
        const hh = tileH / 2;

        // Top, left, right faces of isometric unit gift cube
        const topFace = `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
        const leftFace = `${cx - hw},${cy} ${cx},${cy + hh} ${cx},${cy + hh + depthH} ${cx - hw},${cy + depthH}`;
        const rightFace = `${cx + hw},${cy} ${cx},${cy + hh} ${cx},${cy + hh + depthH} ${cx + hw},${cy + depthH}`;

        return (
          <g key={idx}>
            <polygon points={leftFace} fill={gift.cssColor} fillOpacity="0.82" stroke="#0b132b" strokeWidth="0.9" />
            <polygon points={rightFace} fill={gift.cssColor} fillOpacity="0.62" stroke="#0b132b" strokeWidth="0.9" />
            <polygon points={topFace} fill={gift.cssColor} stroke="#fff8e1" strokeOpacity="0.55" strokeWidth="0.8" />
            {/* Ribbon accent cross on top face */}
            <line
              x1={cx - hw * 0.5}
              y1={cy - hh * 0.5}
              x2={cx + hw * 0.5}
              y2={cy + hh * 0.5}
              stroke={gift.cssRibbon}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <line
              x1={cx + hw * 0.5}
              y1={cy - hh * 0.5}
              x2={cx - hw * 0.5}
              y2={cy + hh * 0.5}
              stroke={gift.cssRibbon}
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          </g>
        );
      })}
    </svg>
  );
}
