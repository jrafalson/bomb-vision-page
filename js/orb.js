/* ============================================================
   BOMB VISION - luminous orb (reusable)
   ------------------------------------------------------------
   One asset, two uses:
     1. gate → boot bloom ("system waking up") that collapses into
        the terminal boot log.
     2. the SME-trained Bomb-Tech AI section identity mark (idle breathing).

   WebGL fragment-shader orb (fbm-turbulent luminous rim over a dark
   core). WebGL context creation needs no network, so this is reliable
   from file://. If WebGL is unavailable, a canvas-2D radial-gradient
   approximation is drawn instead. Reduced motion → one static frame.

   Palette: dark core, khaki-amber rim (#d6cf9f / #b5ac72) with restrained
   CRT phosphor-green (#7dff8c) + steel-blue (#6c8595) secondary glow.
   Tactical instrument coming online - not a consumer voice assistant.

   Exposes: window.createOrb(canvas, opts) → { start, stop, bloom,
   collapse, setMode, dispose }
   ============================================================ */
(function () {
  'use strict'

  var REDUCE = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  var FRAG = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform float uBloom;',   // rim energy 0..~1.4
    'uniform float uScale;',   // orb size (1 normal; shrinks to collapse)
    'uniform float uAlpha;',   // global fade
    'const vec3 AMBER  = vec3(0.837,0.812,0.624);', // #d6cf9f
    'const vec3 AMBER2 = vec3(0.710,0.675,0.447);', // #b5ac72
    'const vec3 GREEN  = vec3(0.490,1.000,0.549);', // #7dff8c
    'const vec3 STEEL  = vec3(0.424,0.522,0.585);', // #6c8595
    'float hash(vec2 p){ p=fract(p*vec2(123.34,345.45)); p+=dot(p,p+34.345); return fract(p.x*p.y); }',
    // quintic-smoothed value noise - no visible cell facets ("low poly") at rest
    'float noise(vec2 p){ vec2 i=floor(p),f=fract(p); float a=hash(i),b=hash(i+vec2(1.,0.)),c=hash(i+vec2(0.,1.)),d=hash(i+vec2(1.,1.)); vec2 u=f*f*f*(f*(f*6.-15.)+10.); return mix(a,b,u.x)+(c-a)*u.y*(1.-u.x)+(d-b)*u.x*u.y; }',
    'float fbm(vec2 p){ float v=0.,a=0.5; for(int i=0;i<6;i++){ v+=a*noise(p); p=p*2.03+1.7; a*=0.5; } return v; }',
    'void main(){',
    '  vec2 uv=(gl_FragCoord.xy-0.5*uRes)/min(uRes.x,uRes.y);',
    '  float rEdge=length(uv);',            // canvas-space radius, BEFORE scale - for the edge fade
    '  uv /= max(uScale,0.001);',
    '  float r=length(uv);',
    '  float ang=atan(uv.y,uv.x);',
    '  float t=uTime*0.11;',
    '  float flow  = fbm(vec2(ang*2.3 + t*2.0, r*4.4 - t*1.6));',
    '  float flow2 = fbm(vec2(ang*3.2 - t*1.3, r*2.6 + t*1.1));',
    '  float rim  = 0.385 + 0.055*(flow-0.5)*2.0;',
    '  float core = 0.28;',
    '  float turb = 0.30 + 1.05*flow;',       // stronger filament modulation - visible structure at large sizes
    '  float ring = smoothstep(0.15,0.0,abs(r-rim)) * turb;',
    // a thinner secondary wisp riding just inside the main rim
    '  float rim2 = rim - 0.075 + 0.05*(flow2-0.5);',
    '  float wisp = smoothstep(0.055,0.0,abs(r-rim2)) * (0.25 + 0.75*flow2) * 0.55;',
    '  float halo = exp(-pow(max(r-rim,0.0)*5.4,1.35));',
    '  float inner = exp(-pow(max(rim-r,0.0)*7.5,1.6))*0.5;', // soft light bleeding inward
    '  float coreDark = smoothstep(core+0.09, core-0.12, r);',
    '  vec3 rimCol = mix(AMBER2, AMBER, clamp(ring,0.,1.));',
    '  rimCol = mix(rimCol, GREEN, smoothstep(0.58,1.0,flow2)*0.55);',
    '  rimCol = mix(rimCol, STEEL, smoothstep(0.58,1.0,1.0-flow2)*0.42);',
    '  float energy = 0.50 + uBloom*0.75;',   // restrained - khaki-amber, not blown to white
    '  vec3 col = rimCol*(ring*0.95 + wisp*0.8 + halo*0.38 + inner*0.45)*energy;',
    '  vec3 coreCol = vec3(0.035,0.036,0.026);',
    '  col = mix(col, coreCol, coreDark);',
    '  float alpha = clamp(ring*1.25 + wisp*0.7 + halo*0.85 + inner*0.55 + coreDark*0.9, 0.0, 1.0);',
    // soft alpha falloff well inside the canvas - the orb BLENDS into the page,
    // never a hard canvas edge
    '  alpha *= 1.0 - smoothstep(0.34, 0.485, rEdge);',
    '  alpha *= uAlpha;',
    '  gl_FragColor = vec4(col*alpha, alpha);',   // premultiplied
    '}'
  ].join('\n')

  var VERT = [
    'attribute vec2 aPos;',
    'void main(){ gl_Position = vec4(aPos,0.0,1.0); }'
  ].join('\n')

  function createOrb (canvas, opts) {
    opts = opts || {}
    var mode = opts.mode || 'idle' // 'idle' | 'bloom'
    var dpr = Math.min(window.devicePixelRatio || 1, 2)
    var gl = null
    try {
      gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true }) ||
           canvas.getContext('experimental-webgl', { premultipliedAlpha: true, alpha: true })
    } catch (e) { gl = null }

    // ---- animated params (eased toward targets each frame) ----
    var state = {
      bloom: mode === 'bloom' ? 0.15 : 0.42,
      bloomTarget: mode === 'bloom' ? 0.15 : 0.42,
      scale: mode === 'bloom' ? 0.55 : 1.0,
      scaleTarget: mode === 'bloom' ? 0.55 : 1.0,
      alpha: mode === 'bloom' ? 0.0 : 1.0,
      alphaTarget: mode === 'bloom' ? 0.0 : 1.0
    }
    var raf = 0
    var running = false
    var start0 = performance.now()

    // ---------- canvas-2D fallback ----------
    var ctx2d = null
    if (!gl) ctx2d = canvas.getContext('2d')

    function resize () {
      var w = canvas.clientWidth || canvas.width || 300
      var h = canvas.clientHeight || canvas.height || 300
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      if (gl) gl.viewport(0, 0, canvas.width, canvas.height)
    }

    // ---------- WebGL setup ----------
    var prog, uRes, uTime, uBloom, uScale, uAlpha
    if (gl) {
      var vs = gl.createShader(gl.VERTEX_SHADER); gl.shaderSource(vs, VERT); gl.compileShader(vs)
      var fs = gl.createShader(gl.FRAGMENT_SHADER); gl.shaderSource(fs, FRAG); gl.compileShader(fs)
      if (!gl.getShaderParameter(fs, gl.COMPILE_STATUS)) { gl = null; ctx2d = canvas.getContext('2d') }
    }
    if (gl) {
      prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog)
      gl.useProgram(prog)
      var buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
      var aPos = gl.getAttribLocation(prog, 'aPos')
      gl.enableVertexAttribArray(aPos); gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
      uRes = gl.getUniformLocation(prog, 'uRes')
      uTime = gl.getUniformLocation(prog, 'uTime')
      uBloom = gl.getUniformLocation(prog, 'uBloom')
      uScale = gl.getUniformLocation(prog, 'uScale')
      uAlpha = gl.getUniformLocation(prog, 'uAlpha')
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.clearColor(0, 0, 0, 0)
    }
    resize()

    function drawGL (now) {
      var tSec = (now - start0) / 1000
      // idle breathing
      var breathe = mode === 'idle' && running ? Math.sin(tSec * 1.1) * 0.03 : 0
      gl.uniform2f(uRes, canvas.width, canvas.height)
      gl.uniform1f(uTime, tSec)
      gl.uniform1f(uBloom, Math.max(state.bloom + (mode === 'idle' ? Math.sin(tSec * 0.8) * 0.06 : 0), 0))
      gl.uniform1f(uScale, Math.max(state.scale + breathe, 0.02))
      gl.uniform1f(uAlpha, state.alpha)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }

    function draw2d (now) {
      var tSec = (now - start0) / 1000
      var w = canvas.width, h = canvas.height
      var cx = w / 2, cy = h / 2
      var R = Math.min(w, h) * 0.46 * Math.max(state.scale, 0.02)
      var breathe = mode === 'idle' ? 1 + Math.sin(tSec * 1.1) * 0.03 : 1
      R *= breathe
      ctx2d.clearRect(0, 0, w, h)
      ctx2d.globalAlpha = state.alpha
      // outer halo - fades to fully transparent well inside the canvas so the
      // fallback blends into the page exactly like the shader version
      var g = ctx2d.createRadialGradient(cx, cy, R * 0.32, cx, cy, R)
      g.addColorStop(0, 'rgba(9,10,7,0.96)')
      g.addColorStop(0.58, 'rgba(110,105,67,0.10)')
      g.addColorStop(0.74, 'rgba(214,207,159,' + (0.5 + state.bloom * 0.4).toFixed(3) + ')')
      g.addColorStop(0.84, 'rgba(125,255,140,0.12)')
      g.addColorStop(1, 'rgba(9,10,7,0)')
      ctx2d.fillStyle = g
      ctx2d.beginPath(); ctx2d.arc(cx, cy, R, 0, Math.PI * 2); ctx2d.fill()
      ctx2d.globalAlpha = 1
    }

    function frame (now) {
      // ease params
      state.bloom += (state.bloomTarget - state.bloom) * 0.08
      state.scale += (state.scaleTarget - state.scale) * 0.10
      state.alpha += (state.alphaTarget - state.alpha) * 0.12
      if (gl) drawGL(now); else draw2d(now)
      if (running) raf = requestAnimationFrame(frame)
    }

    function renderOnce () {
      if (gl) drawGL(performance.now()); else draw2d(performance.now())
    }

    return {
      start: function () {
        resize()
        if (REDUCE) {
          // static luminous frame, no loop
          state.bloom = mode === 'bloom' ? 0.9 : 0.42
          state.scale = 1.0; state.alpha = 1.0
          renderOnce()
          return
        }
        if (running) return
        running = true
        start0 = performance.now()
        raf = requestAnimationFrame(frame)
      },
      stop: function () { running = false; if (raf) cancelAnimationFrame(raf) },
      // boot bloom: rim energy surges, orb grows to full, fades in
      bloom: function () {
        state.bloomTarget = 1.15; state.scaleTarget = 1.0; state.alphaTarget = 1.0
      },
      // collapse into the terminal: shrink to a point + fade
      collapse: function () {
        state.bloomTarget = 1.7; state.scaleTarget = 0.02; state.alphaTarget = 0.0
      },
      setMode: function (m) { mode = m },
      resize: resize,
      renderOnce: renderOnce,
      hasWebGL: !!gl,
      dispose: function () {
        running = false; if (raf) cancelAnimationFrame(raf)
        if (gl) { var ext = gl.getExtension('WEBGL_lose_context'); if (ext) ext.loseContext() }
      }
    }
  }

  window.createOrb = createOrb
})()
