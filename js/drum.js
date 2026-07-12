/* ============================================================
   KINETIC IMAGERY DRUM (real three.js) - ONE MOUNT
   Port of the owner's reference kinetic cylindrical gallery:
   KineticScene.jsx + DisplayCylinder.jsx + MarqueeStrip.jsx +
   webgl/materials/MeshMarqueeMaterial.js, re-hosted as a plain
   script driving the vendored js/lib/three.module.js (r184).

   MOUNT - SECTION "TRAINED TO WORK IN THE REAL WORLD" (#drum):
   the full reference drum - display cylinders + marquee rings,
   locked, idle texture-offset rotation (round 9 behavior).
   Round 13: the hero ambient mount is GONE - the hero background
   is a compressed video now (assets/video/bagram.mp4); this
   module serves only the section drum.
   Round 13 fixes:
   · the round-12 stop-on-interaction listener is DELETED - it
     fired on the first scroll/click after boot and froze the
     drum permanently. The idle rotation now runs whenever the
     drum is on screen (reduced-motion users never boot it).
   · wrap-seam fix: setupCylinderTextureMapping snaps repeat.x so
     a WHOLE number of tiles spans the circumference - the
     geometry's u=1/u=0 junction lands exactly on a tile border
     and reads like every other tile boundary (previously the
     fractional repeat cut mid-tile: a hard vertical seam).

   PORTED VERBATIM (reference constants kept):
   · sceneConfig - camera FOV 5 @ z 100, group tilt [-0.4,0,0],
     itemCount 6, verticalGap 3.0, cylinderRadius 4.0, cylinder
     height 2.2, per-cylinder texture offset step 0.3, marquee at
     radius+0.7 with z-tilt 0.300, backfaceRepeatX 5,
     rotateSpeed 1.0, renderer SRGB + NoToneMapping + DPR ≤ 2
   · useTextureManager speeds - display 0.01 UV/s, marquee 1/30 UV/s
   · setupCylinderTextureMapping - aspect-correct panoramic wrap
   · DisplayCylinder - open-ended front+back CylinderGeometry
     (100 radial segs), back face = stack-blurred (radius 2 × 3
     passes) canvas darkened to 0.05 - the reference's depth trick
   · MeshMarqueeMaterial - front saturation (1.1) + contrast
     (pow 0.9) boost, animated pal() gradient backface,
     repeatX = backfaceRepeatX × 0.1, time × 0.1 scroll
   · MarqueeStrip geometry - height r×0.07, radialSeg r×80,
     heightSeg r×10, DoubleSide

   ADAPTED FOR THIS PAGE (each site-specific, not reinvented physics):
   · texture is COMPOSED AT RUNTIME on a canvas from the imagery
     section's own static strips (founder field photography only),
     captions burned in the page's mono style - the reference
     loaded a prebuilt jpg; composed ONCE and shared by both mounts
   · transparent canvas composited on the page's dark field
   · shader hook targets '#include <opaque_fragment>' (r184 renamed
     the reference's 'output_fragment' chunk); pal() constants
     re-tuned from the reference's purple to the page palette
   · LOCKED (round 9, owner item 7): OrbitControls is gone entirely -
     no drag, no zoom, no pan. The camera is fixed; the drums' idle
     auto-rotation is the texture-offset scroll, exactly the
     reference's resting state
   · marquee texture repeat [8,1]→[2,1] so the feature-name ticker
     stays legible; marquee texture cloned per ring
   · backface blur runs on a ≤2048px downscale and the darkened
     texture is built ONCE and shared/cloned across mounts
   · render pauses offscreen (IntersectionObserver) and on hidden
     tab; full dispose on pagehide
   FALLBACK: prefers-reduced-motion, file:// (canvas-composed
   textures would taint WebGL), no WebGL2, or any load failure →
   this script exits; the imagery band keeps its static tile strips
   and the hero keeps its static darkened olive field.
   ============================================================ */
