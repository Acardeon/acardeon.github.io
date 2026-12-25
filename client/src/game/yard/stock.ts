import { CanvasTexture, ExtrudeGeometry, Float32BufferAttribute, MeshBasicMaterial, Shape, SRGBColorSpace } from 'three'
import { aspect, thickness } from './paper.js'

// A bevelled sheet with a darker cut edge. The same die is used for every card.
export function stock() {
  const shape = new Shape()
  const w = 0.496,
    h = aspect / 2 - 0.004,
    r = 0.064
  shape.moveTo(-w + r, -h)
  shape.lineTo(w - r, -h)
  shape.quadraticCurveTo(w, -h, w, -h + r)
  shape.lineTo(w, h - r)
  shape.quadraticCurveTo(w, h, w - r, h)
  shape.lineTo(-w + r, h)
  shape.quadraticCurveTo(-w, h, -w, h - r)
  shape.lineTo(-w, -h + r)
  shape.quadraticCurveTo(-w, -h, -w + r, -h)
  const g = new ExtrudeGeometry(shape, {
    depth: thickness - 0.008,
    bevelSegments: 1,
    bevelSize: 0.004,
    bevelThickness: 0.004,
    curveSegments: 4,
  })
  g.translate(0, 0, -(thickness - 0.008) / 2)
  const { position, uv, normal } = g.attributes
  const colors = []
  for (let i = 0; i < position.count; i++) {
    const front = Math.abs(normal.getZ(i)) > 0.99
    const x = position.getX(i) + 0.5,
      y = position.getY(i) / aspect + 0.5
    uv.setXY(i, front ? (normal.getZ(i) < 0 ? 1 - x : x) : 0.018, front ? y : 0.5)
    const tone = front ? 0.86 + 0.14 * y : normal.getZ(i) > 0.1 ? 0.88 : 0.52
    colors.push(tone, tone * 0.991, tone * 0.963)
  }
  g.setAttribute('color', new Float32BufferAttribute(colors, 3))
  // The negative cap is emitted first by ExtrudeGeometry. Opponent cards
  // use both sides. A sheet flat on the felt only needs one draw.
  const back = g.groups[0].count / 2
  g.clearGroups()
  g.addGroup(0, back, 1)
  g.addGroup(back, position.count - back, 0)
  return g
}

// Reuse the game's own vector illustrations, rank language and suits. Rasterise
// once per card at a fixed print resolution, independent of CSS and device DPR.
function print(node: Element) {
  const c = document.createElement('canvas')
  c.width = 336
  c.height = 480
  const g = c.getContext('2d')!
  const svg = node.querySelector('svg')!.cloneNode(true) as SVGSVGElement
  svg.setAttribute('width', '336')
  svg.setAttribute('height', '480')
  svg.setAttribute('preserveAspectRatio', 'none')
  svg.querySelectorAll('.card-index').forEach((el) => el.setAttribute('transform', 'translate(0 -1) scale(1.16 1.37)'))
  svg.querySelectorAll('text').forEach((el) => el.setAttribute('font-family', 'Arial, sans-serif'))
  g.fillStyle = '#efe2c4'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = svg.querySelector('g')?.style.color || '#202a22'
  g.font = 'bold 80px Arial'
  g.fillText(svg.querySelector('text')?.textContent ?? '', 22, 98)
  const map = new CanvasTexture(c)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 8
  const image = new Image()
  image.onload = () => {
    image.onload = null
    g.fillStyle = '#f8eed8'
    g.fillRect(0, 0, c.width, c.height)
    g.drawImage(image, 0, 0)
    const shade = g.createLinearGradient(0, 0, 115, 480)
    shade.addColorStop(0, '#ffecaf14')
    shade.addColorStop(0.4, '#edd39900')
    shade.addColorStop(1, '#75492424')
    g.fillStyle = shade
    g.fillRect(0, 0, c.width, c.height)
    // Print the cut line onto the paper itself. Transparent planes between
    // adjacent sheets cause unstable depth ordering on dense hands.
    g.strokeStyle = '#7556365e'
    g.lineWidth = 3
    g.beginPath()
    g.roundRect(2, 2, 332, 476, 21)
    g.stroke()
    map.needsUpdate = true
  }
  map.addEventListener('dispose', () => {
    image.onload = null
  })
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg))
  return new MeshBasicMaterial({ map, vertexColors: true })
}

// Share the actual SVG print between a hand, a throw, the table and piles.
// Hidden hands share a single question-mark print, independent of rank and suit.
export function cardKit() {
  const paper = stock()
  const materials = new Map<string, MeshBasicMaterial>()
  function ink(id: string, node?: Element | null) {
    let mat = materials.get(id)
    if (!mat && node?.querySelector('svg')) {
      mat = print(node)
      materials.set(id, mat)
    }
    return mat ?? materials.get('back')!
  }
  function dispose() {
    for (const material of materials.values()) {
      material.map?.dispose()
      material.dispose()
    }
    paper.dispose()
    materials.clear()
  }
  return { paper, ink, dispose }
}
