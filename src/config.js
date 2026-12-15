// Game rules work in "map pixels": 16 to a tile. The 3D view divides by TILE,
// so one tile is one unit in the world and a person is about 1.6 units tall.
export const TILE = 16;

// The palette from docs/ART.md.
export const PAL = {
  ink: 0x111827,
  blueBlack: 0x18243a,
  slate: 0x394451,
  iron: 0x65717a,
  brass: 0xd9a441,
  gold: 0xf2cc77,
  teal: 0x37d6c0,
  cyan: 0xa0fff0,
  rust: 0xc94f4f,
  pink: 0xe16b8c,
  green: 0x527b68,
  brick: 0x985d4d,
};
