import * as T from 'three'
import { gsap } from 'gsap'

const pi = Math.PI
// The split sits a touch below the equator, as on the reference render.
const seam = -0.01
const split = Math.acos(seam)
const distance = 9
const elevation = 0.125

function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  return map
}

// A neutral studio: bright ceiling, a large softbox up-left and alternating
// light/dark walls so the steel ring picks up a silver gradient.
function studio(renderer: T.WebGLRenderer) {
  const map = canvasTexture(512, 256, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 256)
    sky.addColorStop(0, '#ffffff')
    sky.addColorStop(0.42, '#eceef0')
    sky.addColorStop(0.56, '#a9acaf')
    sky.addColorStop(0.7, '#5d6063')
    sky.addColorStop(1, '#8d9093')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 512, 256)
    const walls = ctx.createLinearGradient(0, 0, 512, 0)
    const stops: [number, string][] = [
      [0, '#ffffff'],
      [0.1, '#6f7377'],
      [0.24, '#f6f7f8'],
      [0.37, '#8b8f94'],
      [0.5, '#ffffff'],
      [0.62, '#5f6367'],
      [0.75, '#e9ebed'],
      [0.88, '#7c8085'],
      [1, '#ffffff'],
    ]
    stops.forEach(([at, color]) => walls.addColorStop(at, color))
    ctx.globalAlpha = 0.85
    ctx.fillStyle = walls
    ctx.fillRect(0, 92, 512, 72)
    ctx.globalAlpha = 1
    const box = ctx.createRadialGradient(170, 46, 0, 170, 46, 92)
    box.addColorStop(0, '#ffffff')
    box.addColorStop(0.55, '#ffffffcc')
    box.addColorStop(1, '#ffffff00')
    ctx.fillStyle = box
    ctx.fillRect(0, 0, 512, 160)
  })
  map.mapping = T.EquirectangularReflectionMapping
  const pmrem = new T.PMREMGenerator(renderer)
  const target = pmrem.fromEquirectangular(map)
  pmrem.dispose()
  map.dispose()
  return target
}

// Light scattered through the frosted dome. Evaluated in view space so the
// glow stays where the inner light is while the shell rolls around it.
function scatter() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      power: { value: 1 },
      fade: { value: 1 },
      shift: { value: new T.Vector2() },
    },
    vertexShader: `
      varying vec3 n;
      varying float h;
      void main(){
        n=normalMatrix*normal;
        h=position.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n;
      varying float h;
      uniform float power,fade;
      uniform vec2 shift;
      void over(inout vec4 dst,vec3 c,float a){
        dst=vec4(c*a+dst.rgb*(1.-a),a+dst.a*(1.-a));
      }
      void main(){
        vec3 N=normalize(n);
        float edge=1.-clamp(N.z,0.,1.);
        vec4 acc=vec4(0.);
        // Looking into the hollow shell: the flanks fall off before the rim lights up.
        float hollow=smoothstep(.2,.72,edge)*(.55+.45*smoothstep(.7,-.1,N.y));
        over(acc,vec3(.2,.2,.19),.27*hollow*fade);
        // Broad studio highlight on the upper left.
        vec2 q=N.xy-vec2(-.36,.5);
        over(acc,vec3(1.),.2*exp(-dot(q,q)/.07)*fade);
        // Champagne light scattered up from the tray; the core burns to cream-white.
        vec2 p=N.xy-vec2(.1,-.14)-shift;
        float wide=exp(-(p.x*p.x/.3+p.y*p.y/.3));
        float pool=exp(-(p.x*p.x/.12+p.y*p.y/.045));
        float core=exp(-(p.x*p.x/.05+p.y*p.y/.008));
        float band=exp(-max(0.,h)*5.)*smoothstep(.15,.8,N.z);
        float lift=smoothstep(1.,2.6,power);
        float warm=(.36*wide+.2*band+.42*pool)*power+lift*.3;
        float hot=(.8*pool+.6*core)*power+lift*.5*wide;
        vec3 rgb=mix(vec3(1.,.86,.62),vec3(1.,.94,.79),clamp(hot*1.3,0.,1.));
        over(acc,rgb,clamp(warm+hot*.6,0.,1.)*fade);
        // The thick glass edge catches the studio light.
        over(acc,vec3(.92),.95*pow(edge,2.8)*(.5+.5*smoothstep(-.7,.5,N.y-N.x))*fade);
        gl_FragColor=vec4(acc.rgb/max(acc.a,1e-4),acc.a);
        #include <colorspace_fragment>
      }`,
  })
}

