import {
  BufferAttribute, BufferGeometry, DataTexture, DoubleSide, LinearFilter,
  LinearMipmapLinearFilter, Mesh, MeshPhongMaterial, SRGBColorSpace,
} from 'three'
import { unzlibSync } from 'three/addons/libs/fflate.module.js'
import { skyBlue } from './mioHairData.js'

const unpack = (data: string) => unzlibSync(Uint8Array.from(atob(data), c => c.charCodeAt(0)))
let pixels: Uint8Array | undefined

// Decode once per part. Each actor gets private buffers so posing or disposing
// one player never changes the hair of another player wearing the same skin.
function decode(part: 'crown' | 'locks') {
  const packed = unpack(skyBlue[part])
  const data = new DataView(packed.buffer, packed.byteOffset, packed.byteLength)
  const count = data.getUint16(0, true), indices = data.getUint16(2, true)
  const position = new Float32Array(3 * count), normal = new Float32Array(3 * count)
  const uv = new Float32Array(2 * count), index = new Uint16Array(indices)
  let off = 4
  for (let i = 0; i < count; i++, off += 13) {
    for (let j = 0; j < 3; j++) {
      position[3 * i + j] = data.getInt16(off + 2 * j, true) / 32
      normal[3 * i + j] = data.getInt8(off + 6 + j) / 127
    }
    uv[2 * i] = data.getUint16(off + 9, true) / 65535
    uv[2 * i + 1] = data.getUint16(off + 11, true) / 65535
  }
  for (let i = 0; i < indices; i++, off += 2) index[i] = data.getUint16(off, true)
  const geometry = new BufferGeometry()
  geometry.setIndex(new BufferAttribute(index, 1))
  geometry.setAttribute('position', new BufferAttribute(position, 3))
  geometry.setAttribute('normal', new BufferAttribute(normal, 3))
  geometry.setAttribute('uv', new BufferAttribute(uv, 2))
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(3 * count).fill(1), 3))
  return geometry
}

let crown: BufferGeometry | undefined, tresses: BufferGeometry | undefined

export function mioCrown() {
  pixels ??= unpack(skyBlue.atlas)
  const map = new DataTexture(pixels, 512, 512)
  map.colorSpace = SRGBColorSpace
  map.magFilter = LinearFilter
  map.minFilter = LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.needsUpdate = true
  const mesh = new Mesh((crown ??= decode('crown')).clone(), new MeshPhongMaterial({
    map, color: 0xe9eff5, side: DoubleSide, specular: 0x3e4148, shininess: 56,
    emissiveMap: map, emissive: 0x47495a,
  }))
  mesh.name = 'Crown'
  return mesh
}

export function mioLengths() {
  return (tresses ??= decode('locks')).clone()
}
