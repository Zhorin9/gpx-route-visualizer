import type { Palette } from '../look'
import { DAY as KRAINA_DAY, NIGHT as KRAINA_NIGHT } from '../kraina/palette'

export const DAY: Palette = {
  ...KRAINA_DAY,
  grass: ['#7f8a4c', '#6f7d45', '#929a5c'],
  forest: ['#4a5c34'],
  water: ['#5f9a9e', '#579298', '#74aaa8'],
  leaf: ['#5a7638', '#688343', '#4f6a35', '#7b9148'],
  turning: ['#8f8a4a', '#7f8347', '#a08a4c'],
  fir: ['#3a5636', '#44623c', '#324b30'],
  paper: ['#e2d0ac'],
  sea: ['#588a92', '#3e909a', '#78c0b0'],
  sand: ['#dec794'],
  soil: ['#5c4026', '#80613d'],
  ink: ['#4e3626'],
}

export const NIGHT: Palette = {
  ...KRAINA_NIGHT,
  paper: ['#a9a8b4'],
  sea: ['#4a6884', '#3a6890', '#6a9ab4'],
  sand: ['#9aa0b0'],
  soil: ['#3a3644', '#524c5c'],
  ink: ['#2c3040'],
}
