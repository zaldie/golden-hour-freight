# Golden Hour Freight

[![Competition](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=golden-hour-freight)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/zaldie/golden-hour-freight/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=golden-hour-freight)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/zaldie/golden-hour-freight/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057?utm_source=github&utm_medium=readme&utm_campaign=golden-hour-freight)

A seaplane cargo game in the last hour of light. You fly a heavy
twin-float freighter out of Port Sunspire, across a bay of islands,
ships and a lit city shore, and set her back down on the water —
slow, straight and gentle — to get the freight signed for.

## Play it

One command, no installs (Node 22):

```
node serve.ts
```

then open http://localhost:8080.

## How she flies

- **W / S** — throttle up / down · **Space** — cut power and brake on the water
- **↑ / ↓** — pitch · **← / →** — roll · **A / D** — rudder (water steering)
- **C** — chase / cockpit camera · **R** — restart the run · **Esc** — harbour board
- Touch: left thumb steers, right thumb is the throttle slider.

On the water she accelerates onto the step; push the nose too hard
at speed and she porpoises. Heavy cargo (up to 850 kg) climbs
slower and lands longer. Docking means settling within the
pontoon cross at under 2.5 m/s with the engine low.

## The board

Six jobs: three freight runs to the bay's docks, a two-drop
northern run against the light, a heavy shipyard lift, the
six-gate Ring Run, and Free Freight with no manifest at all.
Gentle water landings, time and saved fuel all pay; stars and the
banked total persist between visits.

## Making

Hand-written WebGL and Canvas 2D — no libraries, no build step,
no network. The bay is one analytic heightfield; the city, ships,
cranes, piers and pines are procedural geometry; every sound is
synthesised live with WebAudio. `main.ts` is the handover program
the bounty grader runs.
