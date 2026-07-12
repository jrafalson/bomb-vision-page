/* ============================================================
   BOMB VISION - product page script
   ============================================================ */

/* ------------------------------------------------------------
   ACCESS PHRASE - change the value below to rotate the phrase.
   The check is case-insensitive and ignores surrounding spaces.

   HONEST NOTE: this gate is a client-side courtesy curtain only.
   Anyone with dev-tools can read this file and the page behind it.
   Real protection must come from the host: Netlify/Vercel password
   protection, Cloudflare Access, or an authenticating proxy.
   ------------------------------------------------------------ */
const ACCESS_PHRASE = 'detonator6'

const SESSION_KEY = 'bv_gate_ok'
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* ============================================================
   1 · ACCESS GATE - old terminal computer screen (round 8)
   The real <input> stays for a11y/autofill; its value is echoed
   into the terminal prompt line as asterisks with a block cursor.
   Wrong phrase prints ACCESS DENIED into the scrollback and
   re-prompts, exactly like a TTY.
   ============================================================ */
const gate = document.getElementById('gate')
const gateForm = document.getElementById('gate-form')
const gateInput = document.getElementById('gate-input')
const gateEcho = document.getElementById('gate-echo')
const gateHist = document.getElementById('gate-hist')

function gateEchoSync () {
  if (gateEcho) gateEcho.textContent = '*'.repeat(gateInput.value.length)
}
gateInput.addEventListener('input', gateEchoSync)

/* clicking anywhere on the terminal focuses the prompt (not once booting) */
gate.addEventListener('pointerdown', (e) => {
  if (gate.classList.contains('gate-boot')) return
  if (e.target.closest('a, button, input')) return
  requestAnimationFrame(() => gateInput.focus())
})

/* focus trap (a11y pass 2026-07-11) - while the gate covers the page, keep
   Tab / Shift+Tab inside it; the trap releases itself once gate.hidden is set
   on unlock/boot. */
gate.addEventListener('keydown', (e) => {
  if (e.key !== 'Tab' || gate.hidden) return
  const focusables = Array.prototype.slice
    .call(gate.querySelectorAll('a[href], button:not([disabled]), input:not([disabled])'))
    .filter((el) => el.offsetWidth || el.offsetHeight || el === document.activeElement)
  if (!focusables.length) return
  const first = focusables[0]
  const last = focusables[focusables.length - 1]
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
})

/* terminal scrollback - keeps the last few exchanges on screen */
function termLine (txt, cls) {
  if (!gateHist) return
  const p = document.createElement('p')
  p.className = 'gate-line' + (cls ? ' ' + cls : '')
  p.textContent = txt
  gateHist.appendChild(p)
  while (gateHist.children.length > 6) gateHist.removeChild(gateHist.firstChild)
}

/* ---- boot sequence (round 10): runs IN PLACE on the gate terminal.
   On ACCESS GRANTED the prompt/key/SYS lines dissolve (opacity only -
   the ASCII title never moves; it IS the boot title), the boot log
   types out under the title on the same lit tube, then the old-monitor
   POWER-OFF (the tube collapses to a bright phosphor line → dot) hands
   off to the hero. Plays ONCE per session (right after the first
   unlock); returning reloads go straight to the hero. Skippable on any
   key / click. Reduced motion skips it entirely. */
const bootLog = document.getElementById('boot-log')
const BOOT_KEY = 'bv_boot_played'
const BOOT_LINES = [
  '<span class="ok">ACCESS GRANTED: INITIALIZING …</span>',
  'BOMB VISION v1.0 · EOD DECISION SUPPORT',
  'ORDNANCE LIBRARY … 1,278 RECORDS <span class="ok">[OK]</span>',
  'CV IDENTIFICATION ENGINE … <span class="ok">[OK]</span>',
  'SME AI ASSISTANT … <span class="ok">[OK]</span>',
  'OFFLINE MODE … <span class="ok">[OK]</span>'
]
let bootTimers = []
let bootDone = false
function clearBootTimers () { bootTimers.forEach(clearTimeout); bootTimers = [] }
function bt (ms, fn) { bootTimers.push(setTimeout(fn, ms)) }

/* round 14 (owner item 3): the hero clip must OPEN on its first frame, not
   mid-loop. It has been autoplaying (muted) behind the gate since load, so at
   the moment the gate is dismissed we rewind it to 0 and (re)start playback.
   Reduced motion leaves it parked on the t=0 poster. */
