import * as T from 'three'
import { gsap } from 'gsap'

const pi = Math.PI
// The split sits a touch below the equator, as on the reference render.
const seam = -0.01
const split = Math.acos(seam)
const distance = 9
const elevation = 0.125

// Single source of truth for card geometry — matches DOM `.cps-card` 1:1.
export const CARD_ASPECT = 1.32
export const CARD_RADIUS_RATIO = 24 / 330
const CARD_W = 1.5
const CARD_H = CARD_W * CARD_ASPECT
const CARD_R = CARD_W * CARD_RADIUS_RATIO
const CARD_DEPTH = 0.022
const FRONT_FACE_Z = CARD_DEPTH / 2 + 0.008
const LAND_Z = 1.7

export interface CardFrontSpec {
  kind: 'win' | 'empty'
  image?: HTMLImageElement | ImageBitmap | null
  label?: string | null
  fortune?: string
}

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
// 256×128 is 4x faster to PMREM-filter on mobile with identical softbox reflections.
function studio(renderer: T.WebGLRenderer) {
  const map = canvasTexture(256, 128, (ctx) => {
    const sky = ctx.createLinearGradient(0, 0, 0, 128)
    sky.addColorStop(0, '#ffffff')
    sky.addColorStop(0.42, '#eceef0')
    sky.addColorStop(0.56, '#a9acaf')
    sky.addColorStop(0.7, '#5d6063')
    sky.addColorStop(1, '#8d9093')
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, 256, 128)
    const walls = ctx.createLinearGradient(0, 0, 256, 0)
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
    ctx.fillRect(0, 46, 256, 36)
    ctx.globalAlpha = 1
    const box = ctx.createRadialGradient(85, 23, 0, 85, 23, 46)
    box.addColorStop(0, '#ffffff')
    box.addColorStop(0.55, '#ffffffcc')
    box.addColorStop(1, '#ffffff00')
    ctx.fillStyle = box
    ctx.fillRect(0, 0, 256, 80)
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
      silhouette: { value: 1 },
      tint: { value: 0 },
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
      uniform float power,fade,silhouette,tint;
      uniform vec2 shift;
      void over(inout vec4 dst,vec3 c,float a){
        dst=vec4(c*a+dst.rgb*(1.-a),a+dst.a*(1.-a));
      }
      float sdRoundRect(vec2 p, vec2 b, float r){
        vec2 q=abs(p)-b+r;
        return length(max(q,0.))+min(max(q.x,q.y),0.)-r;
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

        // Diffused silhouette of the gift card suspended inside the frosted dome.
        vec2 cp=N.xy-vec2(.02,.07)+shift*1.45;
        float dCard=sdRoundRect(cp,vec2(.17,.22),.045);
        float blur=mix(.13,.075,lift)+edge*.12;
        float sil=smoothstep(blur,-.045,dCard)*smoothstep(.04,.42,N.z)*smoothstep(.0,.18,h)*silhouette;
        float occ=1.-sil*.22;

        float warm=(.36*wide+.2*band+.42*pool)*power*occ+lift*.3;
        float hot=(.8*pool+.6*core)*power*occ+lift*.5*wide;
        vec3 baseGlow=mix(vec3(1.,.86,.62),vec3(1.,.74,.34),tint);
        vec3 hotGlow=mix(vec3(1.,.94,.79),vec3(1.,.90,.66),tint);
        vec3 rgb=mix(baseGlow,hotGlow,clamp(hot*1.3,0.,1.));
        over(acc,rgb,clamp(warm+hot*.6,0.,1.)*fade);
        // Subtle warm-ceramic depth shadow from the inner card silhouette.
        over(acc,mix(vec3(.72,.66,.57),vec3(.22,.19,.15),tint),sil*(.12+lift*.06)*fade);
        // The thick glass edge catches the studio light.
        over(acc,mix(vec3(.92),vec3(.76,.74,.70),tint),.95*pow(edge,2.8)*(.5+.5*smoothstep(-.7,.5,N.y-N.x))*fade);
        gl_FragColor=vec4(acc.rgb/max(acc.a,1e-4),acc.a);
        #include <colorspace_fragment>
      }`,
  })
}

function radial(stops: [number, string][], size = 128) {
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
  const domeShape = new T.SphereGeometry(1, 64, 32, 0, pi * 2, 0, split)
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
  const bowl = new T.Mesh(new T.SphereGeometry(1, 64, 32, 0, pi * 2, split, pi - split), ceramic)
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
      72,
    ),
    steel,
  )
  band.position.y = seam
  // A hairline recess under the ring reads as its contact shadow on the ceramic.
  const groove = new T.Mesh(
    new T.CylinderGeometry(1.0008, 1.0002, 0.014, 72, 1, true),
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
    new T.CircleGeometry(0.975, 48),
    new T.MeshBasicMaterial({ map: trayMap, transparent: true }),
  )
  tray.rotation.x = -pi / 2
  tray.position.y = seam + half - 0.004

  // 360° bayonet-unzipping champagne light filament along the steel ring seam.
  const seamMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    uniforms: {
      progress: { value: 0 },
      opacity: { value: 0 },
      dir: { value: 1 },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vPos;
      uniform float progress, opacity, dir;
      void main() {
        // Angle starting from front-center (0) wrapping around the ring in rotation direction.
        float ang = atan(vPos.x * dir, vPos.y);
        float norm = fract(ang / 6.2831853 + 1.0);
        float arc = smoothstep(progress + 0.08, progress - 0.08, norm);
        float lead = exp(-pow((norm - progress) / 0.06, 2.0)) * smoothstep(0.02, 0.12, progress) * smoothstep(1.0, 0.88, progress);
        vec3 col = mix(vec3(1.0, 0.92, 0.74), vec3(1.0, 0.99, 0.95), lead);
        float a = clamp(arc * 0.82 + lead * 0.65, 0.0, 1.0) * opacity;
        gl_FragColor = vec4(col, a);
      }`,
  })
  const seamLight = new T.Mesh(new T.TorusGeometry(1.015, 0.011, 10, 84), seamMat)
  seamLight.rotation.x = pi / 2
  seamLight.position.y = seam + half * 0.55
  seamLight.renderOrder = 4

  // Sculpted luxury dual-orbital ring system (primary brushed-gold anisotropic band + counter-orbiting hairline ring + luminous comet-trail orb)
  // with exact analytic ray-sphere occlusion so back arcs never bleed through the capsule.
  const orbitShared = {
    sphereCenter: { value: new T.Vector3() },
    sphereRadius: { value: 1.006 },
    lightDir: { value: new T.Vector3(-0.6, 0.7, 0.4).normalize() },
    time: { value: 0 },
  }

  const orbitMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      opacity: { value: 0 },
      sphereCenter: orbitShared.sphereCenter,
      sphereRadius: orbitShared.sphereRadius,
      lightDir: orbitShared.lightDir,
      time: orbitShared.time,
      isHairline: { value: 0 },
    },
    vertexShader: `
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      varying float vAngle;
      void main() {
        vAngle = atan(position.y, position.x);
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        vViewNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }`,
    fragmentShader: `
      varying vec3 vViewPos;
      varying vec3 vViewNormal;
      varying float vAngle;
      uniform float opacity, sphereRadius, time, isHairline;
      uniform vec3 sphereCenter, lightDir;
      void main() {
        // Exact analytic ray-sphere occlusion in view space.
        vec3 D = normalize(vViewPos);
        float fragDist = length(vViewPos);
        float tCenter = dot(sphereCenter, D);
        float perpDist = length(sphereCenter - D * tCenter);
        float occ = 1.0;
        if (fragDist > tCenter) {
          occ = smoothstep(sphereRadius - 0.012, sphereRadius + 0.018, perpDist);
        }
        if (occ < 0.01) discard;

        // Depth-based richness: front arc gleams bright champagne-gold, outer wings deepen to burnished bronze.
        float depthTone = smoothstep(-0.9, 0.9, vViewPos.z - sphereCenter.z);

        vec3 N = normalize(vViewNormal);
        vec3 V = -D;
        vec3 H = normalize(lightDir + V);
        float diff = clamp(dot(N, lightDir) * 0.5 + 0.5, 0.0, 1.0);
        float spec = pow(clamp(dot(N, H), 0.0, 1.0), 36.0);
        float rim = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);

        // Anisotropic studio reflection bands + subtle CNC micro-brushed shimmer.
        float studioBands = 0.5 + 0.5 * sin(vAngle * 4.0 + time * 0.65);
        float microBrush = 0.94 + 0.06 * sin(vAngle * 72.0);

        // Luminous comet tail trailing smoothly behind the orbiting gold gem (at angle 0).
        float trailAngle = fract(-vAngle / 6.2831853 + 1.0);
        float comet = exp(-trailAngle * 6.5) * (1.0 - isHairline);
        // Secondary traveling liquid-gold specular glint gliding smoothly around the band.
        float glintPhase = fract((vAngle - time * 1.1) / 6.2831853 + 1.0);
        float glint = exp(-pow(min(glintPhase, 1.0 - glintPhase) / 0.065, 2.0));

        vec3 bronze   = vec3(0.46, 0.35, 0.19);
        vec3 goldRich = vec3(0.86, 0.72, 0.42);
        vec3 goldHigh = vec3(1.00, 0.95, 0.80);

        vec3 col = mix(bronze, goldRich, clamp(diff * 0.65 + studioBands * 0.35, 0.0, 1.0) * mix(0.76, 1.08, depthTone));
        col *= microBrush;
        col += goldHigh * (spec * 0.85 + rim * 0.38 + glint * 0.55 + comet * 0.75);

        float alphaBoost = mix(1.0, 0.58 + glint * 0.42, isHairline);
        gl_FragColor = vec4(col, clamp(opacity * occ * alphaBoost, 0.0, 1.0));
        #include <colorspace_fragment>
      }`,
  })

  // Primary machined champagne-gold orbital band (slightly flattened cross-section via scale.z for crisp architectural bevel).
  const orbitGroup = new T.Group()
  orbitGroup.visible = false
  orbitGroup.scale.setScalar(0.82)

  const orbitRing = new T.Mesh(new T.TorusGeometry(1.24, 0.02, 14, 96), orbitMat)
  orbitRing.scale.set(1, 1, 0.52)
  orbitRing.rotation.set(pi * 0.42, 0.22, -0.18)
  orbitRing.renderOrder = 4

  // Counter-orbiting ultra-fine hairline outer ring for kinetic watchmaker depth.
  const hairlineMat = orbitMat.clone()
  hairlineMat.uniforms = {
    opacity: { value: 0 },
    sphereCenter: orbitShared.sphereCenter,
    sphereRadius: orbitShared.sphereRadius,
    lightDir: orbitShared.lightDir,
    time: orbitShared.time,
    isHairline: { value: 1 },
  }
  const hairlineRing = new T.Mesh(new T.TorusGeometry(1.37, 0.0065, 10, 96), hairlineMat)
  hairlineRing.rotation.set(pi * 0.48, -0.26, 0.24)
  hairlineRing.renderOrder = 4

  // Luminous gold pearl + soft additive halo riding along the primary band at angle 0.
  const gemMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    uniforms: {
      opacity: { value: 0 },
      sphereCenter: orbitShared.sphereCenter,
      sphereRadius: orbitShared.sphereRadius,
    },
    vertexShader: `
      varying vec3 vViewPos;
      varying vec3 vNormal;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = mvPos.xyz;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }`,
    fragmentShader: `
      varying vec3 vViewPos;
      varying vec3 vNormal;
      uniform float opacity, sphereRadius;
      uniform vec3 sphereCenter;
      void main() {
        vec3 D = normalize(vViewPos);
        float fragDist = length(vViewPos);
        float tCenter = dot(sphereCenter, D);
        float perpDist = length(sphereCenter - D * tCenter);
        float occ = 1.0;
        if (fragDist > tCenter) {
          occ = smoothstep(sphereRadius - 0.012, sphereRadius + 0.018, perpDist);
        }
        if (occ < 0.01) discard;
        float core = clamp(dot(normalize(vNormal), -D), 0.0, 1.0);
        vec3 col = mix(vec3(0.95, 0.78, 0.42), vec3(1.0, 0.98, 0.90), pow(core, 0.7));
        gl_FragColor = vec4(col, opacity * occ);
        #include <colorspace_fragment>
      }`,
  })
  const orbitGem = new T.Mesh(new T.SphereGeometry(0.044, 14, 14), gemMat)
  orbitGem.position.set(1.24, 0, 0)
  orbitGem.scale.set(1, 1, 1 / 0.52)
  orbitGem.renderOrder = 5
  orbitRing.add(orbitGem)

  orbitGroup.add(hairlineRing, orbitRing)

  bottom.add(bowl, groove, band, tray, seamLight)
  return {
    top,
    bottom,
    glass,
    glow,
    ceramic,
    steel,
    tray,
    groove,
    trayMap,
    seamMat,
    orbitGroup,
    orbitRing,
    hairlineRing,
    orbitMat,
    hairlineMat,
    gemMat,
    orbitShared,
  }
}

