import * as T from 'three'
import { gsap } from 'gsap'

const pi = Math.PI
export type Variant = 'silver' | 'black'

// Pouch-only UV windows in the supplied 756 × 1344 studio photographs.
const layouts = {
  silver: { left: 185, top: 378, width: 386, height: 588, cut: 79, notch: 79 },
  black: { left: 183, top: 398, width: 390, height: 542, cut: 79, notch: 51 },
}

function surface(photo: HTMLImageElement, variant: Variant) {
  const { left, top, width, height } = layouts[variant]
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const ctx = c.getContext('2d')!
  ctx.drawImage(photo, left, top, width, height, 0, 0, width, height)
  // The raised silver lettering is part of the print. Derive a relief channel
  // from its luminance, leaving the surrounding unprinted foil smooth.
  const pixels = ctx.getImageData(0, 0, width, height).data
  const luma = (u: number, v: number) => {
    const x = Math.round(u * (width - 1)),
      y = Math.round((1 - v) * (height - 1))
    return pixels[4 * (y * width + x)] / 255
  }
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return { texture, luma }
}

function cardPrint(black: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 660
  canvas.height = 964
  const c = canvas.getContext('2d')!
  c.fillStyle = black ? '#1b1c20' : '#e6e5e2'
  c.fillRect(0, 0, 660, 964)
  c.fillStyle = black ? '#dfdfdf' : '#1a1b1d'
  c.textAlign = 'center'
  c.font = 'bold 72px "Pretendard Variable","Apple SD Gothic Neo",sans-serif'
  c.fillText('EDU Gift', 330, 505)
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  return texture
}

// Diagonal ridges taper away from the clamped seams. The same height
// field is evaluated on both sides of the tear to avoid an open seam.
function folds(along: number, inward: number) {
  if (inward < 0 || inward > 0.27) return 0
  let z = 0
  for (let i = 0; i < 9; i++) {
    const centre = 0.088 + i * 0.103 + 0.029 * Math.sin(i * 21)
    const d = (along - centre - inward * 0.58 * Math.cos(13.3 * i)) / (0.013 + inward * 0.16)
    z += 0.027 * d * Math.exp(-d * d - inward * (10 + 5 * Math.sin(i * 6.7)))
  }
  return z
}

function pouch(strip: boolean, side: number, variant: Variant, luma: (u: number, v: number) => number) {
  const spec = layouts[variant],
    dark = variant === 'black'
  const H = (2 * spec.height) / spec.width
  const seam = 1 - spec.cut / spec.height
  const g = new T.PlaneGeometry(2, H, 160, strip ? 44 : 184)
  const { position, uv } = g.attributes
  const smooth = T.MathUtils.smoothstep
  for (let i = 0; i < position.count; i++) {
    const v = strip ? seam + uv.getY(i) * (1 - seam) : uv.getY(i) * seam
    const t = 1 - v
    const notch = Math.max(0, 1 - Math.abs(t * spec.height - spec.notch) / 5.5)
    const inset = (dark ? 6 : 4.6) * Math.sin(pi * t) ** 2 + (dark ? 8 : 10) * notch
    const u = (uv.getX(i) * (spec.width - 2 * inset) + inset) / spec.width
    const x = 2 * u - 1
    const dx = Math.min(u, 1 - u) - 0.061
    const dy = Math.min(t - (dark ? 0.186 : 0.08), v - (dark ? 0.051 : 0.073))
    const edge = Math.min(v, t)
    const sealed = edge < (dark ? 0.05 : 0.073)
    const pressure = smooth(dx, 0, 0.067) * smooth(dy, 0, 0.058)
    const pillow = 0.16 * pressure * Math.pow(Math.sin(pi * u) * Math.sin(pi * v), 0.35)
    const wrinkles = (folds(t, dx) + folds(u, dy)) * smooth(dx, 0, 0.018) * smooth(dy, 0, 0.015)
    const crimp = sealed
      ? 0.0025 * Math.cos(edge * spec.height * (dark ? 2.15 : 0.97)) * (dark ? Math.cos(2 * pi * 119 * u) : 1)
      : 0
    const value = luma(u, v)
    const emboss =
      dark && Math.abs(v - 0.49) < 0.06 && Math.abs(x) < 0.61 ? 0.005 * smooth(value, 0.36, 0.78) : 0
    const relief = 0.012 * (value - 0.5) * smooth(Math.max(Math.abs(x), Math.abs(v - 0.5) * 2), 0.62, 0.88)
    const z = side * Math.max(0.001, 0.009 + pillow + wrinkles + crimp + emboss + relief)
    // Preserve the front elevation exactly under the perspective camera at rest.
    const project = 1 - Math.max(0, z) / 7
    position.setXYZ(i, x * project, H * (v - 0.5) * project, z)
    uv.setXY(i, u, v)
  }
  g.computeVertexNormals()
  return g
}