function playHeroFromStart () {
  const hero = document.querySelector('.hero-video')
  if (!hero || reduceMotion) return
  try {
    hero.currentTime = 0
    const pr = hero.play()
    if (pr && pr.catch) pr.catch(() => {})
  } catch (e) {}
}

function finishToHero () {
  document.body.classList.remove('locked')
  gate.hidden = true
  document.body.classList.add('booted')
  // hero ambient drum (js/drum.js) waits for this - never renders behind the gate
  document.dispatchEvent(new Event('bv:booted'))
  playHeroFromStart()
}

function revealHero () {
  if (bootDone) return
  bootDone = true
  clearBootTimers()
  document.removeEventListener('keydown', onBootSkip, true)
  gate.removeEventListener('pointerdown', onBootSkip)
  document.body.classList.remove('locked')
  document.body.classList.add('booted') // hero cascade begins
  document.dispatchEvent(new Event('bv:booted')) // hero ambient drum mounts now
  playHeroFromStart()
  gate.classList.add('gate-out')
  setTimeout(() => { gate.hidden = true }, 300)
}
function onBootSkip () { revealHero() }

function runBoot () {
  sessionStorage.setItem(BOOT_KEY, '1')
  gateInput.blur()
  gateInput.disabled = true
  gate.classList.add('gate-boot') // prompt / key / SYS lines dissolve; title stays put
  document.addEventListener('keydown', onBootSkip, true)
  gate.addEventListener('pointerdown', onBootSkip)
  // the boot log types out UNDER the already-present ASCII title
  bt(350, () => {
    gate.classList.add('gate-typing')
    let html = ''
    BOOT_LINES.forEach((ln, i) => {
      bt(i * 140, () => { html += ln + '\n'; bootLog.innerHTML = html + '<span class="cur"></span>' })
    })
  })
  // old-monitor POWER-OFF: the lit tube collapses to a bright horizontal
  // phosphor line, the line shrinks to a dot, the dot dies → the hero
  // fades in (total off ≈ 0.7s)
  const offAt = 350 + BOOT_LINES.length * 140 + 460
  bt(offAt, () => gate.classList.add('gate-off'))
  bt(offAt + 700, () => revealHero())
}

function unlock (instant) {
  // returning session, or boot already played this session → straight to hero
  if (instant || sessionStorage.getItem(BOOT_KEY) === '1') { finishToHero(); return }
  if (reduceMotion) {
    // reduced motion: no boot animation at all - straight to the hero
    sessionStorage.setItem(BOOT_KEY, '1')
    gate.classList.add('gate-out')
    setTimeout(() => { finishToHero() }, 150)
    return
  }
  // fresh unlock, motion on → the boot plays on this same terminal surface
  runBoot()
}

if (sessionStorage.getItem(SESSION_KEY) === '1') {
  unlock(true)
} else {
  setTimeout(() => gateInput && gateInput.focus(), 50)
}

gateForm.addEventListener('submit', (e) => {
  e.preventDefault()
  const guess = gateInput.value.trim().toLowerCase()
  // commit the attempt to the scrollback, TTY-style
  termLine('> ENTER ACCESS PHRASE: ' + '*'.repeat(gateInput.value.trim().length))
  if (guess === ACCESS_PHRASE.toLowerCase()) {
    sessionStorage.setItem(SESSION_KEY, '1')
    termLine('ACCESS GRANTED: INITIALIZING …', 'gate-line-ok')
    gateInput.value = ''
    gateEchoSync()
    unlock(false)
  } else {
    termLine('ACCESS DENIED: PHRASE NOT RECOGNIZED', 'gate-line-err')
    gate.classList.add('gate-deny')
    setTimeout(() => gate.classList.remove('gate-deny'), 450)
    gateInput.value = ''
    gateEchoSync()
    gateInput.focus()
  }
})

/* ============================================================
   1b · GATE CURSOR SWARM - ported from the owner's reference
   ButtonGlobal (button-effect/App.tsx): hovering AUTHENTICATE
   bursts 56 outward-pointing cursor arrows (+2 trail copies each)
   into 4 concentric rings (140/180/220/260, scaled to our button),
   staggered pop-in (ring·0.01 + i·0.002 + trail·0.008 s), main
   arrows pulse, the whole constellation rotates −360°/20s, and it
   collapses on leave. ARROWS ONLY - the button itself is untouched.
   Nodes are generated ONCE on first hover; enter/leave is a class
   toggle. Skipped entirely under prefers-reduced-motion.
   ============================================================ */
