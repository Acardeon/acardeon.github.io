import { Matrix4, Quaternion, Vector3, type Group, type PerspectiveCamera, type Scene } from 'three'
import { FOOD_PORTIONS, FOOD_SPEED, foodKeyframes, type FoodKind, type FoodSchedule } from '../../../../shared/food.js'
import type { SeatGesture, TrainState } from '../../../../shared/game.js'
import { knifeTip, supper } from './trainProps.js'
import { cardStroke, step, type WristPose } from './throw.js'

type Dish = ReturnType<typeof supper>[FoodKind]
type Piece = Dish['pieces'][number]
type Seat = { root: Group }
type Pose = { position: Vector3; rotation: Quaternion; palm?: Quaternion; arc?: { from: Pose; to: Pose; u: number } }
type Active = { order: FoodSchedule; route: number[]; time: number }
const dishes = ['herring', 'sausage'] as const
const axis = new Vector3(0, 1, 0)
const right = new Vector3(1, 0, 0)
const down = new Vector3(0, -1, 0)
const gripCenter = new Vector3(-0.036, 0.017, -0.059)
const stabDirection = new Vector3(-0.59, -Math.sqrt(1 - 0.59 ** 2), 0)

// In knife space +Y runs from the butt to the point, +X towards the edge.
function facing(dir: Vector3, edge: Vector3) {
  const y = dir.clone().normalize()
  const z = new Vector3().crossVectors(edge, y).normalize()
  const x = new Vector3().crossVectors(y, z)
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z))
}

function along(pose: Pose, distance: number) {
  return new Vector3(0, distance, 0).applyQuaternion(pose.rotation).add(pose.position)
}

function pivot(point: Vector3, rotation: Quaternion, distance = knifeTip): Pose {
  return { position: point.clone().sub(new Vector3(0, distance, 0).applyQuaternion(rotation)), rotation }
}

// Pivot further down the blade while cutting or piercing. Rotating around
// the wrist alone would sweep the tip through the plate on the return.
function move(a: Pose, b: Pose, t: number, arc: number, center = 0.115): Pose {
  if (t <= 0) return a
  if (t >= 1) return b
  const p = along(a, center).lerp(along(b, center), t)
  p.y += Math.sin(t * Math.PI) * arc
  return { ...pivot(p, a.rotation.clone().slerp(b.rotation, t), center), arc: { from: a, to: b, u: t } }
}

function handoff(a: Seat, b: Seat, facingSide: number): Pose {
  const across = a.root.position.z * b.root.position.z < 0
  const side = Math.sign(a.root.position.z)
  const position = across ? new Vector3(-0.49, 1.116, 0) : new Vector3(0.016, 1.079, side * 0.406)
  const direction = across ? new Vector3(-1, 0.65, 0) : new Vector3(-0.33, 0.81, 0.48 * side)
  return { position, rotation: facing(direction, down.clone().multiplyScalar(facingSide)) }
}

// Each of the two grips has its own wrist orientation. Swivelling the palm
// about the shaft keeps both hands attached while the knife changes owners.
function roll(seat: Seat, pose: Pose, at: number): number {
  // Aiming the wrist independently every frame has a singularity when
  // the blade points straight at the shoulder. Transport the roll around
  // the handle between the two waypoints instead.
  if (pose.arc) {
    const { from, to, u } = pose.arc
    const a = roll(seat, from, at)
    const d = roll(seat, to, at) - a
    return a + Math.atan2(Math.sin(d), Math.cos(d)) * u
  }
  const center = along(pose, at)
  const z = seat.root.localToWorld(new Vector3(-0.222, 1.036, 0.01)).sub(center)
  z.y += 0.186 * (1 - step(0.795, 1.05, center.y)) - 0.165 * step(0.97, 1.16, center.y)
  z.applyQuaternion(pose.rotation.clone().invert())
  return Math.atan2(z.x, z.z) - Math.atan2(-gripCenter.x, -gripCenter.z)
}

// A level hand approaches the near edge of the plate. Steer the point
// around the forearm on the way to the mouth or the next pair of hands.
function cuttingGrip(pose: Pose): Quaternion {
  if (pose.palm) return pose.palm
  const thumb = down.clone().applyQuaternion(pose.rotation)
  const raised = step(0.815, 1.028, pose.position.y)
  const forward = new Vector3(0.12 + 0.97 * step(-0.65, 0, pose.position.x), -0.21 + 0.37 * raised, 1)
  return facing(thumb, forward.cross(thumb))
}