function radial(stops: [number, string][], size = 256) {
  return canvasTexture(size, size, (ctx) => {
    const m = size / 2
    const g = ctx.createRadialGradient(m, m, 0, m, m, m)
    stops.forEach(([at, color]) => g.addColorStop(at, color))
    ctx.fillStyle = g
    ctx.fillRect(0, 0, size, size)
  })
}

function capsule(env: T.Texture) {
  const top = new T.Group(),
    bottom = new T.Group()
  const glass = new T.MeshPhysicalMaterial({
    color: 0xbfbfbd,
    emissive: 0x7c7c7a,
    roughness: 0.78,
    clearcoat: 0.1,
    clearcoatRoughness: 0.7,
    sheen: 0.12,
    sheenRoughness: 0.8,
    sheenColor: 0xffffff,
    envMap: env,
    envMapIntensity: 0.18,
    transparent: true,
    opacity: 0.97,
    side: T.DoubleSide,
    depthWrite: false,
  })
  const domeShape = new T.SphereGeometry(1, 128, 64, 0, pi * 2, 0, split)
  const dome = new T.Mesh(domeShape, glass)
  dome.renderOrder = 2
  const glow = scatter()
  const haze = new T.Mesh(domeShape, glow)
  haze.scale.setScalar(1.001)
  haze.renderOrder = 3
  top.add(dome, haze)

  const ceramic = new T.MeshStandardMaterial({
    color: 0xf7f6f1,
    roughness: 0.86,
    envMap: env,
    envMapIntensity: 0.3,
  })
  const bowl = new T.Mesh(new T.SphereGeometry(1, 128, 64, 0, pi * 2, split, pi - split), ceramic)
  const steel = new T.MeshStandardMaterial({
    color: 0xa3a4a3,
    metalness: 1,
    roughness: 0.24,
    envMap: env,
    envMapIntensity: 0.9,
  })
  const half = 0.047
  const band = new T.Mesh(
    new T.LatheGeometry(
      [
        [0.97, -half],
        [1.0, -half],
        [1.014, -half + 0.014],
        [1.014, half - 0.016],
        [0.998, half],
        [0.97, half],
      ].map(([x, y]) => new T.Vector2(x, y)),
      160,
    ),
    steel,
  )
  band.position.y = seam
  // A hairline recess under the ring reads as its contact shadow on the ceramic.
  const groove = new T.Mesh(
    new T.CylinderGeometry(1.0008, 1.0002, 0.014, 160, 1, true),
    new T.MeshBasicMaterial({ color: 0x4d5053, transparent: true, opacity: 0.5 }),
  )
  groove.position.y = seam - half - 0.007
  // The lit tray under the dome: the source of the champagne light.
  const trayMap = radial([
    [0, '#ffffff'],
    [0.45, '#fff6e0'],
    [1, '#fff1d0'],
  ])
  const tray = new T.Mesh(
    new T.CircleGeometry(0.975, 96),
    new T.MeshBasicMaterial({ map: trayMap, transparent: true }),
  )
  tray.rotation.x = -pi / 2
  tray.position.y = seam + half - 0.004
  bottom.add(bowl, groove, band, tray)
  return { top, bottom, glass, glow, ceramic, steel, tray, groove, trayMap }
}

