import { DynamicDrawUsage, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import { hash, mix } from '../data/noise'
import { FIRST, Form, type Vec3 } from '../looks/form'
import { MOST_CLOUDS, type StandingCloud } from './clouds'
import { rgb } from './props'

const SHAPES = 3
const UP = new Vector3(0, 1, 0)
// Of the bottom, in parts of half the width.
const FLOOR = -0.16
// Few and large faces: more of them look like a rock. x, y, z and size.
const LUMPS = [[0, 0.02, 0, 0.66], [-0.62, -0.05, 0.08, 0.47], [0.66, -0.04, -0.04, 0.5]] as const

function shape(k: number): BufferGeometry {
  const form = new Form()
  LUMPS.forEach(([x, y, z, size], n) => {
    const ball = new IcosahedronGeometry(1, 0).rotateY(0.5 + k * 1.1 + n * 0.8).rotateZ(0.3 * (n - 1))
    const corners = ball.getAttribute('position')
    const r = size * mix(0.88, 1.14, hash(n, k, 5))
    const at = (i: number) => {
      const v = new Vector3().fromBufferAttribute(corners, i)
      const [a, b, c] = v.toArray().map((value) => Math.round(value * 1000))
      const wide = r * mix(0.92, 1.12, hash(a + b * 7, c, k * 20 + n))
      const p = new Vector3(v.x * wide + x * (k % 2 ? -1 : 1), v.y * wide * 0.74, v.z * wide * 0.95 + z)
      const floor = FLOOR + y * 0.6
      if (p.y < floor) p.y = floor + (p.y - floor) * 0.08
      return p
    }
    for (let i = 0; i < corners.count; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
      const normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      form.triangle(a.toArray() as Vec3, b.toArray() as Vec3, c.toArray() as Vec3, normal.toArray() as Vec3, FIRST, mix(0.97, 1.05, hash(i, n, k + 40)))
    }
    ball.dispose()
  })
  return form.geometry()
}

// Clouds folded from paper: things like any others, with shadows of their own.
export class PaperClouds {
  readonly meshes: InstancedMesh[]

  constructor(material: Material) {
    this.meshes = Array.from({ length: SHAPES }, (_, k) => {
      const geometry = shape(k)
      for (const [name, size] of [['first', 3], ['second', 3], ['seed', 1], ['shown', 1]] as const) geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(MOST_CLOUDS * size), size).setUsage(DynamicDrawUsage))
      const mesh = new InstancedMesh(geometry, material, MOST_CLOUDS)
      mesh.name = 'prop'
      mesh.frustumCulled = false
      return mesh
    })
  }

  // `raise` is what the land is stretched by, and its things with it.
  set(list: readonly StandingCloud[], colour: string, raise: number) {
    const paper = rgb(colour)
    this.meshes.forEach((mesh, k) => {
      const own = list.filter((c) => Math.floor(c.seed * 90) % SHAPES === k)
      const [first, shown] = ['first', 'shown'].map((name) => mesh.geometry.getAttribute(name))
      mesh.count = own.length
      own.forEach((c, i) => {
        const r = c.r * 0.92
        mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(c.x, c.y / raise, c.z), new Quaternion().setFromAxisAngle(UP, (c.seed - 0.5) * 1.1), new Vector3(r, r, r)))
        first.setXYZ(i, ...paper)
        shown.setX(i, c.amount)
      })
      mesh.instanceMatrix.needsUpdate = first.needsUpdate = shown.needsUpdate = true
    })
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
  }
}