function swing(pose: Pose) {
  if (!pose.arc) return pose
  const { from, to, u } = pose.arc
  // Interpolate the palm first. Slerping the blade alone can carry its
  // axis through the elbow and flip the wrist when eating one's own slice.
  const start = cuttingGrip(from), finish = cuttingGrip(to)
  const palm = start.clone().slerp(finish, u)
  const forward = new Vector3(0, 0, -1).applyQuaternion(start)
    .lerp(new Vector3(0, 0, -1).applyQuaternion(finish), u)
    .addScaledVector(new Vector3(0.36, 0.28, 0), 4 * u * (1 - u)).normalize()
  palm.premultiply(new Quaternion().setFromUnitVectors(new Vector3(0, 0, -1).applyQuaternion(palm), forward))
  const roll = start.invert().multiply(from.rotation).slerp(finish.invert().multiply(to.rotation), u)
  // Clear the bottle neck before bringing the tail towards the table centre.
  const position = pose.position.clone()
  position.z -= 0.075 * 4 * u * (1 - u)
  return { ...pose, position, rotation: palm.clone().multiply(roll), palm }
}

function grasp(seat: Seat, pose: Pose, at: number, reach: number, grip: number, stand: number, cutting: boolean): WristPose {
  const inv = seat.root.quaternion.clone().invert()
  const center = seat.root.worldToLocal(along(pose, at))
  const rotation = cutting ? inv.multiply(cuttingGrip(pose))
    : inv.multiply(pose.rotation).multiply(new Quaternion().setFromAxisAngle(axis, roll(seat, pose, at)))
  const position = center.sub(gripCenter.clone().applyQuaternion(rotation))
  // The two hands see different faces of the same handle during a pass.
  const handleAxis = right.clone().applyQuaternion(pose.rotation)
    .applyQuaternion(seat.root.quaternion.clone().invert()).applyQuaternion(rotation.clone().invert())
  return { position, rotation, reach, grip, stand, scale: 1, curl: 0, opening: 0, gesture: 'knife', gripRadius: 0.014, handleAxis }
}

function skewer(dish: Dish, piece: Piece, slide: number) {
  const tip = piece.home.clone().addScaledVector(right, piece.radius * 0.6)
  tip.z += slide
  return pivot(tip, facing(stabDirection, new Vector3(0, 0, dish.side)))
}

function preparation(dish: Dish, piece: Piece, stab: Pose, times: ReturnType<typeof foodKeyframes>, t: number) {
  const { knifeAt, cutAt, stabAt, liftAt, cuts } = times
  const rest = { position: dish.home, rotation: dish.rest }
  if (t <= knifeAt) return rest
  if (t >= stabAt) {
    const u = cardStroke(stabAt + 135, liftAt, t)
    const position = stab.position.clone().addScaledVector(axis, 0.138 * u)
    return { position, rotation: stab.rotation }
  }
  if (!cuts) return move(rest, stab, cardStroke(knifeAt, stabAt, t), 0.129, 0.15)
  if (piece.tail) {
    // The last serving is already detached. Pick it up whole with the fin.
    const above = { position: stab.position.clone().addScaledVector(axis, 0.086), rotation: stab.rotation }
    if (t <= cutAt) return move(rest, above, cardStroke(knifeAt, cutAt, t), 0.09)
    return move(above, stab, cardStroke(cutAt, stabAt, t), 0)
  }
  const saw = cardStroke(cutAt - 1030, cutAt, t)
  const stroke = Math.sin(saw * Math.PI * 4) * Math.sin(saw * Math.PI)
  const z = piece.home.z - (dish.side * piece.depth) / 2
  const high = {
    position: new Vector3(piece.home.x + 0.146, 0.894, z),
    rotation: facing(new Vector3(-1, -0.078, 0), down),
  }
  if (t < cutAt - 1030) return move(rest, high, cardStroke(knifeAt, cutAt - 1030, t), 0.078)
  const cut = {
    position: new Vector3(piece.home.x + 0.146 + stroke * 0.008, 0.8147, z),
    rotation: facing(new Vector3(-1, 0, 0), down),
  }
  if (t < cutAt) return move(high, cut, saw, 0)
  const slide = cardStroke(cutAt, cutAt + 283, t)
  cut.position.z += 0.021 * dish.side * slide
  return move(cut, stab, cardStroke(cutAt + 145, stabAt, t), 0.118, 0.193)
}

