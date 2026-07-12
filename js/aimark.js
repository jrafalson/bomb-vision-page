/* ============================================================
   BOMB VISION - SME AI "thinking" mark (section 03)
   ------------------------------------------------------------
   Vanilla port of the owner's reference ShaderCanvas.tsx +
   util/shaders.ts (four fragment shaders on a raw WebGL quad,
   iResolution / iTime / iMouse uniforms, transparent clear,
   circular mask, center dimming, hover scale 1.03, mouse
   resets to center on leave).

   AIMARK_SHADER picks the shader:
     1 Flowing Waves · 2 Ether · 3 Shooting Stars · 4 Wavy Lines
   AIMARK_TINT 0..1 mixes the raw shader palette toward the page's
   khaki/phosphor CRT language (0 = raw, 1 = full duotone).
   Both are overridable for review via ?aimark=N&aitint=0|1.

   JUDGED 2026-07 (all four screenshot at 340px, raw + tinted):
   Ether (2) tinted reads best as "on-device intelligence,
   thinking" - a slow, volumetric fold that matches the page's
   phosphor-on-khaki instrument language. See report.

   Fallbacks: the inline SVG instrument mark in index.html stays
   in the DOM - it remains visible when JS is off, WebGL is
   unavailable, or the shaders fail to compile. Under
   prefers-reduced-motion this renders ONE static frame.
   ============================================================ */
