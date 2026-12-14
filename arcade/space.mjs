import * as THREE from 'three'
import { W, H } from './print.mjs'

export const vw = 1420,
  vh = 856,
  depth = 2150
// Both renderers use the same camera, pose and inverse ray projection.
export function cardSpace() {
  const camera = new THREE.PerspectiveCamera(
    (2 * Math.atan(vh / 2 / depth) * 180) / Math.PI,
    vw / vh,
    10,
    4000
  )
  camera.position.z = depth
  camera.updateMatrixWorld()
  const group = new THREE.Group()
  const cast = new THREE.Raycaster(),
    v = new THREE.Vector2(),
    point = new THREE.Vector3()
  const inverse = new THREE.Matrix4(),
    ray = new THREE.Ray()
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), -1)
  return {
    camera,
    group,
    pose(tilt, deal) {
      group.rotation.set(
        0.04 - tilt.y * 0.115,
        -0.025 + tilt.x * 0.19 + deal * 1.35,
        0.018 - tilt.x * 0.04 - deal * 0.095
      )
      group.position.set(deal * 185, 8 - deal * 55, -deal * 500)
      group.updateMatrixWorld()
    },
    point(x, y) {
      cast.setFromCamera(v.set(x * 2 - 1, 1 - y * 2), camera)
      inverse.copy(group.matrixWorld).invert()
      ray.copy(cast.ray).applyMatrix4(inverse)
      if (!ray.intersectPlane(plane, point)) return null
      return { x: point.x + W / 2, y: H / 2 - point.y }
    },
    css(scale) {
      // CSS has a downward y axis and uses CSS pixels, so conjugate the
      // model transform by the scale and reflection before projecting it.
      const units = new THREE.Matrix4().makeScale(scale, -scale, scale)
      const matrix = units.clone().multiply(group.matrixWorld).multiply(units.invert())
      return 'perspective(' + depth * scale + 'px) matrix3d(' + matrix.elements.join(',') + ')'
    },
  }
}
