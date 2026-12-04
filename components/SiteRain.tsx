// Gentle rain that falls on every page, like rain on a window at night.
// Drawn with plain CSS (no images, no scripts), so it costs almost nothing to load.
// It never blocks clicks, and it switches off for anyone whose device asks for less motion.
//
// HOW TO CHANGE WHERE THE RAIN FALLS
//   placement="sides" -> rain only down the left and right edges of the screen
//   placement="full"  -> light rain across the whole screen
// (set in app/layout.tsx)

type Placement = "sides" | "full";

// A tiny fixed "random" sequence, so the rain looks natural but is identical on the
// server and in the browser (no flicker when the page loads).
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
}

type Drop = { left: number; height: number; duration: number; delay: number; opacity: number };

function makeDrops(count: number, seed: number, placement: Placement): Drop[] {
  const rand = seeded(seed);
  const drops: Drop[] = [];
  for (let i = 0; i < count; i++) {
    let left: number;
    if (placement === "sides") {
      // alternate sides; each band is about 14% of the screen width
      const r = rand() * 14;
      left = i % 2 === 0 ? r : 100 - r;
    } else {
      left = rand() * 100;
    }
    drops.push({
      left: Math.round(left * 100) / 100,
      height: Math.round(50 + rand() * 70),
      duration: Math.round((0.9 + rand() * 0.8) * 100) / 100,
      delay: -Math.round(rand() * 200) / 100,
      opacity: Math.round((0.18 + rand() * 0.27) * 100) / 100,
    });
  }
  return drops;
}

// slow beads of water that slide down the glass
function makeBeads(count: number, seed: number, placement: Placement): Drop[] {
  const rand = seeded(seed);
  const beads: Drop[] = [];
  for (let i = 0; i < count; i++) {
    const r = rand();
    const left = placement === "sides" ? (i % 2 === 0 ? 1 + r * 11 : 99 - r * 11) : 2 + r * 96;
    beads.push({
      left: Math.round(left * 100) / 100,
      height: Math.round(5 + rand() * 4),
      duration: Math.round((9 + rand() * 9) * 10) / 10,
      delay: -Math.round(rand() * 180) / 10,
      opacity: Math.round((0.35 + rand() * 0.3) * 100) / 100,
    });
  }
  return beads;
}

export default function SiteRain({ placement = "full" }: { placement?: Placement }) {
  const drops = makeDrops(placement === "sides" ? 36 : 60, 7, placement);
  const beads = makeBeads(placement === "sides" ? 8 : 12, 23, placement);
  return (
    <div className={`site-rain site-rain--${placement}`} aria-hidden="true">
      {drops.map((d, i) => (
        <span
          key={`d${i}`}
          className="rain-drop"
          style={{
            left: `${d.left}%`,
            height: `${d.height}px`,
            opacity: d.opacity,
            animationDuration: `${d.duration}s`,
            animationDelay: `${d.delay}s`,
          }}
        />
      ))}
      {beads.map((b, i) => (
        <span
          key={`b${i}`}
          className="rain-bead"
          style={{
            left: `${b.left}%`,
            width: `${b.height}px`,
            height: `${b.height + 2}px`,
            opacity: b.opacity,
            animationDuration: `${b.duration}s`,
            animationDelay: `${b.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
