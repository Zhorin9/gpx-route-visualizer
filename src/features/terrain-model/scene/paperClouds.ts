// PROTOTYPE: clouds as solid things that throw shadows the usual way.
import { BufferAttribute, BufferGeometry, IcosahedronGeometry, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type Material } from 'three'
import { hash, mix } from '../data/noise'
import type { Cloud } from '../light/weather'

const FORMS = 3
const LUMPS = [[0, 0, 0, 0.62], [-0.55, -0.04, 0.12, 0.44], [0.56, -0.02, -0.08, 0.47], [0.2, 0.02, 0.36, 0.4], [-0.95, -0.1, 0, 0.26], [0.98, -0.08, 0.06, 0.28]] as const

// Few and large faces: more of them look like a rock.
const FOLDED = [[0, 0.02, 0, 0.66], [-0.62, -0.05, 0.08, 0.47], [0.66, -0.04, -0.04, 0.5]] as const

function form(k: number, folded: boolean) {
  const position: number[] = [], normal: number[] = [], paint: number[] = []
  ;(folded ? FOLDED : LUMPS).forEach(([x, y, z, r], n) => {
    const ball = new IcosahedronGeometry(1, folded ? 0 : 5).rotateY(folded ? 0.5 + k * 1.1 + n * 0.8 : 0).rotateZ(folded ? 0.3 * (n - 1) : 0)
    const p = ball.getAttribute('position')
    const at = (i: number) => {
      const v = new Vector3().fromBufferAttribute(p, i)
      const key = [v.x, v.y, v.z].map((c) => Math.round(c * 1000))
      const wide = r * mix(0.88, 1.14, hash(n, k, 5)) * (folded ? mix(0.92, 1.12, hash(key[0] + key[1] * 7, key[2], k * 20 + n)) : 1)
      const out = new Vector3(v.x * wide + x * (k % 2 ? -1 : 1), v.y * wide * (folded ? 0.74 : 0.92), v.z * wide * 0.95 + z)
      const floor = -0.16 + y * 0.6
      if (out.y < floor) out.y = floor + (out.y - floor) * 0.08
      return out
    }
    for (let i = 0; i < p.count; i += 3) {
      const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
      const face = b.clone().sub(a).cross(c.clone().sub(a)).normalize()
      const shade = folded ? mix(0.97, 1.05, hash(i, n, k + 40)) : 1
      for (const [q, m] of [[a, 0], [b, 1], [c, 2]] as const) {
        position.push(...q.toArray())
        const round = new Vector3().fromBufferAttribute(p, i + m)
        normal.push(...(folded || face.y < -0.8 ? face : round).toArray())
        paint.push(0, shade, 0)
      }
    }
  })
  const g = new BufferGeometry()
  for (const [name, list] of [['position', position], ['normal', normal], ['paint', paint]] as const) g.setAttribute(name, new BufferAttribute(Float32Array.from(list), 3))
  return g
}

export class PaperClouds {
  readonly meshes: InstancedMesh[] = []

  constructor(material: Material, folded: boolean) {
    for (let k = 0; k < FORMS; k++) {
      const g = form(k, folded)
      for (const [name, size] of [['first', 3], ['second', 3], ['seed', 1], ['shown', 1]] as const) g.setAttribute(name, new InstancedBufferAttribute(new Float32Array(24 * size), size))
      const mesh = new InstancedMesh(g, material, 24)
      mesh.name = 'prop'
      mesh.frustumCulled = false
      this.meshes.push(mesh)
    }
  }

  set(list: readonly { c: Cloud; amount: number }[], colour: readonly number[]) {
    this.meshes.forEach((mesh, k) => {
      const own = list.filter(({ c }) => Math.floor(c.seed * 10) % FORMS === k)
      mesh.count = own.length
      own.forEach(({ c, amount }, i) => {
        const r = c.r * 0.92
        mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(c.x, c.y, c.z), new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), (c.seed - 4.5) * 0.12), new Vector3(r, r, r)))
        mesh.geometry.getAttribute('first').setXYZ(i, colour[0], colour[1], colour[2])
        mesh.geometry.getAttribute('shown').setX(i, amount < 0.45 ? 0 : amount)
      })
      mesh.instanceMatrix.needsUpdate = true
      for (const name of ['first', 'shown']) mesh.geometry.getAttribute(name).needsUpdate = true
    })
  }
}
