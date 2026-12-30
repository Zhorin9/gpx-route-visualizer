import { DynamicDrawUsage, InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3, type BufferGeometry, type Material } from 'three'
import type { Look, Paint, Palette, Prop } from '../looks/look'
import { Hiding, type Eye } from './hiding'

const UP = new Vector3(0, 1, 0)

export const rgb = (colour: string) => [1, 3, 5].map((i) => parseInt(colour.slice(i, i + 2), 16) / 255) as [number, number, number]

function colourOf(palette: Palette, { name, pick }: Paint) {
  const from = palette[name]
  return rgb(typeof from === 'string' ? from : from[Math.min(from.length - 1, Math.floor(pick * from.length))])
}

// Trees, houses and whatever else a look puts on the land: one mesh for each form.
export class Props {
  readonly meshes: InstancedMesh[] = []
  private readonly groups: { mesh: InstancedMesh; props: Prop[]; hiding: Hiding | null }[] = []

  constructor({ forms }: Pick<Look, 'forms'>, props: readonly Prop[], material: Material) {
    for (const [kind, form] of Object.entries(forms)) {
      const own = props.filter((p) => p.kind === kind)
      if (!own.length) continue
      const geometry = form()
      const attribute = (name: string, size: number) => geometry.setAttribute(name, new InstancedBufferAttribute(new Float32Array(own.length * size), size))
      attribute('first', 3)
      attribute('second', 3)
      attribute('seed', 1)
      attribute('shown', 1)
      const shown = geometry.getAttribute('shown') as InstancedBufferAttribute
      shown.setUsage(DynamicDrawUsage)
      shown.array.fill(1)
      own.forEach((p, i) => geometry.getAttribute('seed').setX(i, p.seed))
      const mesh = new InstancedMesh(geometry, material, own.length)
      mesh.frustumCulled = false
      this.meshes.push(mesh)
      this.groups.push({ mesh, props: own, hiding: null })
    }
  }

  // `line` holds x, y, z of the ride. The heights are those of the usual land; the shader raises them.
  settle(heightAt: (x: number, z: number) => number, line: Float32Array) {
    const matrix = new Matrix4()
    const turn = new Quaternion()
    for (const group of this.groups) {
      const standing = group.props.map((p) => ({ x: p.x, z: p.z, y: heightAt(p.x, p.z), tall: p.tall, wide: p.wide }))
      group.props.forEach((p, i) => {
        matrix.compose(new Vector3(p.x, standing[i].y, p.z), turn.setFromAxisAngle(UP, p.turn), new Vector3(...p.size))
        group.mesh.setMatrixAt(i, matrix)
      })
      group.mesh.instanceMatrix.needsUpdate = true
      group.hiding = group.props.some((p) => p.stays) ? null : new Hiding(standing, line)
    }
  }

  colour(palette: Palette) {
    for (const { mesh, props } of this.groups) {
      const [first, second] = ['first', 'second'].map((name) => mesh.geometry.getAttribute(name))
      props.forEach((p, i) => {
        first.setXYZ(i, ...colourOf(palette, p.paint[0]))
        second.setXYZ(i, ...colourOf(palette, p.paint[1]))
      })
      first.needsUpdate = second.needsUpdate = true
    }
  }

  // Clears the view of the ride from here.
  look(eye: Eye, raise: number) {
    for (const { mesh, hiding } of this.groups) {
      const shown = mesh.geometry.getAttribute('shown') as InstancedBufferAttribute
      hiding?.shown(eye, shown.array as Float32Array, raise)
      shown.needsUpdate = true
    }
  }

  get geometries(): BufferGeometry[] {
    return this.meshes.map((m) => m.geometry)
  }

  dispose() {
    for (const mesh of this.meshes) {
      mesh.geometry.dispose()
      mesh.dispose()
    }
  }
}
