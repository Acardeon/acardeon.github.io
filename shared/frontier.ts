import type { Profile } from './game.js'

// Schematic campaign map. Shared polygon edges define both the visible
// borders and the legal routes. Coordinates are in the same 1000 × 500 space.
type Province = { name: string; x: number; y: number; shape: string }
function area(name: string, x: number, y: number, shape: string): Province { return { name, x, y, shape } }
export const regions = [
  area('Кольский', 144, 111, '108,82 125,76 139,86 157,80 195,109 192,124 169,128 157,116 170,140 165,156 144,180 102,155 114,131 102,109'),
  area('Нева', 90, 196, '102,155 144,180 138,206 109,228 61,239 50,217 62,199 40,183 74,177 80,162'),
  area('Центр', 105, 273, '61,239 109,228 138,206 159,248 148,277 163,306 121,324 82,311 65,289 34,276 42,250'),
  area('Дон', 100, 363, '82,311 121,324 163,306 176,361 150,388 164,415 153,440 121,414 98,411 52,381 63,359 39,348 64,337'),
  area('Волга', 202, 297, '159,248 205,227 238,241 250,281 236,310 266,344 238,359 205,348 176,361 163,306 148,277'),
  area('Поморье', 216, 186, '165,156 185,149 207,161 221,137 246,145 275,129 292,164 266,191 238,241 205,227 159,248 138,206 144,180'),
  area('Урал', 293, 258, '266,191 292,164 323,183 314,222 342,252 331,314 349,337 327,354 301,339 266,344 236,310 250,281 238,241'),
  area('Обь', 391, 270, '314,222 361,208 405,227 448,199 472,266 450,304 461,357 430,346 401,329 379,341 349,337 331,314 342,252'),
  area('Ямал', 376, 160, '275,129 291,111 321,127 338,102 353,75 367,94 362,134 381,124 386,92 407,109 419,148 444,138 448,199 405,227 361,208 314,222 323,183 292,164'),
  area('Енисей', 516, 248, '448,199 444,138 489,166 531,151 560,184 580,244 543,282 502,293 450,304 472,266'),
  area('Байкал', 553, 340, '450,304 502,293 543,282 580,244 623,283 616,321 651,360 634,385 599,367 572,381 532,371 513,390 489,366 461,357'),
  area('Таймыр', 519, 107, '444,138 435,104 461,97 474,65 519,56 547,31 566,43 555,64 594,78 580,114 591,140 560,184 531,151 489,166'),
  area('Лена', 660, 200, '594,78 619,97 647,94 657,118 693,100 713,119 743,101 737,161 764,209 731,239 705,280 623,283 580,244 560,184 591,140 580,114'),
  area('Колыма', 825, 156, '743,101 774,85 806,99 840,74 867,83 881,57 916,68 930,90 969,101 983,132 954,128 926,154 940,168 913,172 881,209 862,245 845,260 867,289 878,335 858,321 826,268 828,238 859,205 840,191 811,214 788,205 764,209 737,161'),
  area('Амур', 705, 330, '764,209 788,205 768,249 744,255 732,277 760,306 784,337 800,393 777,450 750,466 756,423 733,407 736,371 703,377 681,355 651,360 616,321 623,283 705,280 731,239'),
]
export const neighbours = regions.map((r, i) => {
  const edges = r.shape.split(' ')
  return regions.flatMap((other, j) => {
    const path = ' ' + other.shape + ' ' + other.shape.split(' ')[0] + ' '
    return i !== j && edges.some((v, k) => path.includes(' ' + edges[(k+1)%edges.length] + ' ' + v + ' ')) ? [j] : []
  })
})
// Player colors by seat: red, green, blue. Each permutation occurs once.
export const attackOrder = [0,1,2, 1,2,0, 2,0,1, 0,2,1, 1,0,2, 2,1,0] as const
export const numericLands = 3
export interface Flag { seat: number; land: number }
export type Stage = 'BASE' | 'FLAG' | 'PLANTED' | 'SCOUT' | 'FINAL' | 'SURVEY' | 'CLAIM' | 'TARGET' | 'REPAIR' | 'DUEL' | 'TIE' | 'REVEAL' | 'FINISHED'
export interface Commander extends Profile {
  id: string; bot: boolean; technical: boolean; fort: number; shields: number; bonus: number
}
export interface FrontierView {
  id: string
  version: number
  flags: Flag[]
  final: boolean
  effect?: { kind: 'scout' | 'hit' | 'capture' | 'repair'; from: number; lands: number[] }
  phase: Stage
  players: (Commander & { score: number })[]
  owners: number[]
  round: number
  order: number[]
  claimOrder: number[]
  turn: number
  start: number
  deadline: number
  nextActor: number | null
  actor: number
  target: number
  legal: number[]
  topic?: string
  questionNumber?: number
  prompt: string
  choices: string[]
  involved: number[]
  answered: number[]
  mine: number | null
  summary: string
  reveal: { closest: number | null; correct: string; answers: { seat: number; label: string; ms: number }[] } | null
  result: { winners: number[]; scores: number[]; places?: number[]; decided?: boolean } | null
}