;(function () {
  'use strict'

  var qs = new URLSearchParams(location.search)
  var AIMARK_SHADER = parseInt(qs.get('aimark'), 10) || 2 // 1..4 - the pick
  var AIMARK_TINT = qs.has('aitint') ? Math.max(0, Math.min(1, parseFloat(qs.get('aitint')))) : 1.0
  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  var STATIC_T = 21.35 // frozen tick for the reduced-motion frame

  var wrap = document.querySelector('.ai-orb-wrap')
  if (!wrap) return

  /* ---------- shader sources (ported verbatim minus the reminder-state
     branches; neutral palette kept, khaki/phosphor applied via uTint) ---------- */

  var VERT = [
    'attribute vec4 aVertexPosition;',
    'attribute vec2 aTextureCoord;',
    'varying vec2 vTextureCoord;',
    'void main() {',
    '  gl_Position = aVertexPosition;',
    '  vTextureCoord = aTextureCoord;',
    '}'
  ].join('\n')

  var PRELUDE = [
    'precision mediump float;',
    'uniform vec2 iResolution;',
    'uniform float iTime;',
    'uniform vec2 iMouse;',
    'uniform float uTint;',
    'varying vec2 vTextureCoord;',
    /* page palette duotone: shadows deep olive, mids khaki, peaks phosphor */
    'vec3 bvTint(vec3 c) {',
    '  float l = clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);',
    '  vec3 deep = vec3(0.043, 0.047, 0.029);', // #0b0c07
    '  vec3 kh   = vec3(0.431, 0.412, 0.263);', // ~#6e6943 khaki mid
    '  vec3 hi   = vec3(0.839, 0.812, 0.624);', // #d6cf9f khaki light
    '  vec3 ph   = vec3(0.490, 1.000, 0.549);', // #7dff8c phosphor
    '  vec3 t = mix(deep, kh, smoothstep(0.0, 0.42, l));',
    '  t = mix(t, hi, smoothstep(0.34, 0.78, l));',
    '  t = mix(t, ph, smoothstep(0.72, 1.0, l));',
    '  return t;',
    '}'
  ].join('\n')

  var MAIN = [
    'void main() {',
    '  vec2 fragCoord = vTextureCoord * iResolution;',
    '  vec2 center = iResolution * 0.5;',
    '  float dist = distance(fragCoord, center);',
    '  float radius = min(iResolution.x, iResolution.y) * 0.5;',
    '  if (dist < radius) {',
    '    vec4 color;',
    '    mainImage(color, fragCoord);',
    '    color.rgb = mix(color.rgb, bvTint(color.rgb), uTint);',
    '    gl_FragColor = color;',
    '  } else {',
    '    discard;',
    '  }',
    '}'
  ].join('\n')

  /* 1 - Flowing Waves */
  var SH1 = [
    'void mainImage(out vec4 fragColor, in vec2 fragCoord) {',
    '  vec2 uv = (2.0 * fragCoord - iResolution.xy) / min(iResolution.x, iResolution.y);',
    '  vec2 center = iResolution.xy * 0.5;',
    '  float dist = distance(fragCoord, center);',
    '  float radius = min(iResolution.x, iResolution.y) * 0.5;',
    '  float centerDim = smoothstep(radius * 0.3, radius * 0.5, dist);',
    '  for(float i = 1.0; i < 10.0; i++){',
    '    uv.x += 0.6 / i * cos(i * 2.5 * uv.y + iTime);',
    '    uv.y += 0.6 / i * cos(i * 1.5 * uv.x + iTime);',
    '  }',
    '  fragColor = vec4(vec3(0.1) / abs(sin(iTime - uv.y - uv.x)), 1.0);',
    '  fragColor.rgb = mix(fragColor.rgb * 0.3, fragColor.rgb, centerDim);',
    '}'
  ].join('\n')

  /* 2 - Ether (nimitz 2014, shadertoy.com/view/MsjSW3, CC BY-NC-SA 3.0) */
  var SH2 = [
    '#define t iTime',
    'mat2 m(float a){float c=cos(a), s=sin(a);return mat2(c,-s,s,c);}',
    'float map(vec3 p){',
    '  p.xz*= m(t*0.4);p.xy*= m(t*0.3);',
    '  vec3 q = p*2.+t;',
    '  return length(p+vec3(sin(t*0.7)))*log(length(p)+1.) + sin(q.x+sin(q.z+sin(q.y)))*0.5 - 1.;',
    '}',
    'void mainImage(out vec4 fragColor, in vec2 fragCoord) {',
    '  vec2 p = fragCoord.xy/min(iResolution.x, iResolution.y) - vec2(.9, .5);',
    '  p.x += 0.4;',
    '  vec3 cl = vec3(0.);',
    '  float d = 2.5;',
    '  for(int i=0; i<=5; i++) {',
    '    vec3 p3d = vec3(0,0,5.) + normalize(vec3(p, -1.))*d;',
    '    float rz = map(p3d);',
    '    float f = clamp((rz - map(p3d+.1))*0.5, -.1, 1.);',
    '    vec3 baseColor = vec3(0.1, 0.3, 0.4) + vec3(5.0, 2.5, 3.0)*f;',
    '    cl = cl*baseColor + smoothstep(2.5, .0, rz)*.7*baseColor;',
    '    d += min(rz, 1.);',
    '  }',
    '  float mouseInfluence = 0.0;',
    '  if(iMouse.x > 0.0 || iMouse.y > 0.0) {',
    '    vec2 mousePos = iMouse.xy;',
    '    float mouseDist = length(p - (mousePos*2.0-vec2(1.0))*0.5);',
    '    mouseInfluence = smoothstep(0.6, 0.0, mouseDist);',
    '    cl += vec3(0.5, 0.3, 0.7) * mouseInfluence * 0.3;',
    '  }',
    '  vec2 center = iResolution.xy * 0.5;',
    '  float dist = distance(fragCoord, center);',
    '  float radius = min(iResolution.x, iResolution.y) * 0.5;',
    '  float centerDim = smoothstep(radius * 0.3, radius * 0.5, dist);',
    '  fragColor = vec4(cl, 1.0);',
    '  fragColor.rgb = mix(fragColor.rgb * 0.3, fragColor.rgb, centerDim);',
    '}'
  ].join('\n')

  /* 3 - Shooting Stars */
  var SH3 = [
    'void mainImage(out vec4 O, in vec2 fragCoord) {',
    '  O = vec4(0.0, 0.0, 0.0, 1.0);',
    '  vec2 b = vec2(0.0, 0.2);',
    '  vec2 p;',
    '  mat2 R = mat2(1.0, 0.0, 0.0, 1.0);',
    '  vec2 center = iResolution.xy * 0.5;',
    '  float dist = distance(fragCoord, center);',
    '  float radius = min(iResolution.x, iResolution.y) * 0.5;',
    '  float centerDim = smoothstep(radius * 0.3, radius * 0.5, dist);',
    '  for(int i = 0; i < 20; i++) {',
    '    float fi = float(i) + 1.0;',
    '    float angle = fi + 0.0;',
    '    float c = cos(angle);',
    '    float s = sin(angle);',
    '    R = mat2(c, -s, s, c);',
    '    float angle2 = fi + 33.0;',
    '    float c2 = cos(angle2);',
    '    float s2 = sin(angle2);',
    '    mat2 R2 = mat2(c2, -s2, s2, c2);',
    '    vec2 coord = fragCoord / iResolution.y * fi * 0.1 + iTime * b;',
    '    vec2 frac_coord = fract(coord * R2) - 0.5;',
    '    p = R * frac_coord;',
    '    vec2 clamped_p = clamp(p, -b, b);',
    '    float len = length(clamped_p - p);',
    '    if (len > 0.0) {',
    '      vec4 star = 1e-3 / len * (cos(p.y / 0.1 + vec4(0.0, 1.0, 2.0, 3.0)) + 1.0);',
    '      O += star;',
    '    }',
    '  }',
    '  O.rgb = mix(O.rgb * 0.3, O.rgb, centerDim);',
    '  O.a = 1.0;',
    '}'
  ].join('\n')

  /* 4 - Wavy Lines */
  var SH4 = [
    '#define PI 3.14159265359',
    'float hash(float n) { return fract(sin(n) * 43758.5453); }',
    'float noise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  float a = hash(i.x + i.y * 57.0);',
    '  float b = hash(i.x + 1.0 + i.y * 57.0);',
    '  float c = hash(i.x + i.y * 57.0 + 1.0);',
    '  float d = hash(i.x + 1.0 + i.y * 57.0 + 1.0);',
    '  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);',
    '}',
    'float fbm(vec2 p) {',
    '  float sum = 0.0;',
    '  float amp = 0.5;',
    '  float freq = 1.0;',
    '  for(int i = 0; i < 6; i++) {',
    '    sum += amp * noise(p * freq);',
    '    amp *= 0.5;',
    '    freq *= 2.0;',
    '  }',
    '  return sum;',
    '}',
    'float lines(vec2 uv, float thickness, float distortion) {',
    '  float y = uv.y;',
    '  float distortionAmount = distortion * fbm(vec2(uv.x * 2.0, y * 0.5 + iTime * 0.1));',
    '  y += distortionAmount;',
    '  float linePattern = fract(y * 20.0);',
    '  float line = smoothstep(0.5 - thickness, 0.5, linePattern) - smoothstep(0.5, 0.5 + thickness, linePattern);',
    '  return line;',
    '}',
    'void mainImage(out vec4 fragColor, in vec2 fragCoord) {',
    '  vec2 uv = fragCoord / iResolution.xy;',
    '  float aspect = iResolution.x / iResolution.y;',
    '  uv.x *= aspect;',
    '  vec2 mousePos = iMouse.xy;',
    '  mousePos.x *= aspect;',
    '  float mouseDist = length(uv - mousePos);',
    '  float mouseInfluence = smoothstep(0.5, 0.0, mouseDist);',
    '  float baseThickness = 0.05;',
    '  float baseDistortion = 0.2;',
    '  float thickness = mix(baseThickness, baseThickness * 1.5, mouseInfluence);',
    '  float distortion = mix(baseDistortion, baseDistortion * 2.0, mouseInfluence);',
    '  float line = lines(uv, thickness, distortion);',
    '  float timeOffset = sin(iTime * 0.2) * 0.1;',
    '  float animatedLine = lines(uv + vec2(timeOffset, 0.0), thickness, distortion);',
    '  line = mix(line, animatedLine, 0.3);',
    '  vec3 backgroundColor = vec3(0.0, 0.0, 0.0);',
    '  vec3 lineColor = vec3(1.0, 1.0, 1.0);',
    '  vec3 finalColor = mix(backgroundColor, lineColor, line);',
    '  finalColor += vec3(0.1, 0.1, 0.1) * mouseInfluence * line;',
    '  fragColor = vec4(finalColor, 1.0);',
    '  vec2 center = iResolution.xy * 0.5;',
    '  float dist = distance(fragCoord, center);',
    '  float radius = min(iResolution.x, iResolution.y) * 0.5;',
    '  float centerDim = smoothstep(radius * 0.3, radius * 0.5, dist);',
    '  fragColor.rgb = mix(fragColor.rgb * 0.3, fragColor.rgb, centerDim);',
    '}'
  ].join('\n')

  var FRAGS = { 1: SH1, 2: SH2, 3: SH3, 4: SH4 }
  var frag = PRELUDE + '\n' + (FRAGS[AIMARK_SHADER] || SH2) + '\n' + MAIN

  /* ---------- boot lazily, exactly like the page's other WebGL work ---------- */
  var io = new IntersectionObserver(function (entries) {
    for (var i = 0; i < entries.length; i++) {
      if (entries[i].isIntersecting) { io.disconnect(); boot(); break }
    }
  }, { threshold: 0.05, rootMargin: '160px 0px' })
  io.observe(wrap)

  function boot () {
    var canvas = document.createElement('canvas')
    canvas.className = 'aimark-canvas'
    canvas.setAttribute('aria-hidden', 'true')

    var gl = null
    try {
      gl = canvas.getContext('webgl', { alpha: true, antialias: true }) ||
           canvas.getContext('experimental-webgl', { alpha: true, antialias: true })
    } catch (e) { gl = null }
    if (!gl) return // SVG instrument mark stays - graceful fallback

    var program = buildProgram(gl, VERT, frag)
    if (!program) return // compile/link failed → SVG mark stays

    var loc = {
      pos: gl.getAttribLocation(program, 'aVertexPosition'),
      tex: gl.getAttribLocation(program, 'aTextureCoord'),
      iResolution: gl.getUniformLocation(program, 'iResolution'),
      iTime: gl.getUniformLocation(program, 'iTime'),
      iMouse: gl.getUniformLocation(program, 'iMouse'),
      uTint: gl.getUniformLocation(program, 'uTint')
    }

    /* full-screen quad */
    var posBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW)
    var texBuf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, texBuf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), gl.STATIC_DRAW)
    var idxBuf = gl.createBuffer()
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW)

    /* mount - the SVG mark hides via .aimark-live, stays as fallback */
    wrap.appendChild(canvas)
    wrap.classList.add('aimark-live')

    var mouse = [0.5, 0.5]
    var start = Date.now()
    var raf = 0
    var onScreen = true

    function fit () {
      var w = wrap.clientWidth || 340
      var dpr = Math.min(window.devicePixelRatio || 1, 2)
      var px = Math.max(2, Math.round(w * dpr))
      if (canvas.width !== px) { canvas.width = px; canvas.height = px }
      gl.viewport(0, 0, canvas.width, canvas.height)
    }

    function draw (t) {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.useProgram(program)
      gl.uniform2f(loc.iResolution, canvas.width, canvas.height)
      gl.uniform1f(loc.iTime, t)
      gl.uniform2f(loc.iMouse, mouse[0], mouse[1])
      gl.uniform1f(loc.uTint, AIMARK_TINT)
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf)
      gl.vertexAttribPointer(loc.pos, 2, gl.FLOAT, false, 0, 0)
      gl.enableVertexAttribArray(loc.pos)
      gl.bindBuffer(gl.ARRAY_BUFFER, texBuf)
      gl.vertexAttribPointer(loc.tex, 2, gl.FLOAT, false, 0, 0)
      gl.enableVertexAttribArray(loc.tex)
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf)
      gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0)
    }

    function tick () {
      draw((Date.now() - start) / 1000)
      raf = (onScreen && !document.hidden) ? requestAnimationFrame(tick) : 0
    }
    function startLoop () { if (!raf && !REDUCE) raf = requestAnimationFrame(tick) }
    function stopLoop () { if (raf) { cancelAnimationFrame(raf); raf = 0 } }

    fit()
    if (REDUCE) { draw(STATIC_T); return } // one static frame, no loop, no listeners

    startLoop()

    /* pause offscreen / tab hidden */
    new IntersectionObserver(function (entries) {
      for (var i = 0; i < entries.length; i++) {
        onScreen = entries[i].isIntersecting
        if (onScreen && !document.hidden) startLoop(); else stopLoop()
      }
    }, { threshold: 0.05 }).observe(wrap)
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopLoop()
      else if (onScreen) startLoop()
    })

    /* mouse-reactive; resets to center on leave; hover scale 1.03 */
    wrap.addEventListener('pointermove', function (e) {
      var r = canvas.getBoundingClientRect()
      if (!r.width || !r.height) return
      mouse[0] = (e.clientX - r.left) / r.width
      mouse[1] = (e.clientY - r.top) / r.height
    })
    wrap.addEventListener('pointerenter', function () { wrap.classList.add('aimark-hover') })
    wrap.addEventListener('pointerleave', function () {
      wrap.classList.remove('aimark-hover')
      mouse = [0.5, 0.5]
    })

    window.addEventListener('resize', function () { fit(); if (REDUCE) draw(STATIC_T) })

    /* review handle */
    window.__bvAimark = { shader: AIMARK_SHADER, tint: AIMARK_TINT }
  }

  function buildProgram (gl, vsSrc, fsSrc) {
    var vs = compile(gl, gl.VERTEX_SHADER, vsSrc)
    var fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc)
    if (!vs || !fs) return null
    var p = gl.createProgram()
    gl.attachShader(p, vs)
    gl.attachShader(p, fs)
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) return null
    return p
  }
  function compile (gl, type, src) {
    var sh = gl.createShader(type)
    gl.shaderSource(sh, src)
    gl.compileShader(sh)
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { gl.deleteShader(sh); return null }
    return sh
  }
})()