function mouthPoint(seat: Seat, camera?: PerspectiveCamera, lips?: Vector3) {
  if (!camera) return lips?.clone() ?? seat.root.localToWorld(new Vector3(0, 1.139, 0.129))
  const near = camera.localToWorld(new Vector3(0, -0.071, -0.147))
  const local = seat.root.worldToLocal(near)
  local.z = Math.max(0.126, local.z)
  local.x = Math.max(-0.105, Math.min(0.105, local.x))
  return seat.root.localToWorld(local)
}

// The food stays on the steel. Present the unbitten side to the lips,
// advancing only the new edge at each bite, then draw the tip clear.
function feeding(seat: Seat, piece: Piece, stab: Pose, mouth: Vector3, bites: number[], time: number) {
  const towardHand = new Vector3(-0.565, -0.442, 0.698).normalize()
  const lateral = new Vector3(towardHand.z, 0, -towardHand.x).normalize()
  const x = towardHand.clone().multiplyScalar(-stabDirection.x).addScaledVector(lateral, -stabDirection.y)
  const y = towardHand.clone().multiplyScalar(-stabDirection.y).addScaledVector(lateral, stabDirection.x)
  const turn = facing(y, x).premultiply(seat.root.quaternion)
  // Roll the long fin out from under the chin, keeping the skewer axis.
  if (piece.tail) turn.multiply(new Quaternion().setFromAxisAngle(stabDirection, -0.85))
  const rotation = turn.clone().multiply(stab.rotation)
  const phase = (time - bites[0]) * 0.001
  const idle = new Vector3(-0.095 + 0.007 * Math.sin(phase * 3.2), 1.039 + 0.01 * Math.sin(phase * 4.4), 0.343)
  const display = pivot(
    seat.root.localToWorld(idle),
    rotation.clone().multiply(new Quaternion().setFromAxisAngle(right, 0.27 + 0.04 * Math.sin(phase * 3)))
  )
  const i = time < bites[0] + 840 ? 0 : time < bites[1] + 840 ? 1 : 2
  const age = time - bites[i]
  const touch = cardStroke(-736, -69, age) - cardStroke(146, 819, age)
  const distance = [0.6 + 0.84, 0.6 + 0.23, 0.6 - 0.29][i] * piece.radius + 0.008
  const end = mouth.addScaledVector(right.clone().applyQuaternion(turn), distance)
  return move(display, pivot(end, rotation), touch, 0.012, knifeTip)
}