const vertexShader = `
uniform float uTear,uDirection,uStrip,uSeam;
varying vec3 vPos,vNormal;
varying vec2 vUv;
void main(){
  vUv=uv;
  vNormal=normalMatrix*normal;
  vec3 p=position;
  if(uStrip>.5){
    float d=max(0.,2.*uTear-1.-p.x*uDirection);
    // Roll around a moving cylindrical hinge, then lift the loose tail.
    float r=.235;
    float arc=min(d/r,2.24);
    float tail=d-arc*r;
    p.x+=uDirection*(d-r*sin(arc)-tail*cos(arc))*.48;
    p.z+=r*(1.-cos(arc))+tail*sin(arc)*.32;
    p.y+=.33*d+.045*sin(6.*d)+.15*d*(uv.y-uSeam);
  }
  vec4 mv=modelViewMatrix*vec4(p,1.);
  vPos=mv.xyz;
  gl_Position=projectionMatrix*mv;
}`

const fragmentShader = `
uniform sampler2D uInk;
uniform float uBack,uStrip,uDark,uTear;
uniform vec2 uLight;
varying vec3 vPos,vNormal;
varying vec2 vUv;
void main(){
  vec3 N=normalize(vNormal);
  if(uStrip>.5) N=normalize(cross(dFdx(vPos),dFdy(vPos)));
  vec3 V=normalize(-vPos);
  vec3 R=reflect(-V,N);
  float x=R.x+.45*R.y;
  float shift=dot(uLight,vec2(.45,-.24));
  float roll=uStrip*min(1.,uTear*5.);
  // The diffuse map contains the fixed key light. Add only the change
  // of the broad softbox reflection so the neutral view stays calibrated.
  float spec=exp(-5.*pow(abs(x+shift-.31),2.))-exp(-5.*pow(abs(x-.31),2.));
  vec3 diffuse=texture2D(uInk,vUv).rgb;
  vec3 metal=mix(diffuse,vec3(mix(.48,.042,uDark)),uBack);
  float brush=fract(sin(floor(vUv.y*880.)*63.17)*417.45)-.5;
  metal*=1.+.22*spec+.045*brush*abs(shift);
  metal+=vec3(mix(.033,.009,uDark)*spec);
  metal+=vec3(roll*.15*pow(max(0.,R.z),12.));
  gl_FragColor=vec4(max(metal,vec3(0.)),1.);
  #include <colorspace_fragment>
}`

