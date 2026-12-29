import * as T from 'three'
import { gsap } from 'gsap'

const pi = Math.PI
// The split sits a touch below the equator, as on the reference render.
const seam = -0.01
const split = Math.acos(seam)
const distance = 9
const elevation = 0.125
const CARD_W = 1.5
const CARD_H = 1.88
const CARD_R = 0.125
const CARD_DEPTH = 0.022
const LAND_Z = 1.7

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
  const count = 68
  const material = new T.MeshStandardMaterial({
    side: T.DoubleSide,
    roughness: 0.36,
    metalness: 0.25,
    emissive: 0x524e45,
    transparent: true,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(0.052, 0.088), material, count)
  const tones = [0xffffff, 0xf7e7c4, 0xd8dce1, 0xfff5dc, 0xe8d09e, 0xc9cdd3]
  const dummy = new T.Object3D()
  const bits = Array.from({ length: count }, (_, i) => {
    // First 44 burst with the capsule pop; remaining 24 accent the 180° card flip.
    const stage = i < 44 ? 0 : 1
    const a = i * 2.39996
    const speed = stage === 0 ? 2.1 + Math.random() * 4.8 : 2.6 + Math.random() * 4.6
    mesh.setColorAt(i, new T.Color(tones[i % tones.length]))
    return {
      stage,
      x: Math.cos(a) * speed,
      y: Math.abs(Math.sin(a)) * speed * 0.85 + (stage === 0 ? 3.5 : 2.8),
      z: (Math.random() - 0.35) * 3.0 + (stage === 1 ? 1.1 : 0.4),
      spin: Math.random() * 14 - 7,
      flutter: Math.random() * 6 + 3,
      size: 0.65 + Math.random() * 0.72,
    }
  })
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 9
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const life = 2.35
  function update(age0: number, age1: number) {
    const active0 = age0 > 0 && age0 < life
    const active1 = age1 > 0 && age1 < life
    mesh.visible = active0 || active1
    if (!mesh.visible) return
    const k = 1.55
    const fade0 = active0 ? Math.min(1, (life - age0) * 1.9) : 0
    const fade1 = active1 ? Math.min(1, (life - age1) * 1.9) : 0
    material.opacity = Math.max(fade0, fade1)
    bits.forEach((b, i) => {
      const t = b.stage === 0 ? age0 : age1
      if (t <= 0 || t >= life) {
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        return
      }
      const d = (1 - Math.exp(-k * t)) / k
      const fade = Math.min(1, (life - t) * 2.1)
      const sway = Math.sin(t * b.flutter + i) * 0.08 * t
      dummy.position.set(
        b.x * d + sway,
        (b.stage === 0 ? seam : 0.2) + b.y * d - (8.8 * (t - d)) / k,
        b.z * d + (b.stage === 1 ? 1.2 : 0.4),
      )
      dummy.rotation.set(t * b.spin, i + t * 4.5, t * 2.8 + b.spin)
      dummy.scale.setScalar(b.size * fade)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, material, update }
}

function roundedShape(w: number, h: number, r: number) {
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
  return s
}

function normalizedCardFace(w: number, h: number, r: number) {
  const g = new T.ShapeGeometry(roundedShape(w, h, r), 12)
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + w / 2) / w
    uv[i * 2 + 1] = (pos.getY(i) + h / 2) / h
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}

function cardBackTexture() {
  const map = canvasTexture(640, 800, (ctx) => {
    // Warm pearl-ceramic gradient echoing the frosted capsule.
    const bg = ctx.createLinearGradient(0, 0, 640, 800)
    bg.addColorStop(0, '#fcfbf9')
    bg.addColorStop(0.5, '#f6f4ee')
    bg.addColorStop(1, '#eeece6')
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, 640, 800)

    // Subtle champagne aura in the center.
    const glow = ctx.createRadialGradient(320, 390, 20, 320, 390, 340)
    glow.addColorStop(0, 'rgba(255, 237, 198, 0.48)')
    glow.addColorStop(0.55, 'rgba(255, 241, 212, 0.16)')
    glow.addColorStop(1, 'rgba(255, 241, 212, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, 640, 800)

    // Delicate inset hairline frame.
    const pad = 34
    const rr = 34
    ctx.strokeStyle = 'rgba(23, 24, 26, 0.08)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(pad, pad, 640 - pad * 2, 800 - pad * 2, rr)
    ctx.stroke()

    // Subtle 4-point starlight mark above the wordmark.
    ctx.save()
    ctx.translate(320, 322)
    ctx.fillStyle = '#c8b48a'
    ctx.beginPath()
    ctx.moveTo(0, -18)
    ctx.quadraticCurveTo(3, -3, 18, 0)
    ctx.quadraticCurveTo(3, 3, 0, 18)
    ctx.quadraticCurveTo(-3, 3, -18, 0)
    ctx.quadraticCurveTo(-3, -3, 0, -18)
    ctx.closePath()
    ctx.fill()
    ctx.restore()

    // Crisp EDU Gift emblem.
    ctx.fillStyle = '#17181a'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 54px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif'
    ctx.fillText('EDU Gift', 320, 404)

    // Subtle micro caption.
    ctx.fillStyle = '#8b8e93'
    ctx.font = '600 18px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif'
    ctx.fillText('GIFT CAPSULE', 320, 462)
  })
  map.anisotropy = 4
  return map
}

function sheenMaterial() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      sweep: { value: -0.6 },
      alpha: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float sweep, alpha;
      void main() {
        float diag = vUv.x * 0.72 + (1.0 - vUv.y) * 0.55;
        float band = exp(-pow((diag - sweep) / 0.14, 2.0));
        float core = exp(-pow((diag - sweep) / 0.055, 2.0));
        vec3 col = mix(vec3(1.0, 0.95, 0.84), vec3(1.0), core);
        float a = (band * 0.42 + core * 0.35) * alpha;
        gl_FragColor = vec4(col, a);
      }`,
  })
}

function buildCard(env: T.Texture, shadowMap: T.Texture) {
  const group = new T.Group()
  group.visible = false

  // Extruded bevelled metallic-champagne rim for real 3D thickness during the flip.
  const rimGeo = new T.ExtrudeGeometry(roundedShape(CARD_W - 0.012, CARD_H - 0.012, CARD_R), {
    depth: CARD_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 12,
  })
  rimGeo.translate(0, 0, -CARD_DEPTH / 2)
  const rimMat = new T.MeshStandardMaterial({
    color: 0xe6e1d6,
    metalness: 0.65,
    roughness: 0.3,
    envMap: env,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0,
  })
  const rim = new T.Mesh(rimGeo, rimMat)
  rim.renderOrder = 7

  const faceGeo = normalizedCardFace(CARD_W, CARD_H, CARD_R)
  const backMap = cardBackTexture()
  const backMat = new T.MeshPhysicalMaterial({
    map: backMap,
    roughness: 0.36,
    metalness: 0.04,
    clearcoat: 0.5,
    clearcoatRoughness: 0.28,
    envMap: env,
    envMapIntensity: 0.5,
    transparent: true,
    opacity: 0,
  })
  const backFace = new T.Mesh(faceGeo, backMat)
  backFace.position.z = CARD_DEPTH / 2 + 0.008
  backFace.renderOrder = 7

  // Front face matches the pure white DOM card (#fff) seamlessly at handoff.
  const frontMat = new T.MeshPhysicalMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.24,
    roughness: 0.24,
    metalness: 0.02,
    clearcoat: 0.35,
    clearcoatRoughness: 0.22,
    envMap: env,
    envMapIntensity: 0.35,
    transparent: true,
    opacity: 0,
  })
  const frontFace = new T.Mesh(faceGeo, frontMat)
  frontFace.rotation.y = pi
  frontFace.position.z = -(CARD_DEPTH / 2 + 0.008)
  frontFace.renderOrder = 7

  // Specular light-sweep overlay across the front face as it reveals.
  const sheenMat = sheenMaterial()
  const sheenMesh = new T.Mesh(faceGeo, sheenMat)
  sheenMesh.rotation.y = pi
  sheenMesh.position.z = -(CARD_DEPTH / 2 + 0.011)
  sheenMesh.renderOrder = 8

  // Soft studio drop shadow behind the card.
  const shadeMat = new T.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  })
  const shade = new T.Mesh(new T.PlaneGeometry(2.55, 2.95), shadeMat)
  shade.position.set(0, -0.1, -0.04)
  shade.renderOrder = 6

  group.add(shade, rim, backFace, frontFace, sheenMesh)
  return {
    group,
    rimMat,
    backMat,
    frontMat,
    sheenMat,
    shadeMat,
    backMap,
    materials: [rimMat, backMat, frontMat],
  }
}

export interface CapsuleOptions {
  /** Render a still frame: no idle breathing and no pointer easing. */
  still?: boolean
  onFailure: () => void
}

export interface PlayOptions {
  /** Optional promise (e.g. live claim API) that must settle before the final 180° flip. */
  ready?: Promise<unknown>
  /** Fires at the 90° midpoint of the card flip (ideal for a subtle haptic accent). */
  onFlip?: () => void
  /** Reports the chosen flip direction (+1 or -1) so the DOM card can match its landing tilt. */
  onDirection?: (dir: 1 | -1) => void
}

export function createCapsule(canvas: HTMLCanvasElement, { still = false, onFailure }: CapsuleOptions) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true })
  if (!context) throw new Error('WebGL2 unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(40, 1, 0.1, 40)
  const camY0 = Math.sin(elevation) * distance
  const camZ0 = Math.cos(elevation) * distance
  camera.position.set(0, camY0, camZ0)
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

  // Flash & champagne halo when the halves let go and when the card flips.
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

  const card = buildCard(env.texture, shadowMap)
  const pieces = confetti()
  const key = new T.DirectionalLight(0xffffff, 1.45)
  const keyHome = new T.Vector3(-4.8, 5.2, 4.4)
  key.position.copy(keyHome)
  const fill = new T.HemisphereLight(0xffffff, 0xe8e7e4, 1.65)
  scene.add(shadow, contact, root, bloom, flare, card.group, pieces.mesh, key, fill)

  let viewHeight = 600,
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
    viewHeight = h
    cardWidth = h <= 620 ? Math.min(w * 0.78, h * 0.5) : Math.min(w * 0.78, h * 0.44, 330)
  }
  const observer = new ResizeObserver(size)
  observer.observe(canvas)
  size()

  let timeline: gsap.core.Timeline | undefined
  let hoverTween: gsap.core.Tween | undefined
  let flipTimeline: gsap.core.Timeline | undefined
  let disposed = false,
    failed = false
  const target = new T.Vector2(),
    pose = new T.Vector2()
  const motion = { age0: 0, age1: 0, twist: 0, eased: 0, shake: 0, power: 1, camDist: distance }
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
      camera.position.set(0, Math.sin(elevation) * motion.camDist, Math.cos(elevation) * motion.camDist)
      camera.lookAt(0, 0, 0)
    }
    root.position.x = motion.shake * Math.sin(t * 95)
    glow.uniforms.shift.value.set(pose.x * 0.1, -pose.y * 0.07)
    key.position.set(keyHome.x + pose.x * 3.4, keyHome.y - pose.y * 2.2, keyHome.z)
    glass.envMapRotation.y = steel.envMapRotation.y = ceramic.envMapRotation.y = pose.x * 0.9
    steel.envMapRotation.x = pose.y * 0.35
    pieces.update(motion.age0, motion.age1)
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
    hoverTween?.kill()
    hoverTween = undefined
    flipTimeline?.kill()
    flipTimeline = undefined
    gsap.killTweensOf([
      motion,
      root.rotation,
      root.position,
      top.position,
      top.rotation,
      card.group.position,
      card.group.rotation,
      card.group.scale,
      card.materials,
      card.shadeMat,
      card.sheenMat.uniforms.sweep,
      card.sheenMat.uniforms.alpha,
    ])
    renderer.setAnimationLoop(null)
    canvas.removeEventListener('webglcontextlost', lost)
    const resources = new Set<{ dispose(): void }>([
      trayMap,
      shadowMap,
      contactMap,
      flareMap,
      card.backMap,
      env,
    ])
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
    play(snap: () => void, land: () => void, done: () => void, options: PlayOptions = {}) {
      if (timeline || disposed) return
      const sign: 1 | -1 = motion.eased < 0 ? -1 : 1
      options.onDirection?.(sign)
      const cut = 0.44

      // Exact optical-axis landing target: dead-center on viewport, parallel to screen plane,
      // and scaled to match the DOM card width 1:1.
      const landY = Math.sin(elevation) * LAND_Z
      const landZ = Math.cos(elevation) * LAND_Z
      const dCard = distance - LAND_Z
      const pxPerUnit = viewHeight / (2 * dCard * Math.tan((camera.fov * pi) / 360))
      const fit = cardWidth / (CARD_W * pxPerUnit)

      const fading = [ceramic, steel, tray.material as T.Material, groove.material as T.Material]
      motion.power = glow.uniforms.power.value

      let readyResolved = !options.ready
      let waitingForReady = false
      let flipStarted = false

      const startFlip = () => {
        if (disposed || flipStarted) return
        flipStarted = true
        hoverTween?.kill()
        hoverTween = undefined

        const ft = (flipTimeline = gsap.timeline({ onComplete: done }))
        const flipDur = 0.58
        const handoffAt = 0.44 // ~82% through flip: front face squarely facing viewer

        // Hero 180° Y-flip with weighted deceleration + exact screen-center glide.
        ft.to(
          card.group.rotation,
          { y: sign * pi, x: -elevation, z: 0, duration: flipDur, ease: 'power3.inOut' },
          0,
        )
          .to(
            card.group.position,
            { x: 0, y: landY, z: landZ, duration: flipDur, ease: 'power3.inOut' },
            0,
          )
          .to(
            card.group.scale,
            { x: fit, y: fit, z: fit, duration: flipDur, ease: 'back.out(1.08)' },
            0,
          )
          // Subtle depth kick & champagne halo pulse right at the 90° edge-on midpoint.
          .call(() => options.onFlip?.(), [], 0.25)
          .to(motion, { camDist: distance - 0.22, duration: 0.24, ease: 'power2.in' }, 0.04)
          .to(motion, { camDist: distance, duration: 0.34, ease: 'power2.out' }, 0.28)
          .set(bloom.position, { x: 0, y: landY, z: landZ - 0.35 }, 0.2)
          .fromTo(bloom.scale, { x: 1.6, y: 1.6 }, { x: 4.1, y: 4.1, duration: 0.52, ease: 'power2.out' }, 0.22)
          .fromTo(bloomMat, { opacity: 0 }, { opacity: 0.68, duration: 0.12, ease: 'power2.out' }, 0.22)
          .to(bloomMat, { opacity: 0, duration: 0.42, ease: 'power2.out' }, 0.34)
          // Secondary celebratory confetti burst on flip reveal.
          .to(motion, { age1: 2.35, duration: 2.35, ease: 'none' }, 0.24)
          // Diagonal gloss sheen sweeping across the white front face.
          .set(card.sheenMat.uniforms.alpha, { value: 1 }, 0.28)
          .fromTo(
            card.sheenMat.uniforms.sweep,
            { value: -0.35 },
            { value: 1.55, duration: 0.46, ease: 'power2.out' },
            0.28,
          )
          // Seamless handoff: DOM card mounts and finishes the last ~20° while 3D card dissolves cleanly.
          .call(land, [], handoffAt)
          .to(card.materials, { opacity: 0, duration: 0.14, ease: 'power1.out' }, handoffAt)
          .to(card.shadeMat, { opacity: 0, duration: 0.14, ease: 'power1.out' }, handoffAt)
          .to(card.sheenMat.uniforms.alpha, { value: 0, duration: 0.14, ease: 'power1.out' }, handoffAt)
          .set(card.group, { visible: false }, handoffAt + 0.16)
      }

      if (options.ready) {
        void options.ready.then(
          () => {
            readyResolved = true
            if (waitingForReady && !disposed) startFlip()
          },
          () => {
            // Rejection is handled by the caller (disposes the stage).
          },
        )
      }

      const tl = (timeline = gsap.timeline())
      // Phase 1: Anticipation — rattle, twist, champagne core heating up, subtle camera push-in.
      tl.to(motion, { shake: 0.028, duration: 0.1, ease: 'power1.in' }, 0)
        .to(root.rotation, { z: '+=0.035', duration: 0.045, repeat: 7, yoyo: true, ease: 'sine.inOut' }, 0.04)
        .to(motion, { power: 3.2, duration: cut, ease: 'power2.in' }, 0)
        .to(motion, { camDist: distance - 0.34, duration: cut, ease: 'power2.in' }, 0)
        .to(top.rotation, { y: sign * 0.92, duration: cut, ease: 'power2.in' }, 0)
        .to(top.position, { y: 0.048, duration: cut, ease: 'power2.in' }, 0)
        .to([shadowMat, contactMat], { opacity: 0.6, duration: cut }, 0)

        // Phase 2: Pop — light breaks out of the steel ring, camera breathes back.
        .call(snap, [], cut)
        .set(motion, { shake: 0 }, cut)
        .to(motion, { camDist: distance, duration: 0.42, ease: 'power2.out' }, cut)
        .to(flareMat, { opacity: 1, duration: 0.07 }, cut - 0.03)
        .to(bloomMat, { opacity: 0.88, duration: 0.09 }, cut - 0.03)
        .fromTo(flare.scale, { x: 2.2, y: 0.22 }, { x: 5.8, y: 1.0, duration: 0.5, ease: 'power2.out' }, cut - 0.03)
        .to(bloom.scale, { x: 3.8, y: 3.8, duration: 0.58, ease: 'power2.out' }, cut)
        .to(flareMat, { opacity: 0, duration: 0.44, ease: 'power2.out' }, cut + 0.07)
        .to(bloomMat, { opacity: 0, duration: 0.52, ease: 'power1.out' }, cut + 0.14)

        // Frosted dome unscrews, lifts, and dissolves.
        .to(top.position, { y: 2.6, x: sign * 0.24, duration: 0.74, ease: 'power3.out' }, cut)
        .to(top.rotation, { y: sign * 3.6, x: -0.5, z: -sign * 0.3, duration: 0.78, ease: 'power2.out' }, cut)
        .to(glass, { opacity: 0, duration: 0.4, ease: 'power1.in' }, cut + 0.26)
        .to(glow.uniforms.fade, { value: 0, duration: 0.4, ease: 'power1.in' }, cut + 0.26)
        .to(motion, { power: 1.2, duration: 0.48 }, cut + 0.1)

        // Ceramic base drops gently and clears the stage for the card.
        .call(
          () => {
            fading.forEach((m) => {
              m.transparent = true
            })
          },
          [],
          cut + 0.1,
        )
        .to(fading, { opacity: 0, duration: 0.28, ease: 'power1.in' }, cut + 0.1)
        .to(bottom.position, { y: -0.58, duration: 0.4, ease: 'power2.in' }, cut + 0.08)
        .to([shadowMat, contactMat], { opacity: 0, duration: 0.26 }, cut + 0.1)
        .set(root, { visible: false }, cut + 0.64)

        // Stage 1 confetti bursts out of the ring.
        .to(motion, { age0: 2.35, duration: 2.35, ease: 'none' }, cut + 0.04)

        // Phase 3: Card rises cleanly from above the glowing tray (back face "EDU Gift" toward viewer).
        .set(card.group, { visible: true }, cut + 0.08)
        .fromTo(
          card.group.position,
          { x: 0, y: seam + 0.2, z: 0.06 },
          { x: 0, y: landY + 0.22, z: landZ * 0.62, duration: 0.52, ease: 'power3.out' },
          cut + 0.08,
        )
        .fromTo(
          card.group.scale,
          { x: 0.12, y: 0.12, z: 0.12 },
          { x: fit * 0.78, y: fit * 0.78, z: fit * 0.78, duration: 0.52, ease: 'back.out(1.22)' },
          cut + 0.08,
        )
        .fromTo(
          card.group.rotation,
          { x: -0.32, y: -sign * 0.18, z: sign * 0.12 },
          { x: -elevation - 0.05, y: 0, z: 0, duration: 0.5, ease: 'power2.out' },
          cut + 0.08,
        )
        .to(card.materials, { opacity: 1, duration: 0.18, ease: 'power1.out' }, cut + 0.08)
        .to(card.shadeMat, { opacity: 0.42, duration: 0.28, ease: 'power1.out' }, cut + 0.14)

        // Phase 4: Gate — flip immediately if ready, or hover weightlessly until live API resolves.
        .call(
          () => {
            if (disposed) return
            if (readyResolved) {
              startFlip()
            } else {
              waitingForReady = true
              hoverTween = gsap.to(card.group.position, {
                y: '+=0.045',
                duration: 0.65,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
              })
            }
          },
          [],
          cut + 0.58,
        )
    },
  }
}
export type CapsuleStage = ReturnType<typeof createCapsule>
