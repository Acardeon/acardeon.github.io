// The 2D felt is the entire drop surface. In the yard the sky and other
// players are also part of the canvas, so intersect the actual tabletop.
export const tabletop = new WeakMap<Element, (x: number, y: number) => boolean>()

// A server acknowledgement can arrive between pointerup and the next video frame.
export const releasePoint = new WeakMap<
  Element,
  { card: string; x: number; y: number; width: number; version: number }
>()
export const seenDeal = new WeakSet<object>()

// Client coordinates, in winding order, for the four corners of a printed face.
export type Point2 = { x: number; y: number }
export const projectedFace = new WeakMap<Element, Point2[]>()