export function food(scene: Scene, lite: boolean, seats: Seat[]) {
  const table = supper(scene, lite)
  const wrists = new Map<number, WristPose>()
  const focus = new Map<number, Vector3>()
  const moving = new Map<FoodKind, Piece>()

  function serve(
    { order, route, time }: Active,
    local: number,
    camera?: PerspectiveCamera,
    lips?: (i: number) => Vector3 | undefined
  ) {
    const dish = table[order.kind]
    const piece = dish.pieces[order.index]
    const times = foodKeyframes(order)
    const { knifeAt, stabAt, liftAt, passAt, bites, returnAt, dropAt, endAt } = times
    const last = route.length - 1
    const eater = route[last]
    const seat = seats[eater]
    const slide = times.cuts ? 0.021 * dish.side : 0
    const stab = skewer(dish, piece, slide)
    const lifted = preparation(dish, piece, stab, times, liftAt)
    const rest = { position: dish.home, rotation: dish.rest }
    const passes = passAt.map((_, j) => handoff(seats[route[j]], seats[route[j + 1]], dish.side))
    const eat = (t: number) =>
      feeding(seat, piece, stab, mouthPoint(seat, eater === local ? camera : undefined, lips?.(eater)), bites, t)
    const first = bites[0] - 736,
      after = bites[2] + 819
    const carry = (pose: Pose) => order.kind === 'herring' ? swing(pose) : pose
    function motion(t: number): Pose {
      if (t < liftAt) return preparation(dish, piece, stab, times, t)
      if (t >= dropAt) return rest
      let previous = lifted
      let from = liftAt
      for (let j = 0; j < last; j++) {
        const to = passAt[j]
        if (t < to + 120) {
          const arc = move(previous, passes[j], cardStroke(from, to - 115, t), 0.064)
          return j === 0 ? carry(arc) : arc
        }
        previous = passes[j]
        from = to + 120
      }
      if (t < first) {
        const arc = move(previous, eat(first), cardStroke(from, first, t), 0.062)
        return last ? arc : carry(arc)
      }
      if (t <= after) return eat(t)
      previous = eat(after)
      from = after
      for (let j = 0; j < last; j++) {
        const to = returnAt[j]
        const next = passes[last - j - 1]
        if (t < to + 120) return move(previous, next, cardStroke(from, to - 115, t), 0.039)
        previous = next
        from = to + 120
      }
      const above = { position: dish.home.clone().addScaledVector(axis, 0.173), rotation: dish.rest }
      if (t <= dropAt - 506) return carry(move(previous, above, cardStroke(from, dropAt - 506, t), 0.046, 0.166))
      return move(above, rest, cardStroke(dropAt - 506, dropAt, t), 0)
    }

    const blade = motion(time)
    dish.knife.position.copy(blade.position)
    dish.knife.quaternion.copy(blade.rotation)
    const bitten = bites.filter((b) => time >= b + 62).length
    piece.bitten(bitten)
    if (time < stabAt) {
      piece.mesh.position.copy(piece.home)
      piece.mesh.position.z += slide * cardStroke(times.cutAt, times.cutAt + 283, time)
      piece.mesh.quaternion.copy(piece.rest)
    } else if (bitten < 3) {
      // Both the point and the bite are sampled at the same server time.
      const turn = blade.rotation.clone().multiply(stab.rotation.clone().invert())
      piece.mesh.position
        .copy(along(blade, knifeTip))
        .addScaledVector(right.clone().applyQuaternion(turn), -piece.radius * 0.6)
      piece.mesh.quaternion.copy(turn).multiply(piece.rest)
    }
    const contact = bites.reduce((sum, b) => sum + step(b - 167, b - 13, time) - step(b + 56, b + 183, time), 0)
    piece.mesh.scale.y = 1 - 0.075 * contact
    moving.set(order.kind, piece)

    for (let j = 0; j < route.length; j++) {
      const i = route[j]
      const entry = j === 0 ? knifeAt : passAt[j - 1]
      const exit = j === 0 ? dropAt : returnAt[last - j]
      const acquire = j === last || time < (passAt[j] + returnAt[last - j - 1]) / 2
      const start = acquire ? entry : returnAt[last - j - 1]
      const finish = j === last || !acquire ? exit : passAt[j]
      const reach = cardStroke(start - 887, start - 57, time) - cardStroke(finish + 61, finish + 851, time)
      if (time < 0 || time >= endAt || reach <= 0) continue
      const grip = cardStroke(start - 304, start + 8, time) - cardStroke(finish - 10, finish + 258, time)
      const palm = time < start ? motion(start) : time > finish ? motion(finish) : blade
      const meal = j !== last ? 0 : cardStroke(first - 736, first, time) - cardStroke(after, after + 723, time)
      const stand = (j === 0 ? 0.8 : 0.67) * reach * (1 - meal)
      const pose = grasp(seats[i], palm, last === 0 ? 0 : j % 2 ? -0.044 : 0.044, reach, grip, stand,
        j === 0 && order.kind === 'herring')
      wrists.set(i, pose)
      const aim = along(palm, 0.15)
      if (meal) aim.lerp(seat.root.localToWorld(new Vector3(-0.048, 1.05, 0.387)), meal)
      focus.set(i, aim)
    }
  }

  function frame(
    players: { id: string }[],
    read: (id: string) => SeatGesture | undefined,
    now: number,
    enabled: boolean,
    state?: TrainState,
    local = -1,
    camera?: PerspectiveCamera,
    lips?: (i: number) => Vector3 | undefined
  ) {
    wrists.clear()
    focus.clear()
    for (const kind of dishes) {
      const dish = table[kind]
      let used = FOOD_PORTIONS[kind] - (state?.food?.[kind] ?? FOOD_PORTIONS[kind])
      let current: Active | undefined
      if (enabled)
        for (const { id } of players) {
          const event = read(id),
            order = event?.food
          if (!order || order.kind !== kind || event?.cancelled) continue
          if (order.startAt === undefined || order.startAt > now) {
            used = Math.min(used, order.index)
            continue
          }
          if (now >= order.endAt) continue
          const route = order.route.map((key) => players.findIndex((p) => p.id === key))
          if (route.length && route.every((i) => seats[i]) && dish.pieces[order.index]) {
            current = { order, route, time: (now - order.startAt) * FOOD_SPEED }
            used = order.index
          }
        }
      const last = moving.get(kind)
      if (last && last !== dish.pieces[current?.order.index ?? -1]) {
        last.reset()
        moving.delete(kind)
      }
      dish.knife.position.copy(dish.home)
      dish.knife.quaternion.copy(dish.rest)
      dish.pieces.forEach((p, i) => {
        p.mesh.visible = i >= used
      })
      if (current) serve(current, local, camera, lips)
    }
  }
  return { frame, wrists, focus }
}