function shafts(H: number, seam: number) {
  const group = new T.Group()
  const material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
    uniforms: { power: { value: 0 } },
    vertexShader: `varying vec2 vUv;
    void main(){ vUv=uv; vec3 p=position; p.x*=.15+uv.y; p.y+=1.65;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
    fragmentShader: `varying vec2 vUv;uniform float power;
    void main(){float a=pow(1.-vUv.y,2.)*sin(vUv.x*3.14159);
    gl_FragColor=vec4(vec3(1.),a*power);}`,
  })
  const geo = new T.PlaneGeometry(1, 3.3)
  for (let i = -7; i <= 7; i++) {
    const ray = new T.Mesh(geo, material)
    ray.position.set(i * 0.105, 0, 0.17)
    ray.rotation.set(Math.sin(i * 3) * 0.28, 0, -i * 0.085)
    ray.scale.x = i % 3 === 0 ? 1.3 : 0.52
    ray.frustumCulled = false
    group.add(ray)
  }
  group.position.y = H * (seam - 0.5)
  return { group, power: material.uniforms.power }
}

export function confetti() {
  const count = 60
  const mesh = new T.InstancedMesh(
    new T.PlaneGeometry(0.035, 0.061),
    new T.MeshStandardMaterial({
      side: T.DoubleSide,
      roughness: 0.26,
      metalness: 0.36,
    }),
    count,
  )
  const dummy = new T.Object3D()
  const bits = Array.from({ length: count }, (_, i) => {
    const a = i * 2.4,
      speed = 3 + Math.random() * 8
    mesh.setColorAt(i, new T.Color([0xb5b6b7, 0xffffff, 0x37383a, 0x8e9093][i % 4]))
    return {
      x: Math.cos(a) * speed,
      y: Math.sin(a) * speed + 3,
      z: (Math.random() - 0.45) * 4,
      spin: Math.random() * 24 - 12,
    }
  })
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  function update(t: number) {
    mesh.visible = t > 0 && t < 2
    if (!mesh.visible) return
    // Closed-form linear air resistance and gravity keep trajectories frame-rate independent.
    const k = 1.35,
      d = (1 - Math.exp(-k * t)) / k
    bits.forEach((b, i) => {
      dummy.position.set(b.x * d, b.y * d - (16 * (t - d)) / k, b.z * d)
      dummy.rotation.set(t * b.spin, i + t * 8, t * 5 + b.spin)
      dummy.scale.set(1, i % 4 === 0 ? 1.55 : 1, 1).multiplyScalar(Math.min(1, (2 - t) * 3))
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, update }
}

interface Sequence {
  empty: boolean
  peel: (t: number) => void
  snap: () => void
  land: () => void
  done: () => void
}

export function createStage(
  canvas: HTMLCanvasElement,
  fail: () => void,
  variant: Variant,
  photo: HTMLImageElement,
) {
  const spec = layouts[variant],
    dark = variant === 'black'
  const H = (2 * spec.height) / spec.width,
    seam = 1 - spec.cut / spec.height
  const lightOffset = new T.Vector2()
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!gl) throw new Error('WebGL2 unavailable')
  const { texture: ink, luma } = surface(photo, variant)
  const renderer = new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio))
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(35, 1, 0.1, 35)
  camera.position.z = 7
  const pouchGroup = new T.Group(),
    body = new T.Group(),
    strip = new T.Group()
  const back = cardPrint(dark)
  const tear = { value: 0 },
    direction = { value: 1 }
  for (const top of [false, true]) {
    for (const side of [-1, 1]) {
      const mat = new T.ShaderMaterial({
        vertexShader,
        fragmentShader,
        side: T.DoubleSide,
        uniforms: {
          uInk: { value: ink },
          uSeam: { value: seam },
          uDark: { value: dark ? 1 : 0 },
          uLight: { value: lightOffset },
          uTear: tear,
          uDirection: direction,
          uBack: { value: side < 0 ? 1 : 0 },
          uStrip: { value: top ? 1 : 0 },
        },
      })
      const mesh = new T.Mesh(pouch(top, side, variant, luma), mat)
      mesh.frustumCulled = false
      ;(top ? strip : body).add(mesh)
    }
  }
  const beam = shafts(H, seam)
  pouchGroup.add(body, strip, beam.group)
  const card = new T.Group()
  const face = new T.PlaneGeometry(1.65, 2.41)
  const reverse = new T.Mesh(face, new T.MeshBasicMaterial({ map: back }))
  reverse.position.z = 0.012
  const front = new T.Mesh(face, new T.MeshBasicMaterial({ color: 0xffffff }))
  front.rotation.y = pi
  front.position.z = -0.012
  const spine = new T.Mesh(new T.BoxGeometry(1.66, 2.42, 0.021), new T.MeshBasicMaterial({ color: 0xa7a9ab }))
  card.add(reverse, front, spine)
  card.visible = false
  const foil = confetti()
  const light = new T.DirectionalLight(0xffffff, 3)
  light.position.set(-2, 4, 6)
  scene.add(pouchGroup, card, foil.mesh, light, new T.HemisphereLight(0xffffff, 0xbbbbba, 2))
  const flash = new T.Mesh(
    new T.PlaneGeometry(20, 20),
    new T.MeshBasicMaterial({
      transparent: true,
      opacity: 0,
      depthTest: false,
      depthWrite: false,
    }),
  )
  flash.renderOrder = 10
  scene.add(flash)
  let dirty = true
  let packWidth = 0
  const size = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    packWidth =
      canvas.parentElement?.querySelector<HTMLElement>('.zp-stage')?.getBoundingClientRect().width ||
      packWidth ||
      Math.min(w * 0.76, 338)
    const pw = packWidth
    camera.aspect = w / h
    camera.fov = (2 * Math.atan(h / (pw * 7)) * 180) / pi
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    dirty = true
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  size()
  const pose = { x: 0, y: 0 },
    fx = { age: 0 }
  let timeline: gsap.core.Timeline | undefined
  let disposed = false,
    broken = false
  function lost() {
    if (disposed || broken) return
    broken = true
    queueMicrotask(() => {
      if (!disposed) fail()
    })
  }
  canvas.addEventListener('webglcontextlost', lost)
  renderer.debug.onShaderError = lost
  const clock = new T.Timer()
  function render() {
    if (disposed || broken || document.hidden) return
    clock.update()
    if (!timeline) {
      const delta = Math.abs(pose.x - lightOffset.x) + Math.abs(pose.y - lightOffset.y)
      if (!dirty && delta < 0.0001) return
      dirty = false
      const smooth = 1 - Math.exp(-clock.getDelta() * 11)
      lightOffset.x += (pose.x - lightOffset.x) * smooth
      lightOffset.y += (pose.y - lightOffset.y) * smooth
    }
    foil.update(fx.age)
    beam.group.visible = beam.power.value > 0
    flash.visible = flash.material.opacity > 0
    renderer.render(scene, camera)
  }
  function dispose() {
    if (disposed) return
    disposed = true
    observer.disconnect()
    timeline?.kill()
    renderer.setAnimationLoop(null)
    canvas.removeEventListener('webglcontextlost', lost)
    const resources = new Set<T.Material | T.BufferGeometry | T.Texture>([ink, back])
    scene.traverse((obj) => {
      if (obj instanceof T.Mesh) {
        resources.add(obj.geometry)
        resources.add(obj.material)
      }
    })
    foil.mesh.dispose()
    resources.forEach((resource) => resource.dispose())
    clock.dispose()
    renderer.clear()
    renderer.dispose()
  }
  try {
    render()
    renderer.setAnimationLoop(render)
  } catch (error) {
    dispose()
    throw error
  }
  return {
    dispose,
    tilt(x: number, y: number) {
      pose.x = x
      pose.y = y
    },
    peel(t: number, dir: number) {
      dirty = true
      tear.value = t
      direction.value = dir || 1
    },
    play(events: Sequence) {
      front.material.color.set(dark && events.empty ? 0x202124 : 0xffffff)
      const dir = direction.value
      const delay = (1 - tear.value) * 0.39
      const cut = delay + 0.07,
        impact = cut + 1.02
      const tl = (timeline = gsap.timeline({ onComplete: events.done }))
      tl.to(
        tear,
        { value: 1, duration: delay, ease: 'power1.inOut', onUpdate: () => events.peel(tear.value) },
        0,
      )
        .to(lightOffset, { x: 0, y: 0, duration: Math.max(0.065, delay) }, 0)
        .call(events.snap, [], delay)
        .to(camera.position, { z: 6.6, duration: 0.07 }, delay)
        .to(flash.material, { opacity: dark ? 0.06 : 0.15, duration: 0.05 }, delay)
        .to(flash.material, { opacity: 0, duration: 0.19 }, cut)
        .to(camera.position, { z: 7, duration: 0.4, ease: 'power2.out' }, cut)
        .to(strip.position, { x: dir * 4.3, y: 4, z: 1.45, duration: 0.51, ease: 'power2.in' }, cut)
        .to(strip.rotation, { x: 3.3, y: dir * 3.1, z: -dir * 4.5, duration: 0.51, ease: 'power1.in' }, cut)
        .to(beam.power, { value: 0.42, duration: 0.085 }, cut)
        .to(beam.power, { value: 0, duration: 0.46 }, cut + 0.085)
        .to(body.position, { y: -0.14, duration: 0.085 }, cut)
        .to(body.position, { y: -6.6, z: -1, duration: 0.57, ease: 'power2.in' }, cut + 0.085)
        .to(body.rotation, { z: -0.19, duration: 0.53 }, cut + 0.14)
        .set(card, { visible: true }, cut + 0.04)
        .set(card.position, { y: dark ? -0.24 : -0.09 }, cut + 0.04)
        .to(card.position, { y: 1.04, duration: 0.36, ease: 'power2.out' }, cut + 0.04)
        .to(card.position, { z: 1.1, duration: 0.36 }, cut + 0.4)
        .to(card.rotation, { y: pi, x: 0, z: 0, duration: 0.69, ease: 'power2.inOut' }, cut + 0.33)
        .to(card.position, { y: 0, duration: 0.62, ease: 'power2.inOut' }, cut + 0.4)
        .to(card.scale, { x: 1.25, y: 1.25, duration: 0.18, ease: 'power2.out' }, impact - 0.18)
        .to(card.position, { z: 0, duration: 0.18 }, impact - 0.18)
        .to(flash.material, { opacity: dark ? 0.09 : 0.32, duration: 0.06 }, impact - 0.06)
        .set(card, { visible: false }, impact)
        .set(pouchGroup, { visible: false }, impact)
        .call(events.land, [], impact)
        .to(flash.material, { opacity: 0, duration: 0.21 }, impact)
        .to(fx, { age: 2, duration: 2, ease: 'none' }, impact)
    },
  }
}
export type ZipStage = ReturnType<typeof createStage>
