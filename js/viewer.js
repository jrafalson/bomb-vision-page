/* ============================================================
   BOMB VISION - interactive 3D scan viewer (PROM-1)
   ------------------------------------------------------------
   Owner-captured photogrammetry (.glb), shown as an auto-rotating,
   drag-to-orbit viewer. three.js is vendored under js/lib (version
   matched, no CDN) and resolved via the page's import map.

   file:// reliability: Chrome blocks fetch() of a local .glb from a
   file:// page, so we try the served path first and fall back to an
   embedded base64 data URL (js/lib/prom1-glb.js) which fetches fine
   from any origin. Either way the viewer is self-contained.

   Reduced motion: no auto-rotate, static first frame, still orbitable.
   Lazy: the model + three.js work only start once the section scrolls
   into view; the RAF loop pauses when off-screen or the tab is hidden.
   ============================================================ */
import * as THREE from 'three'
import { GLTFLoader } from './lib/loaders/GLTFLoader.js'
import { OrbitControls } from './lib/controls/OrbitControls.js'
import { PROM1_GLB } from './lib/prom1-glb.js'

const REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches
// every element carrying data-scan-mount gets its own viewer instance
// (round 4: hero stage + the library record's 1:1 scan card)
document.querySelectorAll('[data-scan-mount]').forEach((m) => initWhenVisible(m))

function initWhenVisible (el) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (en.isIntersecting) { io.disconnect(); boot(el) }
    }
  }, { threshold: 0.2 })
  io.observe(el)
}

function boot (el) {
  const statusEl = el.querySelector('.scan-status')
  const scene = new THREE.Scene()

  const camera = new THREE.PerspectiveCamera(42, el.clientWidth / el.clientHeight, 0.01, 100)
  camera.position.set(0.9, 0.55, 1.5)

  let renderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  } catch (e) { fail('WEBGL UNAVAILABLE'); return }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(el.clientWidth, el.clientHeight)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  // exposure fix: ACES filmic tone mapping rolls off the blown highlights.
  // The paper-pub mount (white card) runs cooler than the dark hero stage
  // so the olive-drab body + yellow stencil read true on both.
  const paper = !!el.closest('.lr-paper')
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = paper ? 0.9 : 1.15
  el.appendChild(renderer.domElement)

  // lighting - soft key + fill so the capture reads without blowing out
  scene.add(new THREE.HemisphereLight(0xdfe0cf, 0x14150d, paper ? 0.95 : 1.15))
  const key = new THREE.DirectionalLight(0xfff4d6, paper ? 1.1 : 1.4); key.position.set(2, 3, 2); scene.add(key)
  const rim = new THREE.DirectionalLight(0x8fa6b5, 0.5); rim.position.set(-2, 1, -1.5); scene.add(rim)

  // faint ground grid - echoes the app's scan viewer (data-scan-grid="0" hides it)
  if (el.dataset.scanGrid !== '0') {
    const grid = new THREE.GridHelper(4, 24, 0x3b3c2e, 0x2a2b20)
    grid.material.transparent = true; grid.material.opacity = 0.5
    grid.position.y = -0.001
    scene.add(grid)
  }

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.enableZoom = el.dataset.scanZoom === '1' // page scroll wins by default
  controls.minDistance = 0.6
  controls.maxDistance = 4
  controls.autoRotate = !REDUCE
  controls.autoRotateSpeed = 0.9

  const loader = new GLTFLoader()
  // From file:// Chrome blocks fetch() of a sibling .glb, so load the embedded
  // data URL directly (no failed request, clean console). When served over
  // http we load the lighter sibling file and keep the embed as a fallback.
  const isFile = location.protocol === 'file:'
  const primary = isFile
    ? loadModel(loader, PROM1_GLB)
    : loadModel(loader, 'assets/prom-1.glb').catch(() => loadModel(loader, PROM1_GLB))
  primary
    .then((gltf) => onLoaded(gltf))
    .catch(() => fail('SCAN FAILED TO LOAD'))

  function loadModel (ldr, url) {
    return new Promise((resolve, reject) => ldr.load(url, resolve, undefined, reject))
  }

  function onLoaded (gltf) {
    const model = gltf.scene
    // center + frame the model into a unit-ish sphere
    const box = new THREE.Box3().setFromObject(model)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const scale = 1.1 / maxDim
    model.scale.setScalar(scale)
    model.position.sub(center.multiplyScalar(scale))
    // rest the model just above the grid
    const box2 = new THREE.Box3().setFromObject(model)
    model.position.y -= box2.min.y
    scene.add(model)
    controls.target.set(0, size.y * scale * 0.35, 0)
    controls.update()
    if (statusEl) statusEl.hidden = true
    render() // first static frame regardless of motion pref
    if (!REDUCE) startLoop()
    else {
      // reduced motion: draw once, keep interactive (re-render on drag)
      controls.addEventListener('change', render)
    }
  }

  // --- RAF loop, paused off-screen / tab-hidden ---
  let raf = 0, visible = true
  function render () { renderer.render(scene, camera) }
  function tick () {
    controls.update()
    render()
    if (visible && !document.hidden) raf = requestAnimationFrame(tick)
    else raf = 0
  }
  function startLoop () { if (!raf) { visible = true; raf = requestAnimationFrame(tick) } }
  function stopLoop () { if (raf) { cancelAnimationFrame(raf); raf = 0 } }

  const vis = new IntersectionObserver((entries) => {
    for (const en of entries) {
      visible = en.isIntersecting
      if (visible && !REDUCE && !document.hidden) startLoop()
      else stopLoop()
    }
  }, { threshold: 0.05 })
  vis.observe(el)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopLoop()
    else if (visible && !REDUCE) startLoop()
  })

  window.addEventListener('resize', () => {
    if (!el.clientWidth) return
    camera.aspect = el.clientWidth / el.clientHeight
    camera.updateProjectionMatrix()
    renderer.setSize(el.clientWidth, el.clientHeight)
    render()
  })

  function fail (msg) {
    if (statusEl) { statusEl.hidden = false; statusEl.textContent = msg + ': INTERACTIVE 3D UNAVAILABLE ON THIS DEVICE' }
    el.classList.add('scan-failed')
  }
}
