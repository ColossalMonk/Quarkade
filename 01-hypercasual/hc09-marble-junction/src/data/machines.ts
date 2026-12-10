// The giant marble machines (DESIGN.md §4): six machines built one after another, 8 pieces each.
// Every marble sorted powers the current machine; pieces are built one after another.

export interface Piece {
  id: string;
  name: string;
  icon: string;
}

export interface Machine {
  id: string;
  icon: string;
  /** Table theme: wall top and bottom, table wood, track wood. */
  wallTop: string;
  wallBottom: string;
  table: string;
  wood: string;
  pieces: Piece[];
}

const P = (id: string, name: string, icon: string): Piece => ({ id, name, icon });

export const MACHINES: Machine[] = [
  {
    id: "playroom", icon: "🧸", wallTop: "#f6e6c8", wallBottom: "#e9cfa4", table: "#b9824f", wood: "#e0b07a",
    pieces: [P("tower", "Block Tower Lift", "🧱"), P("dominoes", "Domino Ramp", "🁢"), P("spiral", "Spiral Slide", "🌀"), P("xylophone", "Xylophone Stairs", "🎹"), P("bell", "Brass Bell", "🔔"), P("seesaw", "Seesaw", "⚖️"), P("loop", "Loop-the-Loop", "➰"), P("flag", "Finish Flag", "🏁")],
  },
  {
    id: "kitchen", icon: "🍳", wallTop: "#eaf3ee", wallBottom: "#cfe3d6", table: "#c4956a", wood: "#e8c08f",
    pieces: [P("whisk", "Whisk Wheel", "🥄"), P("teapot", "Teapot Tipper", "🫖"), P("toaster", "Toaster Pop", "🍞"), P("scales", "Kitchen Scales", "⚖️"), P("mixer", "Mixer Spin", "🌀"), P("timer", "Egg Timer", "⏳"), P("pans", "Pan Drums", "🥁"), P("cake", "Cake Topper", "🎂")],
  },
  {
    id: "garden", icon: "🌻", wallTop: "#e3f1fb", wallBottom: "#cfe6c1", table: "#9a7a4f", wood: "#d6a96d",
    pieces: [P("watering", "Watering Can", "🪣"), P("windmill", "Windmill", "🌬️"), P("birdhouse", "Birdhouse", "🐦"), P("flowerpots", "Flowerpot Steps", "🪴"), P("wheelbarrow", "Wheelbarrow", "🛒"), P("sundial", "Sundial", "☀️"), P("pond", "Pond Splash", "💧"), P("sunflower", "Giant Sunflower", "🌻")],
  },
  {
    id: "clocktower", icon: "🕰️", wallTop: "#efe7dc", wallBottom: "#d8c7b0", table: "#7f5b3a", wood: "#c99a62",
    pieces: [P("cogs", "Cog Wheels", "⚙️"), P("pendulum", "Pendulum", "🕰️"), P("chimes", "Chimes", "🎐"), P("cuckoo", "Cuckoo", "🐤"), P("escapement", "Escapement", "🔧"), P("weights", "Weights", "🏋️"), P("hands", "Clock Hands", "🕛"), P("bigbell", "Great Bell", "🔔")],
  },
  {
    id: "funfair", icon: "🎡", wallTop: "#fdeef3", wallBottom: "#f6d3df", table: "#a8724c", wood: "#e7b58a",
    pieces: [P("coaster", "Coaster Hill", "🎢"), P("carousel", "Carousel", "🎠"), P("hoop", "Hoopla", "🎯"), P("balloons", "Balloon Pop", "🎈"), P("helter", "Helter-Skelter", "🌀"), P("dodgems", "Dodgems", "🚗"), P("wheel", "Big Wheel", "🎡"), P("fireworks", "Fireworks", "🎆")],
  },
  {
    id: "starship", icon: "🚀", wallTop: "#1f2540", wallBottom: "#39306a", table: "#5c4a6e", wood: "#c7a2e0",
    pieces: [P("launch", "Launch Pad", "🚀"), P("orbit", "Orbit Ring", "🪐"), P("comet", "Comet Chute", "☄️"), P("satellite", "Satellite", "🛰️"), P("moon", "Moon Bounce", "🌙"), P("blackhole", "Black Hole", "🕳️"), P("galaxy", "Galaxy Spiral", "🌌"), P("star", "Star Finish", "⭐")],
  },
];

/** Total stars needed to start each machine. */
export const MACHINE_STARS = [0, 60, 150, 250, 360, 480];

/** Marbles a piece needs: a little more further along and later in the machine. */
export function marblesFor(machine: number, piece: number): number {
  return Math.round((15 + machine * 6) * (0.85 + piece * 0.05));
}
