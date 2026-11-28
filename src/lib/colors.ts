/**
 * Common LEGO colours (Rebrickable colour IDs) for manually entered parts.
 * Parts fetched from Rebrickable carry their own colour data.
 */
export interface LegoColor {
  id: number
  name: string
  rgb: string
}

export const COMMON_COLORS: LegoColor[] = [
  { id: 0, name: 'Black', rgb: '05131D' },
  { id: 15, name: 'White', rgb: 'FFFFFF' },
  { id: 71, name: 'Light Bluish Gray', rgb: 'A0A5A9' },
  { id: 72, name: 'Dark Bluish Gray', rgb: '6C6E68' },
  { id: 4, name: 'Red', rgb: 'C91A09' },
  { id: 320, name: 'Dark Red', rgb: '720E0F' },
  { id: 1, name: 'Blue', rgb: '0055BF' },
  { id: 272, name: 'Dark Blue', rgb: '0A3463' },
  { id: 322, name: 'Medium Azure', rgb: '36AEBF' },
  { id: 14, name: 'Yellow', rgb: 'F2CD37' },
  { id: 191, name: 'Bright Light Orange', rgb: 'F8BB3D' },
  { id: 25, name: 'Orange', rgb: 'FE8A18' },
  { id: 2, name: 'Green', rgb: '237841' },
  { id: 288, name: 'Dark Green', rgb: '184632' },
  { id: 27, name: 'Lime', rgb: 'BBE90B' },
  { id: 19, name: 'Tan', rgb: 'E4CD9E' },
  { id: 28, name: 'Dark Tan', rgb: '958A73' },
  { id: 70, name: 'Reddish Brown', rgb: '582A12' },
  { id: 308, name: 'Dark Brown', rgb: '352100' },
  { id: 47, name: 'Trans-Clear', rgb: 'FCFCFC' },
]

export const PART_CATEGORIES = [
  'Bricks',
  'Bricks Sloped',
  'Bricks Round and Cones',
  'Bricks Special',
  'Plates',
  'Plates Special',
  'Plates Round Curved and Dishes',
  'Tiles',
  'Tiles Special',
  'Technic Beams',
  'Technic Pins',
  'Technic Axles',
  'Technic Connectors',
  'Hinges, Arms and Turntables',
  'Wheels and Tyres',
  'Windows and Doors',
  'Minifigs',
  'Minifig Accessories',
  'Plants and Animals',
  'Transportation',
  'Other',
]

/** Readable foreground for a swatch background. */
export function isLightColor(rgb?: string) {
  if (!rgb || rgb.length < 6) return true
  const r = parseInt(rgb.slice(0, 2), 16)
  const g = parseInt(rgb.slice(2, 4), 16)
  const b = parseInt(rgb.slice(4, 6), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b > 186
}