;(function () {
  'use strict'

  const SCRIPT_BASE = (document.currentScript && document.currentScript.src) || location.href

  const strips = document.getElementById('rotor')
  if (!strips) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  if (location.protocol === 'file:') return

  /* WebGL2 probe (three r184 requires it) + real texture-size budget */
  let MAX_TEX = 4096
  try {
    const probe = document.createElement('canvas')
    const gl = probe.getContext('webgl2')
    if (!gl) return
    MAX_TEX = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096, 8192)
    const lose = gl.getExtension('WEBGL_lose_context')
    if (lose) lose.loseContext()
  } catch (e) { return }

  /* ── reference constants (sceneConfig + useTextureManager + KineticScene) ── */
  const CFG = {
    cameraFOV: 5,
    cameraZ: 100,
    cameraTarget: [0, -0.04, 0], // reference [-2.90,-0.04,0]; x centered here (no side panel)
    itemCount: 6,
    verticalGap: 3.0,
    groupRotation: [-0.4, 0, 0],
    cylinderRadius: 4.0,
    cylinderHeight: 2.2,
    offsetStep: 0.3,
    marqueeBoost: 0.7,
    marqueeTilt: 0.300,
    backfaceRepeatX: 5,
    speeds: { display: 0.01, marquee: 1 / 30 },
    rotateSpeed: 1.0,
    dampingFactor: 0.08
  }
  const MONO = '"IBM Plex Mono","Cascadia Mono","SF Mono",Consolas,monospace'
  const PAL = {
    bg: '#12130c', cell: '#191a12', renderBg: '#0e0f0a', plate: '#eef0f0',
    line: '#3b3c2e', capBg: '#15160f', capText: '#a49d79',
    khaki: '#d6cf9f', warn: '#cfa84f', green: '#7dff8c', band: '#14150e'
  }

  /* ── the mount (round 13: section drum only; the hero is video now) ── */
  const mounts = []
  const bandSection = document.getElementById('imagery')
  const bandMount = document.getElementById('drum')
  if (bandSection && bandMount) {
    mounts.push({ key: 'band', section: bandSection, mount: bandMount, booted: false })
  }
  if (!mounts.length) return

  /* round 13: the round-12 stop-on-interaction freeze is deleted. It
     listened for pointerdown/keydown/wheel/touchstart and zeroed the
     delta forever - so the first scroll after boot froze the drum on
     load (the owner's round-13 bug A/B). The drum is locked (no drag)
     and its idle rotation is the whole point of the band; it now spins
     whenever visible. Reduced-motion users never boot this script. */

  /* shared-assets promise - built once, shared across boots */
  let assetsPromise = null

  /* boot trigger: lazily, just before the section scrolls into range */
  mounts.forEach((m) => {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting && !m.booted) { io.disconnect(); bootMount(m) }
      })
    }, { rootMargin: '500px 0px' })
    io.observe(m.mount)
  })

  /* ── shared assets - three module, fonts, composed textures: built ONCE ── */
  function loadAssets () {
    if (assetsPromise) return assetsPromise
    /* viewer.bundle.js carries its own inlined three and already set
       window.__THREE__ - clear it around the import so the module's
       multiple-instances console warning never fires */
    const hadThree = window.__THREE__
    try { delete window.__THREE__ } catch (e) {}
    const fonts = (document.fonts && document.fonts.ready)
      ? document.fonts.ready.catch(() => {})
      : Promise.resolve()
    assetsPromise = Promise.all([
      import(new URL('lib/three.module.js', SCRIPT_BASE).href),
      fonts
    ]).then((mods) => {
      if (hadThree !== undefined && window.__THREE__ === undefined) window.__THREE__ = hadThree
      return loadImages(collectTiles()).then((loaded) => {
        if (!loaded || loaded.length < 8) throw new Error('tiles unavailable')
        const stripCanvas = composeStrip(loaded)
        return {
          THREE: mods[0],
          stripCanvas,
          backCanvas: buildBackface(stripCanvas),
          tiles: loaded.length /* seam fix: whole-tile snap needs the count */
        }
      })
    })
    return assetsPromise
  }

  function bootMount (m) {
    if (m.booted) return
    m.booted = true
    loadAssets().then((assets) => build(assets, m)).catch((err) => {
      /* any failure → static fallbacks remain; keep the console clean */
      if (window.console && console.debug) console.debug('[drum] static fallback (' + m.key + '):', err && err.message)
    })
  }

  /* ── tile collection: the static strips ARE the source manifest ── */
  function collectTiles () {
    const items = []
    const seen = Object.create(null)
    strips.querySelectorAll('.rt').forEach((rt) => {
      if (rt.classList.contains('is-sil')) return
      const img = rt.querySelector('img')
      const cap = rt.querySelector('figcaption')
      if (!img) return
      const src = img.getAttribute('src')
      if (!src || seen[src]) return
      seen[src] = 1
      items.push({
        src,
        caption: (cap ? cap.textContent : '').trim().toUpperCase(),
        plate: rt.classList.contains('is-plate'),
        render: src.indexOf('renders/') !== -1
      })
    })
    return items
  }

  function loadImages (items) {
    return Promise.all(items.map((item) => new Promise((resolve) => {
      const im = new Image()
      im.decoding = 'async'
      im.onload = () => resolve({ item, im })
      im.onerror = () => resolve(null)
      im.src = item.src
    }))).then((list) => list.filter((e) => e && e.im.naturalWidth > 0))
  }

  /* ── panoramic strip, composed at runtime; captions burned in mono ── */
  function composeStrip (list) {
    const n = list.length
    const cellW = Math.floor(Math.min(MAX_TEX, 8192) / n)
    const cellH = 212
    const capH = 42 /* two mono lines - provenance prefix + subject */
    const pad = 4
    const c = document.createElement('canvas')
    c.width = cellW * n
    c.height = cellH
    const x2 = c.getContext('2d')
    x2.fillStyle = PAL.bg
    x2.fillRect(0, 0, c.width, c.height)
    list.forEach((e, i) => {
      const x = i * cellW
      const iw = cellW - pad * 2
      const ih = cellH - capH - pad * 2
      x2.fillStyle = e.item.render ? PAL.renderBg : (e.item.plate ? PAL.plate : PAL.cell)
      x2.fillRect(x + pad, pad, iw, ih)
      x2.save()
      x2.beginPath()
      x2.rect(x + pad, pad, iw, ih)
      x2.clip()
      const nw = e.im.naturalWidth
      const nh = e.im.naturalHeight
      if (e.item.render) { /* transparent turntable webp → contain, like .rt img[src*="renders/"] */
        const s = Math.min((iw - 8) / nw, (ih - 8) / nh)
        x2.drawImage(e.im, x + pad + (iw - nw * s) / 2, pad + (ih - nh * s) / 2, nw * s, nh * s)
      } else { /* cover crop, like .rt img */
        const s = Math.max(iw / nw, ih / nh)
        const sw = iw / s
        const sh = ih / s
        x2.drawImage(e.im, (nw - sw) / 2, (nh - sh) / 2, sw, sh, x + pad, pad, iw, ih)
      }
      x2.restore()
      /* caption band - the .rt figcaption treatment, split into two mono
         lines (provenance prefix / subject) so nothing truncates */
      const by = cellH - capH
      x2.fillStyle = PAL.capBg
      x2.fillRect(x, by, cellW, capH)
      x2.fillStyle = PAL.line
      x2.fillRect(x, by, cellW, 1)
      try { x2.letterSpacing = '1px' } catch (err) {}
      x2.font = '500 11px ' + MONO
      x2.textAlign = 'center'
      x2.textBaseline = 'middle'
      const maxW = cellW - 12
      const cap = e.item.caption
      const sep = cap.indexOf(' · ') !== -1 ? ' · ' : (cap.indexOf(' - ') !== -1 ? ' - ' : null)
      let lines = sep ? [cap.slice(0, cap.indexOf(sep)), cap.slice(cap.indexOf(sep) + sep.length)] : [cap]
      lines = lines.slice(0, 2).map((ln) => {
        let t = ln
        while (t.length > 4 && x2.measureText(t).width > maxW) t = t.slice(0, -2)
        if (t !== ln) t = t.replace(/[\s·-]+$/, '') + '…'
        return t
      })
      if (lines.length === 1) {
        x2.fillStyle = PAL.capText
        x2.fillText(lines[0], x + cellW / 2, by + capH / 2 + 1)
      } else {
        x2.fillStyle = PAL.khaki
        x2.fillText(lines[0], x + cellW / 2, by + 12)
        x2.fillStyle = PAL.capText
        x2.fillText(lines[1], x + cellW / 2, by + 29)
      }
      x2.strokeStyle = PAL.line
      x2.lineWidth = 1
      x2.strokeRect(x + 0.5, 0.5, cellW - 1, cellH - 1)
    })
    return c
  }

  /* ── separable box blur - ported verbatim from DisplayCylinder.applyBlur ── */
  function applyBlur (ctx, canvas, radius) {
    const tempCanvas = document.createElement('canvas')
    const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true })
    tempCanvas.width = canvas.width
    tempCanvas.height = canvas.height
    tempCtx.drawImage(canvas, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)

    const passes = 3
    for (let pass = 0; pass < passes; pass++) {
      const imageData = tempCtx.getImageData(0, 0, canvas.width, canvas.height)
      const data = imageData.data
      const width = canvas.width
      const height = canvas.height
      const blurredData = new Uint8ClampedArray(data)

      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          let r = 0; let g = 0; let b = 0; let a = 0; let count = 0
          for (let i = -radius; i <= radius; i++) {
            const pixelX = Math.max(0, Math.min(width - 1, x + i))
            const index = (y * width + pixelX) * 4
            r += data[index]; g += data[index + 1]
            b += data[index + 2]; a += data[index + 3]
            count++
          }
          const ci = (y * width + x) * 4
          blurredData[ci] = r / count; blurredData[ci + 1] = g / count
          blurredData[ci + 2] = b / count; blurredData[ci + 3] = a / count
        }
      }
      for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
          let r = 0; let g = 0; let b = 0; let a = 0; let count = 0
          for (let i = -radius; i <= radius; i++) {
            const pixelY = Math.max(0, Math.min(height - 1, y + i))
            const index = (pixelY * width + x) * 4
            r += blurredData[index]; g += blurredData[index + 1]
            b += blurredData[index + 2]; a += blurredData[index + 3]
            count++
          }
          const ci = (y * width + x) * 4
          data[ci] = r / count; data[ci + 1] = g / count
          data[ci + 2] = b / count; data[ci + 3] = a / count
        }
      }
      tempCtx.putImageData(new ImageData(data, width, height), 0, 0)
    }
    ctx.drawImage(tempCanvas, 0, 0)
  }

  /* darkened + blurred back-face strip (reference: blur r2 ×3, darken ×0.05),
     built once at ≤2048px and cloned per cylinder */
  function buildBackface (strip) {
    const dw = Math.min(2048, strip.width)
    const dh = Math.max(16, Math.round(strip.height * dw / strip.width))
    const c = document.createElement('canvas')
    c.width = dw
    c.height = dh
    const ctx = c.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(strip, 0, 0, dw, dh)
    applyBlur(ctx, c, 2)
    const id = ctx.getImageData(0, 0, dw, dh)
    const d = id.data
    for (let i = 0; i < d.length; i += 4) {
      d[i] *= 0.05; d[i + 1] *= 0.05; d[i + 2] *= 0.05
    }
    ctx.putImageData(id, 0, 0)
    return c
  }

  /* ── marquee ticker texture - short FEATURE names (round 9, owner item 7);
     band mount only, composed once ── */
  let marqueeCanvas = null
  function getMarqueeCanvas () {
    if (marqueeCanvas) return marqueeCanvas
    const H = 96
    const gap = 46
    const segs = [
      { t: 'CV ORD ID', c: PAL.khaki },
      { t: '·', c: PAL.green },
      { t: 'OFFLINE LIBRARY', c: PAL.khaki },
      { t: '·', c: PAL.green },
      { t: 'BLAST CALCULATOR', c: PAL.khaki },
      { t: '·', c: PAL.green },
      { t: 'INCIDENT MANAGER', c: PAL.khaki },
      { t: '·', c: PAL.green },
      { t: 'EOD UNIVERSITY', c: PAL.khaki },
      { t: '●', c: PAL.green },
      { t: 'BOMB VISION AI', c: PAL.warn },
      { t: '●', c: PAL.green }
    ]
    const c = document.createElement('canvas')
    const ctx = c.getContext('2d')
    let fontPx = 60
    const measure = () => {
      try { ctx.letterSpacing = '4px' } catch (err) {}
      ctx.font = '600 ' + fontPx + 'px ' + MONO
      return segs.reduce((w, s) => w + ctx.measureText(s.t).width + gap, 0)
    }
    let total = measure()
    const maxW = Math.min(MAX_TEX, 8192)
    /* letter-spacing doesn't scale with the font, so shrink iteratively */
    let guard = 0
    while (total > maxW && guard++ < 6) {
      fontPx = Math.max(20, Math.floor(fontPx * maxW / total))
      total = measure()
    }
    c.width = Math.min(Math.ceil(total), maxW) /* width == content → the texture tiles seamlessly */
    c.height = H
    ctx.fillStyle = PAL.band
    ctx.fillRect(0, 0, c.width, H)
    ctx.fillStyle = PAL.line
    ctx.fillRect(0, 0, c.width, 2)
    ctx.fillRect(0, H - 2, c.width, 2)
    try { ctx.letterSpacing = '4px' } catch (err) {}
    ctx.font = '600 ' + fontPx + 'px ' + MONO
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    let x = gap / 2
    segs.forEach((s) => {
      ctx.fillStyle = s.c
      ctx.fillText(s.t, x, H / 2 + 2)
      x += ctx.measureText(s.t).width + gap
    })
    marqueeCanvas = c
    return c
  }

  /* ── setupCylinderTextureMapping - ported, + round-13 wrap-seam fix ── */
  function setupCylinderTextureMapping (texture, dimensions, radius, height) {
    const cylinderCircumference = 2 * Math.PI * radius
    const cylinderHeight = height
    const cylinderAspectRatio = cylinderCircumference / cylinderHeight

    if (dimensions.aspectRatio > cylinderAspectRatio) {
      texture.repeat.x = cylinderAspectRatio / dimensions.aspectRatio
      texture.repeat.y = 1
      /* SEAM FIX (round 13): the cylinder geometry's UV wrap (u=1 back to
         u=0) jumps the sampled strip by repeat.x. With a fractional tile
         count that jump cuts MID-TILE: a hard vertical seam. Snap repeat.x
         so a whole number of tiles spans the circumference - the junction
         then falls exactly on a tile border and looks like every other
         boundary. The tile aspect shifts by <2%, invisible. */
      if (dimensions.tiles > 0) {
        const tilesAround = Math.max(1, Math.round(texture.repeat.x * dimensions.tiles))
        texture.repeat.x = tilesAround / dimensions.tiles
      }
      texture.offset.x = (1 - texture.repeat.x) / 2
    } else {
      texture.repeat.x = 1
      texture.repeat.y = dimensions.aspectRatio / cylinderAspectRatio
    }
    texture.offset.y = (1 - texture.repeat.y) / 2
  }

  /* ── DisplayCylinder factory - ported; shared darkened texture cloned ── */
  function createDisplayCylinder (THREE, opts) {
    const uniqueTexture = opts.texture.clone()
    uniqueTexture.needsUpdate = true
    uniqueTexture.wrapS = THREE.RepeatWrapping
    uniqueTexture.wrapT = THREE.ClampToEdgeWrapping
    setupCylinderTextureMapping(uniqueTexture, opts.dimensions, opts.radius, opts.height)
    uniqueTexture.offset.x += opts.index * CFG.offsetStep

    const darkenedTexture = opts.darkTexture.clone()
    darkenedTexture.needsUpdate = true
    darkenedTexture.wrapS = uniqueTexture.wrapS
    darkenedTexture.wrapT = uniqueTexture.wrapT
    darkenedTexture.repeat.copy(uniqueTexture.repeat)
    darkenedTexture.offset.copy(uniqueTexture.offset)

    const frontGeo = new THREE.CylinderGeometry(opts.radius, opts.radius, opts.height, 100, 1, true)
    const frontMat = new THREE.MeshBasicMaterial({
      map: uniqueTexture, side: THREE.FrontSide, transparent: true, alphaTest: 0.1, toneMapped: false
    })
    const backGeo = new THREE.CylinderGeometry(opts.radius, opts.radius, opts.height, 100, 1, true)
    const backMat = new THREE.MeshBasicMaterial({
      map: darkenedTexture, side: THREE.BackSide, transparent: true, alphaTest: 0.1, toneMapped: false
    })

    const group = new THREE.Group()
    group.position.set(opts.position[0], opts.position[1], opts.position[2])
    group.add(new THREE.Mesh(frontGeo, frontMat))
    group.add(new THREE.Mesh(backGeo, backMat))

    return {
      group,
      offsetX: () => uniqueTexture.offset.x,
      repeatX: () => uniqueTexture.repeat.x,
      update (delta) {
        uniqueTexture.offset.x += delta * opts.animationSpeed
        darkenedTexture.offset.x += delta * opts.animationSpeed
      },
      dispose () {
        frontGeo.dispose(); frontMat.dispose()
        backGeo.dispose(); backMat.dispose()
        uniqueTexture.dispose(); darkenedTexture.dispose()
      }
    }
  }

  /* ── MeshMarqueeMaterial - ported (r184 chunk name; palette re-tuned) ── */
  function makeMarqueeMaterial (THREE) {
    return class MeshMarqueeMaterial extends THREE.MeshBasicMaterial {
      constructor (parameters = {}) {
        const p = Object.assign({}, parameters, { toneMapped: false })
        const backfaceRepeatX = p.backfaceRepeatX !== undefined ? p.backfaceRepeatX : 1.0
        delete p.backfaceRepeatX
        super(p)
        this.uniforms = {
          repeatX: { value: backfaceRepeatX * 0.1 },
          time: { value: 0.0 }
        }
        this.onBeforeCompile = (shader) => {
          shader.uniforms.repeatX = this.uniforms.repeatX
          shader.uniforms.time = this.uniforms.time
          shader.fragmentShader = `
            uniform float repeatX;
            uniform float time;
            vec3 pal(float t, vec3 a, vec3 b, vec3 c, vec3 d) {
              return a + b * cos(6.28318 * (c * t + d));
            }
          ` + shader.fragmentShader
          shader.fragmentShader = shader.fragmentShader.replace(
            '#include <opaque_fragment>', /* r184 name for the reference's output_fragment */
            `
            #include <opaque_fragment>
            if (gl_FrontFacing) {
              vec3 gray = vec3(dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114)));
              gl_FragColor.rgb = mix(gray, gl_FragColor.rgb, 1.1);
              gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(0.9));
            } else {
              #ifdef USE_MAP
                vec2 mapUv = vMapUv;
              #else
                vec2 mapUv = vec2(0.0);
              #endif
              float t = mapUv.x * repeatX + time * 0.1;
              gl_FragColor.rgb = pal(t,
                vec3(0.30, 0.30, 0.19),
                vec3(0.24, 0.22, 0.13),
                vec3(1.0, 1.0, 1.0),
                vec3(0.00, 0.05, 0.12));
            }
            `
          )
        }
      }

      setRepeatX (value) { this.uniforms.repeatX.value = value }
      updateTime (time) { this.uniforms.time.value = time }
    }
  }

  /* ── MarqueeStrip factory - ported; texture cloned per ring ── */
  function createMarqueeStrip (THREE, MarqueeMaterial, opts) {
    const tex = opts.texture.clone()
    tex.needsUpdate = true
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping
    tex.repeat.set(opts.textureRepeat[0], opts.textureRepeat[1])

    const material = new MarqueeMaterial({
      map: tex, side: THREE.DoubleSide, toneMapped: false, backfaceRepeatX: opts.backfaceRepeatX
    })
    const radialSeg = Math.round(opts.radius * 80)
    const heightSeg = Math.round(opts.radius * 10)
    const geometry = new THREE.CylinderGeometry(
      opts.radius, opts.radius, opts.radius * 0.07, radialSeg, heightSeg, true
    )
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(opts.position[0], opts.position[1], opts.position[2])
    mesh.rotation.set(opts.rotation[0], opts.rotation[1], opts.rotation[2])

    return {
      mesh,
      material,
      update (delta) { material.map.offset.x += delta * opts.animationSpeed },
      dispose () { geometry.dispose(); material.dispose(); tex.dispose() }
    }
  }

  /* ── scene assembly (KineticScene init, page-hosted) ── */
  function build (assets, m) {
    const THREE = assets.THREE
    const stripCanvas = assets.stripCanvas
    const backCanvas = assets.backCanvas
    const mount = m.mount

    const radius = CFG.cylinderRadius
    const camZ = CFG.cameraZ
    const displaySpeed = CFG.speeds.display

    const canvas = document.createElement('canvas')
    canvas.className = 'drum-canvas'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label',
      'Kinetic drum of founder-captured field photography: ordnance finds, range work, and disposal shots wrap a slowly rotating cylinder, ringed by scrolling feature-name marquee bands.')
    mount.insertBefore(canvas, strips)

    let renderer
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true })
    } catch (e) {
      canvas.remove()
      return
    }
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.NoToneMapping
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setClearColor(0x000000, 0)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(CFG.cameraFOV, 1, 0.1, 1000)
    camera.position.set(0, 0, camZ)

    const mainGroup = new THREE.Group()
    mainGroup.rotation.set(CFG.groupRotation[0], CFG.groupRotation[1], CFG.groupRotation[2])
    scene.add(mainGroup)
    const displayGroup = new THREE.Group()
    const marqueeGroup = new THREE.Group()
    /* recenter the reference's 6-item tower on the camera target so the
       band shows full rows top and bottom */
    displayGroup.position.y = CFG.verticalGap / 2
    marqueeGroup.position.y = CFG.verticalGap / 2
    mainGroup.add(displayGroup)
    mainGroup.add(marqueeGroup)

    const mkTex = (cnv) => {
      const t = new THREE.CanvasTexture(cnv)
      t.colorSpace = THREE.SRGBColorSpace
      t.magFilter = THREE.LinearFilter
      t.minFilter = THREE.LinearMipmapLinearFilter
      /* max anisotropy keeps the burned-in 11px provenance captions legible
         at glancing angles on the curved faces - default (1) smears
         'RECON PHOTO' into 'RECON POTO' under mipmap minification */
      t.anisotropy = renderer.capabilities.getMaxAnisotropy()
      return t
    }
    const displayTex = mkTex(stripCanvas)
    const backTex = mkTex(backCanvas)
    const dims = {
      width: stripCanvas.width,
      height: stripCanvas.height,
      aspectRatio: stripCanvas.width / stripCanvas.height,
      tiles: assets.tiles || 0
    }

    const displayObjects = []
    const marqueeObjects = []
    for (let i = 0; i < CFG.itemCount; i++) {
      const o = createDisplayCylinder(THREE, {
        position: [0, (i - CFG.itemCount / 2) * CFG.verticalGap, 0],
        texture: displayTex,
        darkTexture: backTex,
        dimensions: dims,
        radius,
        height: CFG.cylinderHeight,
        animationSpeed: displaySpeed,
        index: i
      })
      displayGroup.add(o.group)
      displayObjects.push(o)
    }
    /* marquee rings - the feature-name ticker bands between cylinders */
    const marqueeTex = mkTex(getMarqueeCanvas())
    const MarqueeMaterial = makeMarqueeMaterial(THREE)
    for (let i = 0; i < CFG.itemCount - 1; i++) {
      const mq = createMarqueeStrip(THREE, MarqueeMaterial, {
        position: [0, (i - CFG.itemCount / 2) * CFG.verticalGap + CFG.verticalGap / 2, 0],
        texture: marqueeTex,
        rotation: [0, 0, CFG.marqueeTilt],
        radius: radius + CFG.marqueeBoost,
        animationSpeed: CFG.speeds.marquee,
        /* the marketing phrase is ~half the old disclaimer's length - repeat
           it twice around the ring so the glyph aspect stays believable */
        textureRepeat: [2, 1],
        backfaceRepeatX: CFG.backfaceRepeatX
      })
      marqueeGroup.add(mq.mesh)
      marqueeObjects.push(mq)
    }

    /* LOCKED drum (round 9): no OrbitControls - a fixed camera looks at the
       reference target; the only motion is the cylinders' own idle
       texture-offset rotation. Pointer input falls through to the page. */
    const target = new THREE.Vector3(CFG.cameraTarget[0], CFG.cameraTarget[1], CFG.cameraTarget[2])
    camera.lookAt(target)
    canvas.style.pointerEvents = 'none'

    let disposed = false
    let raf = 0
    let visible = false
    let elapsed = 0

    function size () {
      const rect = mount.getBoundingClientRect()
      const w = Math.max(1, Math.round(rect.width))
      /* band canvas height comes from its CSS clamp */
      const h = Math.max(1, Math.round(canvas.getBoundingClientRect().height || 1))
      camera.aspect = w / h
      /* keep the marquee ring inside the horizontal frustum in narrow
         columns; wide bands stay at the reference z=100 lens */
      const halfTan = Math.tan((CFG.cameraFOV * Math.PI / 180) / 2)
      const need = (radius + CFG.marqueeBoost + 0.7) / (halfTan * camera.aspect)
      const dist = Math.max(camZ, need)
      camera.position.sub(target).setLength(dist).add(target)
      camera.lookAt(target)
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
    }

    /* manual delta timing - the reference used THREE.Clock, deprecated in r184.
       Round 13: no engagement freeze - the idle rotation runs whenever the
       drum is visible and the tab is active. */
    let lastT = performance.now()
    function frame () {
      raf = 0
      const now = performance.now()
      const delta = Math.min((now - lastT) / 1000, 0.1)
      lastT = now
      elapsed += delta
      for (let i = 0; i < displayObjects.length; i++) displayObjects[i].update(delta)
      for (let i = 0; i < marqueeObjects.length; i++) {
        marqueeObjects[i].update(delta)
        marqueeObjects[i].material.updateTime(elapsed)
      }
      renderer.render(scene, camera)
      if (visible && !document.hidden && !disposed) raf = requestAnimationFrame(frame)
    }
    function play () {
      if (!raf && visible && !document.hidden && !disposed) {
        lastT = performance.now() /* swallow the pause gap */
        raf = requestAnimationFrame(frame)
      }
    }
    function pause () { if (raf) { cancelAnimationFrame(raf); raf = 0 } }

    m.section.classList.add('drum-live') /* strips out, canvas in */
    size()
    renderer.render(scene, camera)

    const io = new IntersectionObserver((entries) => {
      for (const en of entries) visible = en.isIntersecting
      if (visible) play(); else pause()
    }, { threshold: 0.05 })
    io.observe(mount)
    const onVis = () => { if (document.hidden) pause(); else play() }
    document.addEventListener('visibilitychange', onVis)

    let ro = null
    if (window.ResizeObserver) {
      ro = new ResizeObserver(() => {
        if (disposed) return
        size()
        if (!raf) renderer.render(scene, camera)
      })
      ro.observe(mount)
    } else {
      window.addEventListener('resize', size)
    }

    function dispose () {
      if (disposed) return
      disposed = true
      pause()
      io.disconnect()
      if (ro) ro.disconnect()
      document.removeEventListener('visibilitychange', onVis)
      displayObjects.forEach((o) => o.dispose())
      marqueeObjects.forEach((o) => o.dispose())
      displayTex.dispose(); backTex.dispose()
      marqueeTex.dispose()
      renderer.dispose()
    }
    window.addEventListener('pagehide', dispose)

    /* minimal hooks for the headless verification harness - locked drum:
       no azimuth (no controls); offset() proves idle auto-rotation;
       repeatX exposes the seam fix's whole-tile snap for probing */
    window.__bvDrum = {
      locked: true,
      offset: () => (displayObjects[0] ? displayObjects[0].offsetX() : 0),
      repeatX: () => (displayObjects[0] ? displayObjects[0].repeatX() : 0),
      tiles: dims.tiles,
      dispose
    }
  }
})()