;(function () {
  const btn = gateForm && gateForm.querySelector('.btn-key')
  if (!btn || reduceMotion) return
  const SHELLS = 3
  const PER = [10, 14, 18]
  // inline lucide MousePointer
  const ARROW =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="m3 3 7.07 16.97 2.51-7.39 7.39-2.51L3 3z"/><path d="m13 13 6 6"/></svg>'
  let swarm = null

  function build () {
    // The AUTHENTICATE key is a WIDE pill near the top of the terminal, so a circular burst either
    // covers the label or spills into the header. Instead: elliptical shells that HUG the pill (inner
    // shell clears its width + height), nudged down into open terminal space, every cursor rotated to
    // point AT the button center - cursors converging on AUTHENTICATE.
    const bw = btn.offsetWidth || 220
    const bh = btn.offsetHeight || 40
    const cy = bh * 0.35 // nudge the ring down, away from the prompt line above
    const rx0 = bw / 2 + 30
    const ry0 = bh / 2 + 26
    swarm = document.createElement('span')
    swarm.className = 'gate-swarm'
    swarm.setAttribute('aria-hidden', 'true')
    const frag = document.createDocumentFragment()
    for (let s = 0; s < SHELLS; s++) {
      const rx = rx0 + s * 34
      const ry = ry0 + s * 26
      const n = PER[s]
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI + s * 0.45 // offset shells so arrows never align
        const px = Math.cos(a) * rx
        const py = Math.sin(a) * ry + cy
        // skip the narrow top wedge that would land on the header text above the key
        if (py < -(ry0 - 4) && Math.abs(px) < rx0 * 0.66) continue
        // glyph rests pointing up-left (empirically a −225° offset); aim the tip at the button
        // centre (0,0): rot = angleToCentre − 225°.
        const rot = Math.atan2(-py, -px) * 180 / Math.PI - 225
        for (let t = 0; t <= 1; t++) { // main + 1 trail copy
          const el = document.createElement('i')
          el.className = 'gsw' + (t ? ' gsw-trail' : '')
          el.style.setProperty('--tx', px.toFixed(1) + 'px')
          el.style.setProperty('--ty', py.toFixed(1) + 'px')
          el.style.setProperty('--rot', rot.toFixed(1) + 'deg')
          el.style.setProperty('--d', (s * 0.02 + i * 0.006 + t * 0.02).toFixed(3) + 's')
          if (t) {
            el.style.setProperty('--to', '0.5')
            el.style.setProperty('--ts', '0.8')
          }
          el.innerHTML = ARROW
          frag.appendChild(el)
        }
      }
    }
    swarm.appendChild(frag)
    btn.appendChild(swarm)
  }

  btn.addEventListener('mouseenter', () => {
    if (!swarm) { build(); void swarm.offsetWidth } // layout so first pop-in transitions
    swarm.classList.add('on')
  })
  btn.addEventListener('mouseleave', () => { if (swarm) swarm.classList.remove('on') })
})()

/* ============================================================
   2 · SCROLL REVEALS - staggered 50ms per element within a section
   ============================================================ */
document.querySelectorAll('section, footer').forEach((sec) => {
  sec.querySelectorAll('.reveal').forEach((el, i) => {
    el.style.setProperty('--d', `${Math.min(i * 50, 350)}ms`)
  })
})

const revealIO = new IntersectionObserver(
  (entries) => {
    for (const en of entries) {
      if (en.isIntersecting) {
        en.target.classList.add('in')
        revealIO.unobserve(en.target)
      }
    }
  },
  { threshold: 0.15, rootMargin: '0px 0px -5% 0px' }
)
document.querySelectorAll('.reveal').forEach((el) => {
  if (reduceMotion) el.classList.add('in')
  else revealIO.observe(el)
})

/* ============================================================
   2b · WORDMARK FIT (round 13, bug A): the giant BOMB VISION run
   must span ~93vw and NEVER clip. A pure-vw font-size can't do
   both - the fallback fonts are up to 45% wider than Barlow
   Condensed, so any factor sized for the webfont clips before it
   loads (the round-12 bug). CSS carries a clip-safe base size;
   once the real fonts are ready this measures the actual run and
   scales it to 93vw, re-fitting on resize.
   ============================================================ */