// Soft rising champagne bokeh motes drifting gracefully out of the capsule tray.
function lightMotes() {
  const count = 36
  const map = radial(
    [
      [0, '#ffffff'],
      [0.28, '#fff7e2ee'],
      [0.62, '#ffe8b855'],
      [1, '#ffe8b800'],
    ],
    64,
  )
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    side: T.DoubleSide,
  })
  const mesh = new T.InstancedMesh(new T.PlaneGeometry(0.095, 0.095), material, count)
  const dummy = new T.Object3D()
  const motes = Array.from({ length: count }, (_, i) => {
    const a = (i / count) * pi * 2 + Math.random() * 0.45
    const r = 0.22 + Math.random() * 0.92
    return {
      x0: Math.cos(a) * r,
      z0: Math.sin(a) * r * 0.65 + 0.35,
      vy: 0.78 + Math.random() * 1.05,
      vx: Math.cos(a) * (0.24 + Math.random() * 0.4),
      phase: Math.random() * pi * 2,
      freq: 2.2 + Math.random() * 2.8,
      size: 0.48 + Math.random() * 0.92,
      delay: Math.random() * 0.42,
    }
  })
  mesh.frustumCulled = false
  mesh.visible = false
  mesh.renderOrder = 8
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const life = 2.45
  function update(age: number) {
    mesh.visible = age > 0 && age < life + 0.45
    if (!mesh.visible) return
    for (let i = 0; i < count; i++) {
      const m = motes[i]
      const t = age - m.delay
      if (t <= 0 || t >= life) {
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        continue
      }
      const p = t / life
      const env = Math.sin(p * pi)
      const twinkle = 0.72 + 0.28 * Math.sin(t * m.freq * 2.2 + m.phase)
      const drift = Math.sin(t * m.freq + m.phase) * 0.1
      dummy.position.set(
        m.x0 + m.vx * t + drift,
        seam + 0.12 + m.vy * t - 0.14 * t * t,
        m.z0 + t * 0.32,
      )
      dummy.rotation.set(0, 0, t * 0.7 + m.phase)
      dummy.scale.setScalar(m.size * env * twinkle)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
  return { mesh, material, map, update }
}

// Delicate thin luminous ring expanding softly from the capsule seam on pop & flip.
function shockRing() {
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: T.AdditiveBlending,
    uniforms: {
      progress: { value: 0 },
      alpha: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform float progress, alpha;
      void main() {
        float d = length(vUv - 0.5) * 2.0;
        float radius = mix(0.22, 0.96, progress);
        float width = mix(0.055, 0.014, progress);
        float ring = exp(-pow((d - radius) / width, 2.0));
        vec3 col = mix(vec3(1.0, 0.91, 0.72), vec3(1.0, 0.98, 0.92), ring);
        gl_FragColor = vec4(col, ring * alpha);
      }`,
  })
  const mesh = new T.Mesh(new T.PlaneGeometry(5.6, 5.6), mat)
  mesh.visible = false
  mesh.renderOrder = 6
  return { mesh, mat }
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
    for (let i = 0; i < count; i++) {
      const b = bits[i]
      const t = b.stage === 0 ? age0 : age1
      if (t <= 0 || t >= life) {
        dummy.scale.setScalar(0)
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
        continue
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
    }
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
  const g = new T.ShapeGeometry(roundedShape(w, h, r), 16)
  const pos = g.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) + w / 2) / w
    uv[i * 2 + 1] = (pos.getY(i) + h / 2) / h
  }
  g.setAttribute('uv', new T.BufferAttribute(uv, 2))
  return g
}

function cardBackTexture(variant: 'guaranteed' | 'chance' = 'guaranteed') {
  const W = 660
  const H = Math.round(W * CARD_ASPECT)
  const isChance = variant === 'chance'
  const map = canvasTexture(W, H, (ctx) => {
    // Pearl-ceramic gradient for guaranteed; deep obsidian-gold for chance.
    const bg = ctx.createLinearGradient(0, 0, W, H)
    if (isChance) {
      bg.addColorStop(0, '#272930')
      bg.addColorStop(0.5, '#1d1f24')
      bg.addColorStop(1, '#141519')
    } else {
      bg.addColorStop(0, '#fcfbf9')
      bg.addColorStop(0.5, '#f6f4ee')
      bg.addColorStop(1, '#eeece6')
    }
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, W, H)

    // Subtle champagne / amber-gold aura in the center.
    const glow = ctx.createRadialGradient(W / 2, H * 0.48, 20, W / 2, H * 0.48, 340)
    if (isChance) {
      glow.addColorStop(0, 'rgba(235, 194, 114, 0.28)')
      glow.addColorStop(0.55, 'rgba(235, 194, 114, 0.08)')
      glow.addColorStop(1, 'rgba(235, 194, 114, 0)')
    } else {
      glow.addColorStop(0, 'rgba(255, 237, 198, 0.5)')
      glow.addColorStop(0.55, 'rgba(255, 241, 212, 0.16)')
      glow.addColorStop(1, 'rgba(255, 241, 212, 0)')
    }
    ctx.fillStyle = glow
    ctx.fillRect(0, 0, W, H)

    // Delicate inset hairline frame.
    const pad = 34
    const rr = 34
    ctx.strokeStyle = isChance ? 'rgba(230, 200, 132, 0.28)' : 'rgba(23, 24, 26, 0.075)'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.roundRect(pad, pad, W - pad * 2, H - pad * 2, rr)
    ctx.stroke()

    // Subtle 4-point starlight mark above the wordmark.
    ctx.save()
    ctx.translate(W / 2, H * 0.405)
    ctx.fillStyle = isChance ? '#e6c884' : '#c8b48a'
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
    ctx.fillStyle = isChance ? '#ffffff' : '#17181a'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = '700 56px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif'
    ctx.fillText('EDU Gift', W / 2, H * 0.5)

    // Subtle micro caption.
    ctx.fillStyle = isChance ? '#c8b48a' : '#8b8e93'
    ctx.font = '600 18px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif'
    ctx.fillText(isChance ? 'CHANCE CAPSULE' : 'GIFT CAPSULE', W / 2, H * 0.568)
  })
  map.anisotropy = 4
  return map
}

function wrapKoreanLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const words = text.split(/\s+/)
  const lines: string[] = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth) {
      line = next
    } else {
      if (line) lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

// Paints the EXACT 1:1 layout of the DOM `.cps-card` onto the 3D card front face (660 × 871, 2x of 330px).
function paintCardFront(canvas: HTMLCanvasElement, spec?: CardFrontSpec) {
  const W = canvas.width
  const H = canvas.height
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, W, H)

  // Pure white ceramic card surface matching DOM `#ffffff`.
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, W, H)

  // Outer 1px hairline border (2px on 2x canvas) matching DOM `box-shadow: 0 0 0 1px rgba(23,24,26,0.065)`.
  const outerR = Math.round(W * CARD_RADIUS_RATIO)
  ctx.strokeStyle = 'rgba(23, 24, 26, 0.065)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.roundRect(1, 1, W - 2, H - 2, outerR)
  ctx.stroke()

  const pad = Math.round(W * 0.0424) // 14px at 330px -> 28px at 660px

  if (!spec || spec.kind === 'win') {
    const gap = Math.round(W * 0.0242) // 8px -> 16px
    const mt = Math.round(W * 0.0364) // 12px -> 24px
    const btnH = Math.round(W * 0.1455) // 48px -> 96px
    const stageR = Math.round(W * 0.0455) // 15px -> 30px
    const stagePad = Math.round(W * 0.0242) // 8px -> 16px

    const stageX = pad
    const stageY = pad
    const stageW = W - pad * 2
    const stageH = H - pad * 2 - mt - btnH

    // Inner recessed gifticon stage matching `.cps-stage`.
    ctx.save()
    ctx.fillStyle = '#fafaf8'
    ctx.beginPath()
    ctx.roundRect(stageX, stageY, stageW, stageH, stageR)
    ctx.fill()
    ctx.strokeStyle = 'rgba(23, 24, 26, 0.045)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.clip()

    if (spec?.image) {
      const iw = 'naturalWidth' in spec.image ? spec.image.naturalWidth : spec.image.width
      const ih = 'naturalHeight' in spec.image ? spec.image.naturalHeight : spec.image.height
      if (iw > 0 && ih > 0) {
        const innerX = stageX + stagePad
        const innerY = stageY + stagePad
        const innerW = stageW - stagePad * 2
        const innerH = stageH - stagePad * 2
        const scale = Math.min(innerW / iw, innerH / ih)
        const dw = iw * scale
        const dh = ih * scale
        const dx = innerX + (innerW - dw) / 2
        const dy = innerY + (innerH - dh) / 2
        ctx.save()
        ctx.beginPath()
        ctx.roundRect(dx, dy, dw, dh, Math.round(W * 0.024))
        ctx.clip()
        ctx.drawImage(spec.image, dx, dy, dw, dh)
        ctx.restore()
      }
    }
    ctx.restore()

    // Bottom pill actions matching `.cps-actions`.
    const btnY = stageY + stageH + mt
    const btnW = (stageW - gap) / 2
    const btnR = btnH / 2

    // Secondary pill (`크게 보기`)
    ctx.fillStyle = '#f0f1f3'
    ctx.beginPath()
    ctx.roundRect(pad, btnY, btnW, btnH, btnR)
    ctx.fill()
    ctx.fillStyle = '#17181a'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.font = `600 ${Math.round(W * 0.0455)}px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif`
    ctx.fillText('크게 보기', pad + btnW / 2, btnY + btnH / 2 + 1)

    // Primary pill (`이미지 저장`)
    ctx.fillStyle = '#161719'
    ctx.beginPath()
    ctx.roundRect(pad + btnW + gap, btnY, btnW, btnH, btnR)
    ctx.fill()
    ctx.fillStyle = '#ffffff'
    ctx.fillText('이미지 저장', pad + btnW + gap + btnW / 2, btnY + btnH / 2 + 1)
  } else {
    // Fortune card matching `.cps-empty`.
    const stageR = Math.round(W * 0.0455)
    const stageX = pad
    const stageY = pad
    const stageW = W - pad * 2
    const stageH = H - pad * 2

    ctx.save()
    const bg = ctx.createRadialGradient(
      W / 2,
      H * 0.46,
      20,
      W / 2,
      H * 0.46,
      stageW * 0.65,
    )
    bg.addColorStop(0, 'rgba(255, 241, 210, 0.42)')
    bg.addColorStop(0.55, 'rgba(250, 249, 245, 0.9)')
    bg.addColorStop(1, '#fafaf8')
    ctx.fillStyle = bg
    ctx.beginPath()
    ctx.roundRect(stageX, stageY, stageW, stageH, stageR)
    ctx.fill()
    ctx.strokeStyle = 'rgba(23, 24, 26, 0.045)'
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.restore()

    const quote = spec.fortune || ''
    ctx.fillStyle = '#17181a'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const fontSize = Math.round(W * 0.053)
    ctx.font = `600 ${fontSize}px "Pretendard Variable", "Apple SD Gothic Neo", -apple-system, sans-serif`
    const lines = wrapKoreanLines(ctx, quote, stageW - 96)
    const lh = Math.round(fontSize * 1.65)
    const startY = H * 0.5 - ((lines.length - 1) * lh) / 2
    lines.forEach((line, idx) => ctx.fillText(line, W / 2, startY + idx * lh))
  }
}

// Color-accurate card front material: subtle 3D shading at grazing angles while spinning,
// smoothly converging to 100.0% exact sRGB match when flat-facing the viewer at handoff.
function cardFrontMaterial(map: T.CanvasTexture) {
  return new T.ShaderMaterial({
    transparent: true,
    toneMapped: false,
    uniforms: {
      map: { value: map },
      opacity: { value: 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      uniform sampler2D map;
      uniform float opacity;
      void main() {
        vec4 tex = texture2D(map, vUv);
        float facing = clamp(vNormal.z, 0.0, 1.0);
        float shade = mix(0.86, 1.0, smoothstep(0.0, 0.88, facing));
        gl_FragColor = vec4(tex.rgb * shade, tex.a * opacity);
        #include <colorspace_fragment>
      }`,
  })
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
        float a = (band * 0.36 + core * 0.28) * alpha;
        gl_FragColor = vec4(col, a);
      }`,
  })
}

// Soft studio drop-shadow texture (256×320: 4x faster to draw, identical bilinear blur).
function cardShadowTexture() {
  return canvasTexture(256, 320, (ctx) => {
    ctx.save()
    ctx.shadowColor = 'rgba(23, 24, 26, 0.22)'
    ctx.shadowBlur = 26
    ctx.shadowOffsetX = 0
    ctx.shadowOffsetY = 13
    ctx.fillStyle = 'rgba(23, 24, 26, 0.08)'
    ctx.beginPath()
    ctx.roundRect(53, 54, 150, 198, 12)
    ctx.fill()
    ctx.restore()
    // Erase the opaque center so only the exterior studio shadow remains.
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.fillStyle = '#000'
    ctx.beginPath()
    ctx.roundRect(53, 54, 150, 198, 12)
    ctx.fill()
    ctx.restore()
  })
}

function buildCard(env: T.Texture) {
  const group = new T.Group()
  group.visible = false

  // Extruded bevelled metallic-champagne rim for real 3D thickness during the flip.
  const rimGeo = new T.ExtrudeGeometry(roundedShape(CARD_W - 0.012, CARD_H - 0.012, CARD_R), {
    depth: CARD_DEPTH,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 3,
    curveSegments: 16,
  })
  rimGeo.translate(0, 0, -CARD_DEPTH / 2)
  const rimMat = new T.MeshStandardMaterial({
    color: 0xe6e2d8,
    emissive: 0xfff3d8,
    emissiveIntensity: 0,
    metalness: 0.65,
    roughness: 0.28,
    envMap: env,
    envMapIntensity: 0.85,
    transparent: true,
    opacity: 0,
  })
  const rim = new T.Mesh(rimGeo, rimMat)
  rim.renderOrder = 7

  const faceGeo = normalizedCardFace(CARD_W, CARD_H, CARD_R)
  const backMap = cardBackTexture('guaranteed')
  let chanceBackMap: T.CanvasTexture | null = null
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
  backFace.position.z = FRONT_FACE_Z
  backFace.renderOrder = 7

  // Color-exact front face matching the DOM card 1:1 at handoff.
  const frontCanvas = document.createElement('canvas')
  frontCanvas.width = 660
  frontCanvas.height = Math.round(660 * CARD_ASPECT)
  paintCardFront(frontCanvas)
  const frontMap = new T.CanvasTexture(frontCanvas)
  frontMap.colorSpace = T.SRGBColorSpace
  frontMap.anisotropy = 4
  const frontMat = cardFrontMaterial(frontMap)
  const frontFace = new T.Mesh(faceGeo, frontMat)
  frontFace.rotation.y = pi
  frontFace.position.z = -FRONT_FACE_Z
  frontFace.renderOrder = 7

  // Specular light-sweep overlay across the front face as it reveals.
  const sheenMat = sheenMaterial()
  const sheenMesh = new T.Mesh(faceGeo, sheenMat)
  sheenMesh.rotation.y = pi
  sheenMesh.position.z = -(FRONT_FACE_Z + 0.003)
  sheenMesh.renderOrder = 8

  // World-locked studio drop shadow plane (stays camera-facing; never back-face culled during 180° flip).
  const cardShadeMap = cardShadowTexture()
  const shadeMat = new T.MeshBasicMaterial({
    map: cardShadeMap,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
  })
  const shade = new T.Mesh(new T.PlaneGeometry(CARD_W * (512 / 300), CARD_H * (640 / 396)), shadeMat)
  shade.visible = false
  shade.renderOrder = 6

  group.add(rim, backFace, frontFace, sheenMesh)
  return {
    group,
    shade,
    rimMat,
    backMat,
    frontMat,
    sheenMat,
    shadeMat,
    cardShadeMap,
    backMap,
    getChanceBackMap: () => chanceBackMap,
    frontMap,
    frontCanvas,
    frontFace,
    setBackVariant(variant: 'guaranteed' | 'chance') {
      if (variant === 'chance' && !chanceBackMap) {
        chanceBackMap = cardBackTexture('chance')
      }
      backMat.map = variant === 'chance' && chanceBackMap ? chanceBackMap : backMap
      backMat.needsUpdate = true
    },
    setFront(spec: CardFrontSpec) {
      paintCardFront(frontCanvas, spec)
      frontMap.needsUpdate = true
    },
    setOpacity(v: number) {
      rimMat.opacity = v
      backMat.opacity = v
      frontMat.uniforms.opacity.value = v
    },
  }
}

export interface CapsuleOptions {
  /** Render a still frame: no idle breathing and no pointer easing. */
  still?: boolean
  /** Skip building unboxing card/confetti/motes (ideal for ClosedCapsule on LoginScreen). */
  closedOnly?: boolean
  onFailure: () => void
}

export interface PlayOptions {
  /** Optional promise (e.g. live claim API + gifticon preload) that settles before the 180° flip. */
  ready?: Promise<unknown>
  /** Fires at the 90° midpoint of the card flip (ideal for a subtle haptic accent). */
  onFlip?: () => void
  /** Reports the chosen flip direction (+1 or -1). */
  onDirection?: (dir: 1 | -1) => void
}

export function createCapsule(
  canvas: HTMLCanvasElement,
  { still = false, closedOnly = false, onFailure }: CapsuleOptions,
) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    stencil: false,
    powerPreference: 'high-performance',
  })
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
  const {
    top,
    bottom,
    glass,
    glow,
    ceramic,
    steel,
    tray,
    groove,
    trayMap,
    seamMat,
    orbitGroup,
    orbitRing,
    hairlineRing,
    orbitMat,
    hairlineMat,
    gemMat,
    orbitShared,
  } = capsule(env.texture)
  root.add(bottom, top, orbitGroup)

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

  // Warm low-saturation champagne light spill grounding the glowing capsule on the studio floor.
  const floorGlowMap = radial([
    [0, '#f3dab066'],
    [0.36, '#f5e2c038'],
    [0.7, '#f7ebd414'],
    [1, '#f7ebd400'],
  ])
  const floorGlowMat = new T.MeshBasicMaterial({
    map: floorGlowMap,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  })
  const floorGlow = new T.Mesh(new T.PlaneGeometry(1, 1), floorGlowMat)
  floorGlow.rotation.x = -pi / 2
  floorGlow.scale.set(2.9, 2.9, 1)
  floorGlow.position.set(0.06, -1.0004, 0.12)
  floorGlow.renderOrder = -1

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

  const card = closedOnly ? null : buildCard(env.texture)
  const pieces = closedOnly ? null : confetti()
  const motes = closedOnly ? null : lightMotes()
  const halo = closedOnly ? null : shockRing()
  if (halo) halo.mesh.position.set(0, seam, 0.2)
  const key = new T.DirectionalLight(0xffffff, 1.45)
  const keyHome = new T.Vector3(-4.8, 5.2, 4.4)
  key.position.copy(keyHome)
  const fill = new T.HemisphereLight(0xffffff, 0xe8e7e4, 1.65)
  scene.add(shadow, contact, floorGlow, root, bloom, flare, key, fill)
  if (halo && card && motes && pieces) {
    scene.add(halo.mesh, card.shade, card.group, motes.mesh, pieces.mesh)
  }

  let viewHeight = 600,
    cardWidth = 300
  function measureCardWidth(w: number, h: number) {
    const probe = canvas.parentElement?.querySelector<HTMLElement>('.cps-measure')
    if (probe) {
      const rect = probe.getBoundingClientRect()
      if (rect.width > 0) return rect.width
    }
    return h <= 620 ? Math.min(w * 0.78, h * 0.48, 300) : Math.min(w * 0.78, h * 0.44, 330)
  }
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
    cardWidth = measureCardWidth(w, h)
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
  const motion = {
    age0: 0,
    age1: 0,
    moteAge: 0,
    twist: 0,
    eased: 0,
    spinOffset: 0,
    shake: 0,
    power: 1,
    seamGlow: 0,
    seamArc: 0,
    camDist: distance,
    cardOpacity: 0,
  }
  const clock = new T.Timer()
  const sphereWorld = new T.Vector3()
  function render() {
    if (disposed || failed || document.hidden) return
    clock.update()
    const t = clock.getElapsed()
    pose.lerp(target, still ? 1 : 1 - Math.exp(-clock.getDelta() * 9))
    motion.eased += (motion.twist - motion.eased) * (still ? 1 : 0.22)
    const twist = motion.eased
    if (!timeline) {
      root.rotation.set(
        pose.y * 0.16,
        pose.x * 0.5 + twist * 0.25 + motion.spinOffset,
        -pose.x * 0.085 - twist * 0.05,
      )
      top.rotation.y = twist * 1.2
      top.position.y = Math.abs(twist) * 0.05
      const breath = still ? 0 : 0.055 * Math.sin(t * 1.7)
      glow.uniforms.power.value = 1 + breath + Math.abs(twist) * 0.9
      const absTwist = Math.abs(twist)
      seamMat.uniforms.progress.value = Math.min(1, absTwist * 1.12)
      seamMat.uniforms.opacity.value = Math.min(0.92, absTwist * 1.05)
      seamMat.uniforms.dir.value = twist < 0 ? -1 : 1
      floorGlowMat.opacity = 0.26 + breath * 0.6 + absTwist * 0.34
      if (orbitGroup.visible && !still) {
        orbitRing.rotation.z = -0.18 + t * 0.46
        orbitRing.rotation.x = pi * 0.42 + Math.sin(t * 1.1) * 0.045
        hairlineRing.rotation.z = 0.24 - t * 0.28
        hairlineRing.rotation.y = -0.26 + Math.cos(t * 0.85) * 0.06
      }
    } else {
      glow.uniforms.power.value = motion.power
      seamMat.uniforms.opacity.value = motion.seamGlow
      seamMat.uniforms.progress.value = motion.seamArc
      camera.position.set(0, Math.sin(elevation) * motion.camDist, Math.cos(elevation) * motion.camDist)
      camera.lookAt(0, 0, 0)
      if (card) {
        card.setOpacity(motion.cardOpacity)
        if (card.group.visible && card.shadeMat.opacity > 0.001) {
          card.shade.visible = true
          card.shade.quaternion.copy(camera.quaternion)
          card.shade.position.set(
            card.group.position.x,
            card.group.position.y - Math.sin(elevation) * 0.06 - 0.02 * card.group.scale.y,
            card.group.position.z - Math.cos(elevation) * 0.06,
          )
          // Shadow narrows realistically as the card passes edge-on (90°), then restores 1:1 at 180°.
          const widthFactor = 0.28 + 0.72 * Math.abs(Math.cos(card.group.rotation.y))
          card.shade.scale.set(card.group.scale.x * widthFactor, card.group.scale.y, 1)
        } else {
          card.shade.visible = false
        }
      }
    }
    root.position.x = motion.shake * Math.sin(t * 88)
    if (orbitGroup.visible) {
      camera.updateMatrixWorld()
      sphereWorld.set(root.position.x, root.position.y, root.position.z)
      orbitShared.sphereCenter.value.copy(sphereWorld).applyMatrix4(camera.matrixWorldInverse)
      orbitShared.sphereRadius.value = 1.008 * root.scale.x
      orbitShared.time.value = t
    }
    glow.uniforms.shift.value.set(pose.x * 0.1, -pose.y * 0.07)
    key.position.set(keyHome.x + pose.x * 3.4, keyHome.y - pose.y * 2.2, keyHome.z)
    glass.envMapRotation.y = steel.envMapRotation.y = ceramic.envMapRotation.y = pose.x * 0.9 + twist * 0.5
    steel.envMapRotation.x = pose.y * 0.35
    pieces?.update(motion.age0, motion.age1)
    motes?.update(motion.moteAge)
    renderer.render(scene, camera)
  }

  // Pause the rAF loop completely when tab is backgrounded (0% idle CPU/GPU drain).
  function onVisibility() {
    if (disposed || failed) return
    if (document.hidden) {
      renderer.setAnimationLoop(null)
    } else {
      clock.update()
      renderer.setAnimationLoop(render)
    }
  }
  document.addEventListener('visibilitychange', onVisibility)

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
    const targets: unknown[] = [
      motion,
      root.rotation,
      root.position,
      root.scale,
      top.position,
      top.rotation,
      bottom.position,
      floorGlowMat,
      glow.uniforms.silhouette,
      glow.uniforms.tint,
      glass.color,
      glass.emissive,
      ceramic.color,
      steel.color,
      orbitGroup.scale,
      orbitMat.uniforms.opacity,
      hairlineMat.uniforms.opacity,
      gemMat.uniforms.opacity,
    ]
    if (card) {
      targets.push(
        card.group.position,
        card.group.rotation,
        card.group.scale,
        card.shadeMat,
        card.rimMat,
        card.sheenMat.uniforms.sweep,
        card.sheenMat.uniforms.alpha,
      )
    }
    if (halo) {
      targets.push(halo.mat.uniforms.progress, halo.mat.uniforms.alpha)
    }
    gsap.killTweensOf(targets)
    renderer.setAnimationLoop(null)
    document.removeEventListener('visibilitychange', onVisibility)
    canvas.removeEventListener('webglcontextlost', lost)
    const resources = new Set<{ dispose(): void }>([
      trayMap,
      shadowMap,
      contactMap,
      floorGlowMap,
      flareMap,
      env,
    ])
    if (motes) resources.add(motes.map)
    if (card) {
      resources.add(card.cardShadeMap)
      resources.add(card.backMap)
      const cbm = card.getChanceBackMap()
      if (cbm) resources.add(cbm)
      resources.add(card.frontMap)
    }
    scene.traverse((o) => {
      if (o instanceof T.Mesh) resources.add(o.geometry)
      if (o instanceof T.Mesh || o instanceof T.Sprite) {
        const m = o.material as T.Material | T.Material[]
        ;(Array.isArray(m) ? m : [m]).forEach((x) => resources.add(x))
      }
    })
    pieces?.mesh.dispose()
    motes?.mesh.dispose()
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
  const tmpG = new T.Color(),
    tmpE = new T.Color(),
    tmpC = new T.Color(),
    tmpS = new T.Color()
  return {
    dispose,
    tilt(x: number, y: number) {
      target.set(x, y)
    },
    twist(amount: number) {
      motion.twist = amount
    },
    setCardFront(spec: CardFrontSpec) {
      if (!disposed && card) card.setFront(spec)
    },
    /** Smoothly morphs the 3D capsule finish between pearl-white ('guaranteed') and obsidian-gold orbital ('chance'). */
    setVariant(variant: 'guaranteed' | 'chance', immediate = false) {
      if (disposed || timeline) return
      const isChance = variant === 'chance'
      const gCol = tmpG.setHex(isChance ? 0x26282e : 0xbfbfbd)
      const gEmi = tmpE.setHex(isChance ? 0x191b20 : 0x7c7c7a)
      const cCol = tmpC.setHex(isChance ? 0x1e2025 : 0xf7f6f1)
      const sCol = tmpS.setHex(isChance ? 0xd6b56d : 0xa3a4a3)
      const tintTarget = isChance ? 1 : 0
      card?.setBackVariant(variant)
      if (immediate) {
        glass.color.copy(gCol)
        glass.emissive.copy(gEmi)
        ceramic.color.copy(cCol)
        steel.color.copy(sCol)
        glow.uniforms.tint.value = tintTarget
        orbitGroup.visible = isChance
        orbitGroup.scale.setScalar(isChance ? 1 : 0.82)
        orbitMat.uniforms.opacity.value = isChance ? 0.98 : 0
        hairlineMat.uniforms.opacity.value = isChance ? 0.78 : 0
        gemMat.uniforms.opacity.value = isChance ? 1 : 0
        return
      }
      const dur = 0.48
      gsap.to(glass.color, { r: gCol.r, g: gCol.g, b: gCol.b, duration: dur, ease: 'power2.out', overwrite: 'auto' })
      gsap.to(glass.emissive, { r: gEmi.r, g: gEmi.g, b: gEmi.b, duration: dur, ease: 'power2.out', overwrite: 'auto' })
      gsap.to(ceramic.color, { r: cCol.r, g: cCol.g, b: cCol.b, duration: dur, ease: 'power2.out', overwrite: 'auto' })
      gsap.to(steel.color, { r: sCol.r, g: sCol.g, b: sCol.b, duration: dur, ease: 'power2.out', overwrite: 'auto' })
      gsap.to(glow.uniforms.tint, { value: tintTarget, duration: dur, ease: 'power2.out', overwrite: 'auto' })
      // Tactile playful spin + elastic scale pop when switching capsules!
      gsap.to(motion, {
        spinOffset: motion.spinOffset + (isChance ? 0.85 : -0.85),
        duration: 0.56,
        ease: 'power3.out',
        overwrite: 'auto',
      })
      gsap.fromTo(
        root.scale,
        { x: 0.93, y: 0.93, z: 0.93 },
        { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(1.6)', overwrite: 'auto' },
      )
      if (isChance) {
        orbitGroup.visible = true
        gsap.to(orbitGroup.scale, { x: 1, y: 1, z: 1, duration: 0.56, ease: 'back.out(1.4)', overwrite: 'auto' })
        gsap.to(orbitMat.uniforms.opacity, { value: 0.98, duration: 0.36, ease: 'power2.out', overwrite: 'auto' })
        gsap.to(hairlineMat.uniforms.opacity, { value: 0.78, duration: 0.42, ease: 'power2.out', overwrite: 'auto' })
        gsap.to(gemMat.uniforms.opacity, { value: 1, duration: 0.36, ease: 'power2.out', overwrite: 'auto' })
      } else {
        gsap.to(orbitGroup.scale, { x: 0.82, y: 0.82, z: 0.82, duration: 0.32, ease: 'power2.in', overwrite: 'auto' })
        gsap.to([orbitMat.uniforms.opacity, hairlineMat.uniforms.opacity, gemMat.uniforms.opacity], {
          value: 0,
          duration: 0.28,
          ease: 'power2.out',
          overwrite: 'auto',
          onComplete: () => {
            if (glow.uniforms.tint.value < 0.5) orbitGroup.visible = false
          },
        })
      }
    },
    /** snap: halves let go · land: swap in the DOM card · done: scene is empty. */
    play(snap: () => void, land: () => void, done: () => void, options: PlayOptions = {}) {
      if (timeline || disposed || !card || !halo) return
      size()
      const sign: 1 | -1 = motion.eased < 0 ? -1 : 1
      options.onDirection?.(sign)
      const tensionEnd = 0.4
      const cut = 0.48 // Includes an 80ms breath-holding micro-beat right before the pop!

      // Exact optical-axis landing target with perspective compensation for the card's front face Z-plane.
      const landY = Math.sin(elevation) * LAND_Z
      const landZ = Math.cos(elevation) * LAND_Z
      const dCard = distance - LAND_Z
      const K = viewHeight / (2 * Math.tan((camera.fov * pi) / 360))
      const fit = (cardWidth * dCard) / (CARD_W * K + cardWidth * FRONT_FACE_Z)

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
        const flipDur = 0.68
        // Handoff happens right when 100% of rotation, translation, and scale have settled to exact 1:1.
        const handoffAt = flipDur

        // Hero 180° Y-flip with graceful buoyant apex and exact 1:1 dead-center landing.
        ft.to(
          card.group.rotation,
          { y: sign * pi, x: -elevation, z: 0, duration: flipDur, ease: 'power3.inOut' },
          0,
        )
          .to(
            card.group.position,
            { x: 0, z: landZ, duration: flipDur, ease: 'power3.inOut' },
            0,
          )
          .to(card.group.position, { y: landY + 0.2, duration: 0.24, ease: 'power2.out' }, 0)
          .to(card.group.position, { y: landY, duration: flipDur - 0.24, ease: 'power3.out' }, 0.24)
          .to(
            card.group.scale,
            { x: fit, y: fit, z: fit, duration: flipDur, ease: 'power3.out' },
            0,
          )
          // Subtle depth kick, 90° bevel rim glint & champagne halo pulse right at edge-on midpoint.
          .call(() => options.onFlip?.(), [], 0.28)
          .to(card.rimMat, { emissiveIntensity: 0.62, duration: 0.12, ease: 'power2.out' }, 0.22)
          .to(card.rimMat, { emissiveIntensity: 0, duration: 0.2, ease: 'power2.out' }, 0.34)
          .to(motion, { camDist: distance - 0.22, duration: 0.26, ease: 'power2.in' }, 0.04)
          .to(motion, { camDist: distance, duration: 0.36, ease: 'power2.out' }, 0.3)
          .set(bloom.position, { x: 0, y: landY, z: landZ - 0.35 }, 0.22)
          .fromTo(bloom.scale, { x: 1.5, y: 1.5 }, { x: 4.1, y: 4.1, duration: 0.54, ease: 'power2.out' }, 0.24)
          .fromTo(bloomMat, { opacity: 0 }, { opacity: 0.62, duration: 0.12, ease: 'power2.out' }, 0.24)
          .to(bloomMat, { opacity: 0, duration: 0.42, ease: 'power2.out' }, 0.36)
          // Secondary celebratory confetti burst + delicate halo ripple on flip reveal.
          .to(motion, { age1: 2.35, duration: 2.35, ease: 'none' }, 0.26)
          .set(halo.mesh, { visible: true }, 0.24)
          .set(halo.mesh.position, { x: 0, y: landY, z: landZ - 0.3 }, 0.24)
          .fromTo(halo.mat.uniforms.progress, { value: 0.08 }, { value: 1, duration: 0.56, ease: 'power2.out' }, 0.24)
          .fromTo(halo.mat.uniforms.alpha, { value: 0.48 }, { value: 0, duration: 0.56, ease: 'power2.out' }, 0.24)
          .set(halo.mesh, { visible: false }, 0.82)
          // Subtle diagonal gloss sheen sweeping across the real front face (finishes cleanly by handoff).
          .set(card.sheenMat.uniforms.alpha, { value: 1 }, 0.32)
          .fromTo(
            card.sheenMat.uniforms.sweep,
            { value: -0.35 },
            { value: 1.55, duration: 0.36, ease: 'power2.out' },
            0.32,
          )
          .to(card.sheenMat.uniforms.alpha, { value: 0, duration: 0.08, ease: 'power1.out' }, handoffAt - 0.06)
          // Zero-seam handoff: 3D card is 100% flat & pixel-locked to DOM card, then cross-dissolves cleanly.
          .call(land, [], handoffAt)
          .to(motion, { cardOpacity: 0, duration: 0.12, ease: 'power1.out' }, handoffAt)
          .to(card.shadeMat, { opacity: 0, duration: 0.12, ease: 'power1.out' }, handoffAt)
          .set(card.group, { visible: false }, handoffAt + 0.13)
          .set(card.shade, { visible: false }, handoffAt + 0.13)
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
      seamMat.uniforms.dir.value = sign
      motion.seamArc = seamMat.uniforms.progress.value
      motion.seamGlow = seamMat.uniforms.opacity.value
      // Phase 1: Anticipation — organic squash, rattle, twist from current angle (no reverse snap),
      // 360° bayonet seam light unzipping, studio floor champagne spill, then 80ms micro-beat.
      tl.to(motion, { shake: 0.022, duration: 0.12, ease: 'power1.in' }, 0)
        .to(motion, { shake: 0, duration: 0.04, ease: 'power1.out' }, tensionEnd - 0.02)
        .to(root.scale, { x: 1.026, y: 0.966, z: 1.026, duration: tensionEnd, ease: 'power2.inOut' }, 0)
        .to(root.rotation, { z: '+=0.028', duration: 0.046, repeat: 6, yoyo: true, ease: 'sine.inOut' }, 0.04)
        .to(motion, { power: 3.7, duration: cut, ease: 'power2.in' }, 0)
        .to(motion, { seamArc: 1, duration: tensionEnd, ease: 'power2.inOut' }, 0)
        .to(motion, { seamGlow: 0.98, duration: cut, ease: 'power2.in' }, 0)
        .to(floorGlowMat, { opacity: 0.85, duration: cut, ease: 'power2.in' }, 0)
        .to(motion, { camDist: distance - 0.38, duration: tensionEnd, ease: 'power2.in' }, 0)
        .to(top.rotation, { y: `+=${sign * 0.96}`, duration: tensionEnd, ease: 'power2.in' }, 0)
        .to(top.position, { y: 0.052, duration: tensionEnd, ease: 'power2.in' }, 0)
        .to([shadowMat, contactMat], { opacity: 0.6, duration: cut }, 0)

        // Phase 2: Pressurized Pop — elastic rebound, champagne halo shockwave, rising light motes.
        .call(snap, [], cut)
        .set(motion, { shake: 0 }, cut)
        .to(glow.uniforms.silhouette, { value: 0, duration: 0.08, ease: 'power1.out' }, cut - 0.02)
        .to(motion, { seamGlow: 0, duration: 0.18, ease: 'power2.out' }, cut)
        .to(orbitGroup.scale, { x: 1.55, y: 1.55, z: 1.55, duration: 0.34, ease: 'power2.out' }, cut)
        .to(
          [orbitMat.uniforms.opacity, hairlineMat.uniforms.opacity, gemMat.uniforms.opacity],
          { value: 0, duration: 0.24, ease: 'power1.out' },
          cut,
        )
        .set(orbitGroup, { visible: false }, cut + 0.36)
        .to(floorGlowMat, { opacity: 0, duration: 0.34, ease: 'power2.out' }, cut + 0.04)
        .to(root.scale, { x: 1.036, y: 1.036, z: 1.036, duration: 0.11, ease: 'power2.out' }, cut)
        .to(root.scale, { x: 1, y: 1, z: 1, duration: 0.22, ease: 'power2.out' }, cut + 0.11)
        .to(motion, { camDist: distance, duration: 0.48, ease: 'power2.out' }, cut)
        .to(flareMat, { opacity: 1, duration: 0.07 }, cut - 0.02)
        .to(bloomMat, { opacity: 0.92, duration: 0.09 }, cut - 0.02)
        .fromTo(flare.scale, { x: 2.2, y: 0.22 }, { x: 6.0, y: 1.05, duration: 0.52, ease: 'power2.out' }, cut - 0.02)
        .to(bloom.scale, { x: 4.0, y: 4.0, duration: 0.6, ease: 'power2.out' }, cut)
        .to(flareMat, { opacity: 0, duration: 0.44, ease: 'power2.out' }, cut + 0.07)
        .to(bloomMat, { opacity: 0, duration: 0.52, ease: 'power1.out' }, cut + 0.14)
        // Delicate expanding champagne halo ring at the pop.
        .set(halo.mesh, { visible: true }, cut)
        .set(halo.mesh.position, { x: 0, y: seam, z: 0.25 }, cut)
        .fromTo(halo.mat.uniforms.progress, { value: 0.05 }, { value: 1, duration: 0.58, ease: 'power2.out' }, cut)
        .fromTo(halo.mat.uniforms.alpha, { value: 0.65 }, { value: 0, duration: 0.58, ease: 'power2.out' }, cut)
        .set(halo.mesh, { visible: false }, cut + 0.6)

        // Frosted dome unscrews, lifts, and dissolves.
        .to(top.position, { y: 2.75, x: sign * 0.26, duration: 0.78, ease: 'power3.out' }, cut)
        .to(top.rotation, { y: sign * 3.6, x: -0.5, z: -sign * 0.3, duration: 0.8, ease: 'power2.out' }, cut)
        .to(glass, { opacity: 0, duration: 0.4, ease: 'power1.in' }, cut + 0.26)
        .to(glow.uniforms.fade, { value: 0, duration: 0.4, ease: 'power1.in' }, cut + 0.26)
        .to(motion, { power: 1.2, duration: 0.48 }, cut + 0.1)

        // Ceramic base sinks gently and clears cleanly behind the emerging card (depthWrite off prevents Z-clip).
        .call(
          () => {
            fading.forEach((m) => {
              m.transparent = true
              m.depthWrite = false
            })
          },
          [],
          cut + 0.06,
        )
        .to(fading, { opacity: 0, duration: 0.26, ease: 'power1.in' }, cut + 0.06)
        .to(bottom.position, { y: -0.68, duration: 0.36, ease: 'power2.in' }, cut + 0.06)
        .to([shadowMat, contactMat], { opacity: 0, duration: 0.26 }, cut + 0.08)
        .set(root, { visible: false }, cut + 0.68)

        // Stage 1 confetti + airy rising champagne motes burst out of the ring.
        .to(motion, { age0: 2.35, duration: 2.35, ease: 'none' }, cut + 0.04)
        .to(motion, { moteAge: 2.85, duration: 2.85, ease: 'none' }, cut + 0.02)

        // Phase 3: Card rises cleanly from inside the glowing tray.
        .set(card.group, { visible: true }, cut + 0.06)
        .fromTo(
          card.group.position,
          { x: 0, y: seam + 0.06, z: 0.04 },
          { x: 0, y: landY + 0.18, z: landZ * 0.6, duration: 0.5, ease: 'power3.out' },
          cut + 0.06,
        )
        .fromTo(
          card.group.scale,
          { x: 0.14, y: 0.14, z: 0.14 },
          { x: fit * 0.82, y: fit * 0.82, z: fit * 0.82, duration: 0.5, ease: 'power3.out' },
          cut + 0.06,
        )
        .fromTo(
          card.group.rotation,
          { x: -0.28, y: -sign * 0.16, z: sign * 0.1 },
          { x: -elevation - 0.04, y: 0, z: 0, duration: 0.48, ease: 'power2.out' },
          cut + 0.06,
        )
        .to(motion, { cardOpacity: 1, duration: 0.18, ease: 'power1.out' }, cut + 0.06)
        .to(card.shadeMat, { opacity: 0.85, duration: 0.34, ease: 'power1.out' }, cut + 0.14)

        // Phase 4: Seamless flip immediately when ready, or weightless hover until API resolves.
        .call(
          () => {
            if (disposed) return
            if (readyResolved) {
              startFlip()
            } else {
              waitingForReady = true
              hoverTween = gsap.to(card.group.position, {
                y: '+=0.04',
                duration: 0.68,
                repeat: -1,
                yoyo: true,
                ease: 'sine.inOut',
              })
            }
          },
          [],
          cut + 0.52,
        )
    },
  }
}
export type CapsuleStage = ReturnType<typeof createCapsule>