function confetti() {
  const count = 54
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.45,
    metalness: 0.15,
    emissive: 0x4a4a48,
    transparent: true,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(0.05, 0.085), material, count)
  const tones = [0xffffff, 0xd3d6da, 0xf3e3bd, 0xe9ebee, 0xecd8ab, 0xc2c6cb]
  const dummy = new T.Object3D()
  const bits = Array.from({ length: count }, (_, i) => {
    const a = i * 2.39996,
      speed = 2.2 + Math.random() * 5.2
    mesh.setColorAt(i, new T.Color(tones[i % tones.length]))
    return {
      x: Math.cos(a) * speed,
      y: Math.abs(Math.sin(a)) * speed * 0.9 + 3.4,
      z: (Math.random() - 0.35) * 3.4,
      spin: Math.random() * 16 - 8,
      size: 0.7 + Math.random() * 0.7,
    }
  })
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 8
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const life = 2.2
  function update(t: number) {
    mesh.visible = t > 0 && t < life
    if (!mesh.visible) return
    // Closed-form drag + gravity keeps the arcs frame-rate independent.
    const k = 1.5,
      d = (1 - Math.exp(-k * t)) / k
    material.opacity = Math.min(1, (life - t) * 2.2)
    bits.forEach((b, i) => {
      dummy.position.set(b.x * d, seam + b.y * d - (9.5 * (t - d)) / k, 0.4 + b.z * d)
      dummy.rotation.set(t * b.spin, i + t * 5, t * 3 + b.spin)
      dummy.scale.setScalar(b.size)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, material, update }
}

function roundedCard(w: number, h: number, r: number) {
  const s = new T.Shape()
  s.moveTo(-w / 2 + r, -h / 2)
  s.lineTo(w / 2 - r, -h / 2)
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r)
  s.lineTo(w / 2, h / 2 - r)
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2)
  s.lineTo(-w / 2 + r, h / 2)
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r)
  s.lineTo(-w / 2, -h / 2 + r)
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2)
  return new T.ShapeGeometry(s, 10)
}

export interface CapsuleOptions {
  /** Render a still frame: no idle breathing and no pointer easing. */
  still?: boolean
  onFailure: () => void
}