;(function () {
  const mark = document.querySelector('.hero-mark')
  if (!mark) return
  function fit () {
    mark.style.fontSize = '' // remeasure from the CSS base
    const w = mark.getBoundingClientRect().width
    if (!w) return
    const fs = parseFloat(getComputedStyle(mark).fontSize)
    const target = Math.min(fs * (window.innerWidth * 0.93) / w, 470)
    mark.style.fontSize = target.toFixed(2) + 'px'
  }
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(fit).catch(() => {})
  } else {
    fit()
  }
  let fitRaf = 0
  window.addEventListener('resize', () => {
    if (fitRaf) return
    fitRaf = requestAnimationFrame(() => { fitRaf = 0; fit() })
  })
})()

/* ============================================================
   3 · AMBIENT VIDEO - hero background + roadmap card loops
   (round 13: the stats band and its counters are deleted; the
   hero drum is replaced by the compressed Bagram explosion clip).
   Muted, looped, playsinline. Reduced motion: never plays - the
   poster frame stands in as a static image.
   ============================================================ */
document.querySelectorAll('video[data-ambient]').forEach((v) => {
  if (reduceMotion) {
    v.removeAttribute('autoplay')
    v.pause()
    return
  }
  // belt-and-suspenders: the muted IDL attribute is what autoplay policy
  // checks; nudge playback and swallow the (harmless) rejection
  v.muted = true
  const p = v.play()
  if (p && p.catch) p.catch(() => {})
})

/* ============================================================
   4 · TRAINED-TO-SEE DEMO - two acts, AUTO-PLAYING (round 13,
   owner item 8). The demo starts on its own when it scrolls into
   view: Act A's five beats, then Act B's five, then back to A in
   a loop. The transport stays visible the whole time - the first
   manual input (pause, a dot, a tab, restart, arrow keys) hands
   control to the evaluator and the attract loop never restarts.
   State lives in #demo[data-act][data-step]; CSS does the reveal.
   Reduced motion: parked on ACT A · VERDICT, no autoplay.
   ============================================================ */
