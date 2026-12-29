import { Vector3, type Object3D, type PerspectiveCamera } from 'three'
import { step } from './throw.js'

// Called after restoring the player's own eye position and free look.
// Use the same path and handoff point on the way out and on the way back.
export function openingView(
  camera: PerspectiveCamera,
  opener: Object3D | undefined,
  proof: number | undefined,
  compartmentSeat?: { x: number; z: number }
) {
  const progress = proof === undefined ? 0 : Math.min(proof, 1 - proof)
  const focus = step(0, 0.14, progress)
  if (!opener || !focus) return { focus, outside: false }

  const facing = camera.quaternion.clone()
  const approach = step(0.13, 0.37, progress)
  const push = Math.sin(progress * Math.PI) ** 2
  const close = new Vector3(-0.075, 1.126, 1.19 - 0.097 * push).applyQuaternion(opener.quaternion).add(opener.position)
  camera.position.lerp(close, approach)
  camera.position.y += 0.085 * Math.sin(approach * Math.PI)
  const aim = new Vector3(-0.045 * approach, 0.985 + 0.043 * approach, 0.32 - 0.17 * approach)
  aim.applyQuaternion(opener.quaternion).add(opener.position)
  // In a wide compartment shot leave room for the neighbour's face.
  // On narrow screens keep the trump at the centre of the frame.
  if (compartmentSeat && compartmentSeat.z === opener.position.z) {
    const share = 0.24 * step(0.42, 1, approach) * step(1.05, 1.5, camera.aspect)
    aim.x += (compartmentSeat.x - opener.position.x) * share
  }
  camera.lookAt(aim)
  camera.quaternion.slerp(facing, 1 - focus)
  camera.updateMatrixWorld()

  // Clear the near clipping plane before showing the viewer's head.
  // On a shared bench the collar comes into view during the approach.
  return { focus, outside: approach >= 0.32 }
}