export function createCapsule(canvas: HTMLCanvasElement, { still = false, onFailure }: CapsuleOptions) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) throw new Error('WebGL2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, 1, 0.1, 40)
  camera.position.set(0, Math.sin(elevation) * distance, Math.cos(elevation) * distance)
  camera.lookAt(0, 0, 0)
  const env = studio(renderer)
  const root = new T.Group()
  const { top, bottom, glass, glow, ceramic, steel, tray, groove, trayMap } = capsule(env.texture)
  root.add(bottom, top)

  // Soft studio contact shadow drifting towards the lower right.
  const shadowMap = radial([
    [0, '#3a3d4250'],
    [0.22, '#3a3d4230'],
    [0.5, '#3a3d4213'],
    [0.78, '#3a3d4205'],
    [1, '#3a3d4200'],
  ])
  const shadowMat = new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false })
  const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), shadowMat)
  shadow.rotation.x = -pi / 2
  shadow.scale.set(3.5, 3.8, 1)
  shadow.position.set(0.62, -1.002, 0.1)
  shadow.renderOrder = -2
  const contactMap = radial([
    [0, '#2c2e31cc'],
    [0.3, '#2c2e3180'],
    [0.62, '#2c2e3122'],
    [1, '#2c2e3100'],
  ])
  const contactMat = new T.MeshBasicMaterial({ map: contactMap, transparent: true, depthWrite: false })
  const contact = new T.Mesh(new T.PlaneGeometry(1, 1), contactMat)
  contact.rotation.x = -pi / 2
  contact.scale.set(1.25, 1.5, 1)
  contact.position.set(0.14, -1.001, 0.05)
  contact.renderOrder = -1

  // Flash that leaves the steel ring when the halves let go.
  const flareMap = radial([
    [0, '#ffffffff'],
    [0.25, '#fff6dfcc'],
    [0.6, '#fff1d033'],
    [1, '#fff1d000'],
  ])
  const flareMat = new T.SpriteMaterial({
    map: flareMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  })
  const flare = new T.Sprite(flareMat)
  flare.position.y = seam
  flare.scale.set(3.4, 0.5, 1)
  flare.renderOrder = 6
  const bloomMat = flareMat.clone()
  const bloom = new T.Sprite(bloomMat)
  bloom.position.y = seam + 0.2
  bloom.scale.setScalar(2.2)
  bloom.renderOrder = 5

  const cardMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 })
  const card = new T.Mesh(roundedCard(1.5, 1.86, 0.11), cardMat)
  card.visible = false
  card.renderOrder = 7
  const cardShade = new T.Mesh(
    new T.PlaneGeometry(2.5, 2.9),
    new T.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      depthTest: false,
    }),
  )
  cardShade.position.set(0, -0.12, -0.02)
  cardShade.renderOrder = -1
  card.add(cardShade)

  const pieces = confetti()
  const key = new T.DirectionalLight(0xffffff, 1.4)
  const keyHome = new T.Vector3(-4.8, 5.2, 4.4)
  key.position.copy(keyHome)
  const fill = new T.HemisphereLight(0xffffff, 0xe6e6e4, 1.62)
  scene.add(shadow, contact, root, bloom, flare, card, pieces.mesh, key, fill)

  let unit = 100,
    cardWidth = 300
  function size() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const orb = canvas.parentElement?.querySelector<HTMLElement>('.cps-orb')?.offsetWidth
    const diameter = orb || Math.min(w * 0.463, h * 0.264, 250)
    camera.aspect = w / h
    camera.fov = (360 / pi) * Math.atan((Math.tan(Math.asin(1 / distance)) * h) / diameter)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
    unit = diameter / 2
    cardWidth = Math.min(w * 0.78, h * 0.44, 330)
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  size()

  let timeline: gsap.core.Timeline | undefined
  let disposed = false,
    failed = false
  const target = new T.Vector2(),
    pose = new T.Vector2()
  const motion = { age: 0, twist: 0, eased: 0, shake: 0, power: 1, lift: 0 }
  const clock = new T.Timer()
  function render() {
    if (disposed || failed || document.hidden) return
    clock.update()
    const t = clock.getElapsed()
    pose.lerp(target, still ? 1 : 1 - Math.exp(-clock.getDelta() * 9))
    motion.eased += (motion.twist - motion.eased) * (still ? 1 : 0.22)
    const twist = motion.eased
    if (!timeline) {
      // The ball rolls in place: only the ring and the reflections give it away.
      root.rotation.set(pose.y * 0.16, pose.x * 0.5 + twist * 0.25, -pose.x * 0.085 - twist * 0.05)
      top.rotation.y = twist * 1.2
      top.position.y = Math.abs(twist) * 0.05
      const breath = still ? 0 : 0.055 * Math.sin(t * 1.7)
      glow.uniforms.power.value = 1 + breath + Math.abs(twist) * 0.9
    } else {
      glow.uniforms.power.value = motion.power
    }
    root.position.x = motion.shake * Math.sin(t * 95)
    glow.uniforms.shift.value.set(pose.x * 0.1, -pose.y * 0.07)
    key.position.set(keyHome.x + pose.x * 3.4, keyHome.y - pose.y * 2.2, keyHome.z)
    glass.envMapRotation.y = steel.envMapRotation.y = ceramic.envMapRotation.y = pose.x * 0.9
    steel.envMapRotation.x = pose.y * 0.35
    pieces.update(motion.age)
    renderer.render(scene, camera)
  }
  function lost() {
    if (failed || disposed) return
    failed = true
    queueMicrotask(() => {
      if (!disposed) onFailure()
    })
  }
  renderer.debug.onShaderError = lost
  canvas.addEventListener('webglcontextlost', lost)
  function dispose() {
    if (disposed) return
    disposed = true
    observer.disconnect()
    timeline?.kill()
    timeline = undefined
    gsap.killTweensOf([motion, root.rotation, root.position, top.position, top.rotation])
    renderer.setAnimationLoop(null)
    canvas.removeEventListener('webglcontextlost', lost)
    const resources = new Set<{ dispose(): void }>([trayMap, shadowMap, contactMap, flareMap, env])
    scene.traverse((o) => {
      if (o instanceof T.Mesh) resources.add(o.geometry)
      if (o instanceof T.Mesh || o instanceof T.Sprite) {
        const m = o.material as T.Material | T.Material[]
        ;(Array.isArray(m) ? m : [m]).forEach((x) => resources.add(x))
      }
    })
    pieces.mesh.dispose()
    resources.forEach((r) => r.dispose())
    scene.clear()
    clock.dispose()
    renderer.renderLists.dispose()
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
      target.set(x, y)
    },
    twist(amount: number) {
      motion.twist = amount
    },
    /** snap: halves let go · land: swap in the DOM card · done: scene is empty. */
    play(snap: () => void, land: () => void, done: () => void) {
      if (timeline || disposed) return
      const sign = motion.eased < 0 ? -1 : 1
      const cut = 0.44
      // Land at ~92% of the DOM card so the hand-over reads as one spring.
      const fit = (0.92 * cardWidth * (distance - 1.7)) / (1.5 * unit * distance)
      const fading = [ceramic, steel, tray.material as T.Material, groove.material as T.Material]
      motion.power = glow.uniforms.power.value
      const tl = (timeline = gsap.timeline({ onComplete: done }))
      tl.to(motion, { shake: 0.028, duration: 0.1, ease: 'power1.in' }, 0)
        .to(root.rotation, { z: '+=0.035', duration: 0.045, repeat: 7, yoyo: true, ease: 'sine.inOut' }, 0.04)
        .to(motion, { power: 3.1, duration: cut, ease: 'power2.in' }, 0)
        .to(top.rotation, { y: sign * 0.9, duration: cut, ease: 'power2.in' }, 0)
        .to(top.position, { y: 0.045, duration: cut, ease: 'power2.in' }, 0)
        .to([shadowMat, contactMat], { opacity: 0.6, duration: cut }, 0)
        // Light breaks out of the ring.
        .call(snap, [], cut)
        .set(motion, { shake: 0 }, cut)
        .to(flareMat, { opacity: 1, duration: 0.07 }, cut - 0.03)
        .to(bloomMat, { opacity: 0.85, duration: 0.09 }, cut - 0.03)
        .fromTo(flare.scale, { x: 2.2, y: 0.22 }, { x: 5.6, y: 0.95, duration: 0.5, ease: 'power2.out' }, cut - 0.03)
        .to(bloom.scale, { x: 3.6, y: 3.6, duration: 0.6, ease: 'power2.out' }, cut)
        .to(flareMat, { opacity: 0, duration: 0.46, ease: 'power2.out' }, cut + 0.07)
        .to(bloomMat, { opacity: 0, duration: 0.6, ease: 'power1.out' }, cut + 0.16)
        // The frosted dome unscrews, lifts and dissolves.
        .to(top.position, { y: 2.5, x: sign * 0.22, duration: 0.78, ease: 'power3.out' }, cut)
        .to(top.rotation, { y: sign * 3.6, x: -0.5, z: -sign * 0.3, duration: 0.82, ease: 'power2.out' }, cut)
        .to(glass, { opacity: 0, duration: 0.42, ease: 'power1.in' }, cut + 0.3)
        .to(glow.uniforms.fade, { value: 0, duration: 0.42, ease: 'power1.in' }, cut + 0.3)
        .to(motion, { power: 1.2, duration: 0.5 }, cut + 0.1)
        // The card climbs out of the light.
        .set(card, { visible: true }, cut + 0.1)
        .fromTo(
          card.position,
          { x: 0, y: seam, z: 0 },
          { y: 0, z: 1.7, duration: 0.62, ease: 'power3.out' },
          cut + 0.1,
        )
        .fromTo(
          card.scale,
          { x: 0.2, y: 0.2, z: 1 },
          { x: fit, y: fit, duration: 0.62, ease: 'back.out(1.4)' },
          cut + 0.1,
        )
        .fromTo(card.rotation, { x: -1.1, z: sign * 0.2 }, { x: 0, z: 0, duration: 0.56, ease: 'power2.out' }, cut + 0.1)
        .to(cardMat, { opacity: 1, duration: 0.16 }, cut + 0.1)
        .call(
          () => {
            fading.forEach((m) => {
              m.transparent = true
            })
          },
          [],
          cut + 0.14,
        )
        .to(fading, { opacity: 0, duration: 0.3, ease: 'power1.in' }, cut + 0.15)
        .to(bottom.position, { y: -0.45, duration: 0.4, ease: 'power2.in' }, cut + 0.14)
        .to([shadowMat, contactMat], { opacity: 0, duration: 0.3 }, cut + 0.14)
        .to(motion, { age: 2.2, duration: 2.2, ease: 'none' }, cut + 0.04)
        .call(land, [], cut + 0.7)
        .set(root, { visible: false }, cut + 0.72)
        .to(cardMat, { opacity: 0, duration: 0.14 }, cut + 0.7)
        .to((cardShade.material as T.Material), { opacity: 0, duration: 0.14 }, cut + 0.7)
        .set(card, { visible: false }, cut + 0.86)
    },
  }
}
export type CapsuleStage = ReturnType<typeof createCapsule>