;(function () {
  const demo = document.getElementById('demo')
  if (!demo) return
  const STEPS = 5
  const TITLES = {
    a: ['RAW FIELD PHOTO', 'SPOTTER · SAM 3', 'CROP → READ', 'LIBRARY CHECK', 'VERDICT'],
    b: ['RAW FIELD PHOTO', 'SPOTTER · SAM 3', 'RECOGNIZERS SPLIT', 'CONFIDENCE GATE', 'IT ASKS FOR MORE']
  }
  const tabs = Array.from(demo.querySelectorAll('.demo-tab'))
  const panes = Array.from(demo.querySelectorAll('.demo-pane'))
  const dots = Array.from(demo.querySelectorAll('.demo-dot'))
  const playBtn = document.getElementById('demo-play')
  const playIc = document.getElementById('demo-play-ic')
  const playT = document.getElementById('demo-play-t')
  const restartBtn = document.getElementById('demo-restart')
  const stepNow = document.getElementById('demo-stepnow')
  const stepTitle = document.getElementById('demo-steptitle')
  const unsure = document.getElementById('demo-unsure')

  let act = 'a'
  let step = 0
  let playing = false
  let timer = null
  let auto = false      // the scroll-triggered attract loop is driving
  let autoDone = false  // the evaluator took over; never auto-resume
  let inView = false
  const DWELL = 3000

  function renderDots () {
    dots.forEach((d, i) => {
      const on = i === step
      d.classList.toggle('on', on)
      d.setAttribute('aria-selected', String(on))
    })
  }
  function setStep (n) {
    step = Math.max(0, Math.min(STEPS - 1, n))
    demo.dataset.step = String(step)
    stepNow.textContent = String(step + 1).padStart(2, '0')
    stepTitle.textContent = TITLES[act][step]
    renderDots()
    // one-shot UNSURE shimmer when the abstain gate lands (never loops)
    if (unsure) unsure.classList.remove('shimmer')
    if (!reduceMotion && act === 'b' && step === 3 && unsure) {
      void unsure.offsetWidth
      setTimeout(() => { if (act === 'b' && step === 3) unsure.classList.add('shimmer') }, 260)
    }
  }
  function setPlayUI () {
    if (playing) { playIc.innerHTML = '&#10073;&#10073;'; playT.textContent = 'PAUSE'; playBtn.setAttribute('aria-label', 'Pause the demo') }
    else { playIc.innerHTML = '&#9654;'; playT.textContent = 'PLAY'; playBtn.setAttribute('aria-label', 'Play the demo') }
  }
  function pause () {
    playing = false
    if (timer) { clearInterval(timer); timer = null }
    setPlayUI()
  }
  /* internal act swap - used by the attract loop AND the tabs */
  function switchAct (a) {
    act = a
    demo.dataset.act = a
    tabs.forEach((t) => {
      const on = t.dataset.act === a
      t.classList.toggle('on', on)
      t.setAttribute('aria-selected', String(on))
    })
    panes.forEach((p) => { p.hidden = p.dataset.pane !== a })
    setStep(0)
  }
  /* the evaluator takes the wheel: the attract loop stands down for good */
  function takeOver () {
    auto = false
    autoDone = true
    pause()
  }
  function advance () {
    if (step < STEPS - 1) { setStep(step + 1); return }
    if (auto) { switchAct(act === 'a' ? 'b' : 'a'); return } // A → B → A … loop
    pause() // manual play: run the current act once, then hold
  }
  function play () {
    if (reduceMotion) return
    if (step >= STEPS - 1 && !auto) setStep(0) // manual replay from the top
    playing = true
    setPlayUI()
    if (timer) clearInterval(timer)
    timer = setInterval(advance, DWELL)
  }
  function setAct (a) {
    if (a === act) return
    takeOver()
    switchAct(a)
  }

  tabs.forEach((t) => t.addEventListener('click', () => setAct(t.dataset.act)))
  dots.forEach((d) => d.addEventListener('click', () => { takeOver(); setStep(parseInt(d.dataset.step, 10)) }))
  restartBtn.addEventListener('click', () => { takeOver(); setStep(0) })
  playBtn.addEventListener('click', () => {
    if (playing) { takeOver() } else { auto = false; autoDone = true; play() }
  })

  // keyboard: ←/→ steps only once focus is inside the demo (no page-scroll hijack)
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    if (!demo.contains(document.activeElement)) return
    e.preventDefault(); takeOver()
    setStep(step + (e.key === 'ArrowRight' ? 1 : -1))
  })

  // pause when the tab hides; the attract loop resumes when it returns
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (playing) pause() }
    else if (auto && inView && !autoDone && !playing) play()
  })

  // INIT - reduced motion parks on the resolved verdict, no autoplay.
  if (reduceMotion) {
    playBtn.setAttribute('aria-disabled', 'true')
    playBtn.disabled = true
    setStep(4)
    return
  }
  setStep(0)
  // AUTO-PLAY ON SCROLL (owner item 8): the demo starts itself the first
  // time it enters the viewport, pauses while scrolled away, and resumes
  // on return - until the evaluator touches any control.
  new IntersectionObserver((entries) => {
    for (const en of entries) {
      inView = en.isIntersecting
      if (inView && !autoDone && !playing) { auto = true; play() }
      else if (!inView && auto && playing) pause()
    }
  }, { threshold: 0.3 }).observe(demo)
})()

/* ============================================================
   5 · (INCIDENT MOCK TABS - deleted round 13, owner item 9: the
   TOOLS and REPORT panes are gone; only the OVERVIEW capture
   remains, so there is no tab chrome left to drive.)
   ============================================================ */

/* ============================================================
   6 · LOCKED GUIDED-ID WALKTHROUGH - recreates the app's real
   Guided ID flow (GuidedId.tsx steps 2–7 of 7; the photo step is
   what Quick ID skips) with a PMN-2: family MINE → APERS →
   diameter ~120 → length ~50 → color GREEN → markings (none) →
   features (pressure plate) → ranked, audited shortlist with the
   full per-variable checklist. Auto-plays and loops; never
   interactive. States gs1..gs10 are cumulative classes.
   ============================================================ */
