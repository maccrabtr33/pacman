// assets/levels/classic.js
// The maze layout is authored as data so levels can be swapped without code
// changes (see system-design §2). 28 columns × 31 rows.
//
// Legend:
//   #  wall            .  pellet          o  power pellet
//   (space) path       -  ghost-house gate
//
// Ghost-house interior and tunnel tiles are derived from the metadata below
// (house rectangle / tunnel row) during parsing, so the ASCII stays simple.

export const CLASSIC = {
  layout: [
    '############################', // 0
    '#............##............#', // 1
    '#.####.#####.##.#####.####.#', // 2
    '#o####.#####.##.#####.####o#', // 3
    '#.####.#####.##.#####.####.#', // 4
    '#..........................#', // 5
    '#.####.##.########.##.####.#', // 6
    '#.####.##.########.##.####.#', // 7
    '#......##....##....##......#', // 8
    '######.#####.##.#####.######', // 9
    '######.#####.##.#####.######', // 10
    '######.##..........##.######', // 11
    '######.##.###--###.##.######', // 12
    '######.##.#      #.##.######', // 13
    '      .##.#      #.##.      ', // 14  <- tunnel row
    '######.##.#      #.##.######', // 15
    '######.##.########.##.######', // 16
    '######.##..........##.######', // 17
    '######.#####.##.#####.######', // 18
    '######.#####.##.#####.######', // 19
    '#............##............#', // 20
    '#.####.#####.##.#####.####.#', // 21
    '#o..##................##..o#', // 22
    '#..........................#', // 23
    '###.##.##.########.##.##.###', // 24
    '###.##.##.########.##.##.###', // 25
    '#......##....##....##......#', // 26
    '#.##########.##.##########.#', // 27
    '#.##########.##.##########.#', // 28
    '#..........................#', // 29
    '############################', // 30
  ],

  // Ghost-house interior rectangle (inclusive), gate tiles, and exit tile.
  house: {
    x0: 11, y0: 13, x1: 16, y1: 15,
    gate: [{ x: 13, y: 12 }, { x: 14, y: 12 }],
    exit: { x: 13, y: 11 },       // where ghosts emerge above the door
    center: { x: 13, y: 14 },     // where eaten ghosts revive
  },

  // Row(s) that wrap horizontally.
  tunnelRows: [14],

  // Spawn positions and initial facings.
  spawns: {
    pacman: { x: 13, y: 23, dir: 'LEFT' },
    blinky: { x: 13, y: 11, dir: 'LEFT', start: 'OUT' },
    pinky: { x: 13, y: 14, dir: 'DOWN', start: 'HOUSE' },
    inky: { x: 11, y: 14, dir: 'UP', start: 'HOUSE' },
    clyde: { x: 16, y: 14, dir: 'UP', start: 'HOUSE' },
  },

  // Fixed scatter-corner targets per ghost.
  scatter: {
    blinky: { x: 25, y: 0 },
    pinky: { x: 2, y: 0 },
    inky: { x: 25, y: 30 },
    clyde: { x: 2, y: 30 },
  },

  // Where the bonus fruit appears.
  fruitTile: { x: 13, y: 17 },
};
