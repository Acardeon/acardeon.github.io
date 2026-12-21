// Take measurements while the SVG is in its original CSS context. The card
// can be rotated around a different pivot in each hand, pair or stack.
export function measure(svg: SVGSVGElement) {
  const box = svg.getBoundingClientRect()
  const matrix = svg.getScreenCTM()
  const scale = matrix ? Math.hypot(matrix.a, matrix.b) : box.width / 100
  const angle = matrix ? Math.atan2(matrix.b, matrix.a) : 0
  const parts = Array.from(svg.querySelectorAll<SVGGElement>('.card-index, .card-design'), part => {
    const css = getComputedStyle(part)
    return { transform: css.transform, opacity: css.visibility === 'hidden' ? 0 : 1 }
  })
  return {
    svg, parts, scale, angle, x: box.x + box.width / 2, y: box.y + box.height / 2,
  }
}

export type Face = ReturnType<typeof measure>
function pose({ x, y, angle, scale }: Face) {
  return `translate3d(${x - 50}px,${y - 71}px,0) rotate(${angle}rad) scale(${scale})`
}

let patternId = 0
function artwork(face: Face) {
  const copy = face.svg.cloneNode(true) as SVGSVGElement
  copy.removeAttribute('style')
  const pattern = copy.querySelector('pattern')
  if (pattern) {
    // The original deck may disappear before the flight ends.
    const ref = copy.querySelector('[fill^="url("]')
    pattern.id = 'moving-back-' + ++patternId
    ref?.setAttribute('fill', `url(#${pattern.id})`)
  }
  copy.querySelectorAll<SVGGElement>('.card-index, .card-design').forEach((part, i) => {
    part.style.transform = face.parts[i].transform
    part.style.opacity = String(face.parts[i].opacity)
  })
  return copy
}

interface Transfer {
  from: Face
  to: Face
  kind: 'play' | 'take' | 'draw' | 'discard' | 'trump'
  delay: number
  duration: number
  hold?: boolean
  target?: Element
}

export function animateTransfer(layer: Element, move: Transfer, speed: number, done: () => void) {
  const { from, to, kind, target } = move
  const card = document.createElement('span')
  card.dataset.flight = kind
  const front = artwork(from)
  card.append(front)
  const timing: KeyframeAnimationOptions = {
    duration: move.duration / speed, delay: move.delay / speed,
    fill: move.hold ? 'both' : 'forwards', easing: 'cubic-bezier(.27,.58,.35,1)',
  }
  if (from.parts.length && to.parts.length) {
    // Keep the same artwork and interpolate the two indices and the picture
    // independently, including the hidden picture under a covering card.
    front.querySelectorAll('.card-index, .card-design').forEach((part, i) => {
      if (from.parts[i].transform !== to.parts[i].transform || from.parts[i].opacity !== to.parts[i].opacity)
        part.animate([from.parts[i], to.parts[i]], timing)
    })
  } else if (from.svg.hasAttribute('role') || to.svg.hasAttribute('role')) {
    // The oversize trump and card backs use different SVG shapes.
    const other = artwork(to)
    card.append(other)
    other.animate([{ opacity: 0 }, { opacity: 1 }], timing)
  }
  // The face-up trump waits underneath the last face-down draw.
  if (kind === 'trump') layer.prepend(card)
  else layer.append(card)
  const moveAnimation = card.animate([
    { transform: pose(from), opacity: 1 },
    { transform: pose(to), opacity: 1 },
  ], timing)
  // Reveal the real card in its correct stacking order as the overlay lands.
  const blend = 48 / speed
  const landing = { duration: blend, delay: (move.delay + move.duration) / speed - blend, fill: 'backwards' as const }
  const reveal = target?.animate([{ opacity: 0 }, { opacity: 1 }], landing)
  if (target) card.animate([{ opacity: 1 }, { opacity: 0 }], { ...landing, fill: 'forwards' })
  const cancel = () => {
    moveAnimation.onfinish = null
    reveal?.cancel()
    card.remove()
    moveAnimation.cancel()
  }
  moveAnimation.onfinish = () => { cancel(); done() }
  return cancel
}