;(function () {
  const gid = document.getElementById('gid')
  if (!gid) return
  const stepLabel = document.getElementById('gid-step')
  const prog = document.getElementById('gid-prog')
  const dimSpan = document.getElementById('gid-dim-type')
  const lenSpan = document.getElementById('gid-len-type')
  const nextBtn = document.getElementById('gid-next')
  let timers = []
  let visible = false
  const at = (ms, fn) => timers.push(setTimeout(fn, ms))
  function clearAll () { timers.forEach(clearTimeout); timers = [] }
  function setState (n) { for (let i = 1; i <= 10; i++) gid.classList.toggle('gs' + i, i <= n) }
  function setStep (n, label) {
    if (stepLabel) stepLabel.textContent = n === 0 ? 'RESULT' : `STEP ${n} OF 7`
    if (prog) prog.style.width = (n === 0 ? 100 : n / 7 * 100) + '%'
    /* the footer accent key mirrors the app: Next → / See matches → / Start over */
    if (nextBtn) nextBtn.textContent = label || 'Next →'
  }
  function typeInto (span, txt, base) {
    txt.split('').forEach((ch, i) => at(base + i * 180, () => { span.textContent += ch }))
  }

  function runLoop () {
    clearAll()
    setState(0)
    setStep(2)
    dimSpan.textContent = ''
    lenSpan.textContent = ''
    at(900, () => setState(1)) // MINE tile highlights
    at(2100, () => setState(2)) // discriminator appears → APERS
    at(3400, () => { setState(3); setStep(3); typeInto(dimSpan, '120', 300) }) // diameter pane
    at(5900, () => { setState(4); setStep(4); typeInto(lenSpan, '50', 300) }) // length pane
    at(8100, () => { setState(5); setStep(5) }) // color pane → GREEN
    at(10000, () => { setState(6); setStep(6) }) // markings pane → No
    at(11900, () => { setState(7); setStep(7, 'See matches →') }) // features pane → pressure plate
    at(14200, () => { setState(8); setStep(0, 'Start over') }) // result pane, cards enter
    at(15400, () => setState(9)) // per-variable stamps
    at(17300, () => setState(10)) // rank-1 chip + record card
    at(23600, () => { if (visible) runLoop() })
  }
  function parkFinal () {
    clearAll()
    setState(10)
    setStep(0, 'Start over')
    dimSpan.textContent = '120'
    lenSpan.textContent = '50'
  }

  if (reduceMotion) { parkFinal(); return }
  new IntersectionObserver((entries) => {
    for (const en of entries) {
      const was = visible
      visible = en.isIntersecting
      if (visible && !was) runLoop()
      if (!visible) clearAll()
    }
  }, { threshold: 0.25 }).observe(gid)
})()

/* ============================================================
   7 · ANCHOR SCROLL - smooth + brief target flash
   ============================================================ */
document.querySelectorAll('a[href^="#"]').forEach((a) => {
  a.addEventListener('click', (e) => {
    const id = a.getAttribute('href').slice(1)
    const target = document.getElementById(id)
    if (!target) return
    e.preventDefault()
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
    if (!reduceMotion) {
      setTimeout(() => {
        target.classList.add('anchor-flash')
        setTimeout(() => target.classList.remove('anchor-flash'), 500)
      }, 350)
    }
  })
})

/* (tab-hidden autoplay pause now lives in the demo controller, section 4) */

/* ============================================================
   8 · BVAI IDENTITY MARK - now a pure CSS/SVG instrument dial
   (round 5); no canvas, no JS needed. The old WebGL orb
   (js/orb.js) is retired.
   ============================================================ */

/* ============================================================
   9 · LIBRARY RECORD ACCORDIONS (section 04) - the app's
   Collapsible, faithfully: click the header row to fold/unfold.
   Round 5: the full pub sits behind a "SEE THE FULL RECORD"
   expander; all accordion sections start collapsed.
   ============================================================ */
;(function () {
  const btn = document.getElementById('lr-expand')
  const full = document.getElementById('lr-full')
  if (!btn || !full) return
  const label = btn.querySelector('.lr-expand-t')
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true'
    btn.setAttribute('aria-expanded', String(open))
    btn.classList.toggle('open', open)
    full.hidden = !open
    if (label) label.textContent = open ? 'COLLAPSE RECORD' : 'SEE THE FULL RECORD'
  })
})()

document.querySelectorAll('.lr-acc').forEach((acc) => {
  const head = acc.querySelector('.lr-acc-h')
  const body = acc.querySelector('.lr-acc-b')
  if (!head || !body) return
  head.addEventListener('click', () => {
    const open = acc.classList.toggle('open')
    head.setAttribute('aria-expanded', String(open))
    body.hidden = !open
  })
})

/* ============================================================
   10 · IMAGERY DRUM (section 05) - the CSS-3D rotor is superseded
   (round 6) by the real three.js kinetic cylindrical gallery in
   js/drum.js (ported from the owner's reference KineticScene).
   The static .rotor strips in the markup remain as the drum's
   texture manifest and the reduced-motion / file:// / no-WebGL
   fallback - no JS needed for them.
   ============================================================ */
