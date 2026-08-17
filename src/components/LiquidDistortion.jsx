import { useCallback, useEffect, useRef, useState } from 'react'

const VERTEX_SHADER_SOURCE = `
    attribute vec2 aPosition;
    varying vec2 vUv;
    void main() {
        vUv = (aPosition + 1.0) * 0.5;
        gl_Position = vec4(aPosition, 0.0, 1.0);
    }
`

const FRAGMENT_SHADER_SOURCE = `
    precision mediump float;
    varying vec2 vUv;
    uniform sampler2D uTexture;
    uniform vec2 uResolution;
    uniform vec2 uImageResolution;
    uniform vec2 uMouse;
    uniform float uTime;
    uniform float uIntensity;
    uniform float uHoverIntensity;
    uniform float uPointerStrength;
    uniform float uClickImpulse;
    uniform float uClickIntensity;
    uniform float uFrequency;

    float hash(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return -1.0 + 2.0 * fract(sin(p.x + p.y) * 43758.5453123);
    }

    float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
            mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
            u.y
        );
    }

    float fbm(vec2 p) {
        float value = 0.0;
        float amp = 0.5;
        for (int i = 0; i < 4; i++) {
            value += amp * noise(p);
            p *= 2.03;
            amp *= 0.5;
        }
        return value;
    }

    vec2 coverUv(vec2 uv) {
        float canvasAspect = uResolution.x / max(uResolution.y, 0.0001);
        float imageAspect = uImageResolution.x / max(uImageResolution.y, 0.0001);
        vec2 scale = vec2(1.0, 1.0);
        if (canvasAspect > imageAspect) {
            scale.y = imageAspect / canvasAspect;
        } else {
            scale.x = canvasAspect / imageAspect;
        }
        return (uv - 0.5) * scale + 0.5;
    }

    void main() {
        vec2 uv = coverUv(vUv);
        vec2 p = uv * max(uFrequency, 0.001);
        float t = uTime;

        float n1 = fbm(p + vec2(t * 0.22, t * 0.17));
        float n2 = fbm(p * 1.7 - vec2(t * 0.19, t * 0.21));
        vec2 flow = vec2(n1, n2) * 2.0 - 1.0;
        vec2 displacement = flow * (uIntensity * 0.04);

        vec2 toMouse = uv - uMouse;
        float d = length(toMouse);
        float influence = smoothstep(0.42, 0.0, d) * uPointerStrength;
        vec2 dir = toMouse / max(d, 0.0001);
        float ripple = sin(d * 35.0 - t * 5.0) * 0.5 + 0.5;
        displacement += dir * ripple * influence * (uHoverIntensity * 0.06);

        float burstInfluence = smoothstep(0.8, 0.0, d) * uClickImpulse;
        float burstRipple = sin(d * (65.0 + uFrequency * 7.0) - t * 11.0);
        displacement += dir * burstRipple * burstInfluence * (uClickIntensity * 0.09);

        vec2 sampleUv = clamp(uv + displacement, 0.0, 1.0);
        gl_FragColor = texture2D(uTexture, sampleUv);
    }
`

function createShader(gl, type, source) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader)
    return null
  }
  return shader
}

/**
 * Animated liquid-distortion image, rendered in raw WebGL with a
 * pointer-reactive ripple. Falls back to a plain <img> if WebGL is
 * unavailable or the image/shaders fail to load/compile.
 */
export default function LiquidDistortion({
  src,
  alt = '',
  intensity = 0.35,
  hoverIntensity = 0.7,
  clickIntensity = 1,
  speed = 1,
  frequency = 3,
  className = '',
}) {
  const canvasRef = useRef(null)
  const [webglFailed, setWebglFailed] = useState(false)
  const mouseTargetRef = useRef({ x: 0.5, y: 0.5 })
  const mouseCurrentRef = useRef({ x: 0.5, y: 0.5 })
  const hoverTargetRef = useRef(0)
  const hoverCurrentRef = useRef(0)
  const clickImpulseRef = useRef(0)

  const updatePointer = useCallback((event) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0 || rect.height <= 0) return
    mouseTargetRef.current.x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    mouseTargetRef.current.y =
      1 - Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
  }, [])

  const onPointerMove = useCallback(
    (event) => {
      updatePointer(event)
      hoverTargetRef.current = 1
    },
    [updatePointer]
  )

  const onPointerDown = useCallback(
    (event) => {
      updatePointer(event)
      hoverTargetRef.current = 1
      clickImpulseRef.current = 1
    },
    [updatePointer]
  )

  const onPointerEnter = useCallback(() => {
    hoverTargetRef.current = 1
  }, [])

  const onPointerLeave = useCallback(() => {
    hoverTargetRef.current = 0
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined' || !src) return

    const canvas = canvasRef.current
    if (!canvas) return

    const gl =
      canvas.getContext('webgl', {
        alpha: true,
        antialias: true,
        premultipliedAlpha: true,
      }) || canvas.getContext('experimental-webgl')

    if (!gl) {
      setWebglFailed(true)
      return
    }

    let rafId = 0
    let disposed = false
    let imageWidth = 1
    let imageHeight = 1

    const vertexShader = createShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE)
    const fragmentShader = createShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER_SOURCE)
    if (!vertexShader || !fragmentShader) {
      setWebglFailed(true)
      return
    }

    const program = gl.createProgram()
    if (!program) {
      setWebglFailed(true)
      return
    }
    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFailed(true)
      return
    }

    const positionLocation = gl.getAttribLocation(program, 'aPosition')
    const uTexture = gl.getUniformLocation(program, 'uTexture')
    const uResolution = gl.getUniformLocation(program, 'uResolution')
    const uImageResolution = gl.getUniformLocation(program, 'uImageResolution')
    const uMouse = gl.getUniformLocation(program, 'uMouse')
    const uTime = gl.getUniformLocation(program, 'uTime')
    const uIntensity = gl.getUniformLocation(program, 'uIntensity')
    const uHoverIntensity = gl.getUniformLocation(program, 'uHoverIntensity')
    const uPointerStrength = gl.getUniformLocation(program, 'uPointerStrength')
    const uClickImpulse = gl.getUniformLocation(program, 'uClickImpulse')
    const uClickIntensity = gl.getUniformLocation(program, 'uClickIntensity')
    const uFrequency = gl.getUniformLocation(program, 'uFrequency')

    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)

    const texture = gl.createTexture()
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1)
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      1,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      new Uint8Array([0, 0, 0, 255])
    )

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const width = Math.max(1, Math.floor(canvas.clientWidth * dpr))
      const height = Math.max(1, Math.floor(canvas.clientHeight * dpr))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
        gl.viewport(0, 0, width, height)
      }
    }

    const observer = new ResizeObserver(() => resize())
    observer.observe(canvas)
    resize()

    const textureImage = new Image()
    textureImage.crossOrigin = 'anonymous'
    textureImage.onload = () => {
      if (disposed) return
      imageWidth = textureImage.naturalWidth || 1
      imageHeight = textureImage.naturalHeight || 1
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, textureImage)
    }
    textureImage.onerror = () => {
      if (disposed) return
      setWebglFailed(true)
    }
    textureImage.src = src

    const start = performance.now()
    let previousTime = start
    const render = (now) => {
      if (disposed) return
      resize()
      const delta = Math.min(0.05, Math.max(0.001, (now - previousTime) / 1000))
      previousTime = now

      mouseCurrentRef.current.x += (mouseTargetRef.current.x - mouseCurrentRef.current.x) * 0.14
      mouseCurrentRef.current.y += (mouseTargetRef.current.y - mouseCurrentRef.current.y) * 0.14
      hoverCurrentRef.current += (hoverTargetRef.current - hoverCurrentRef.current) * 0.08
      clickImpulseRef.current *= Math.exp(-delta * 4.2)

      gl.useProgram(program)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.enableVertexAttribArray(positionLocation)
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

      gl.uniform1i(uTexture, 0)
      gl.uniform2f(uResolution, canvas.width, canvas.height)
      gl.uniform2f(uImageResolution, imageWidth, imageHeight)
      gl.uniform2f(uMouse, mouseCurrentRef.current.x, mouseCurrentRef.current.y)
      gl.uniform1f(uTime, ((now - start) / 1000) * speed)
      gl.uniform1f(uIntensity, intensity)
      gl.uniform1f(uHoverIntensity, hoverIntensity)
      gl.uniform1f(uPointerStrength, hoverCurrentRef.current)
      gl.uniform1f(uClickImpulse, clickImpulseRef.current)
      gl.uniform1f(uClickIntensity, clickIntensity)
      gl.uniform1f(uFrequency, frequency)

      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

      rafId = window.requestAnimationFrame(render)
    }

    rafId = window.requestAnimationFrame(render)

    return () => {
      disposed = true
      window.cancelAnimationFrame(rafId)
      observer.disconnect()
      gl.deleteTexture(texture)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vertexShader)
      gl.deleteShader(fragmentShader)
    }
  }, [clickIntensity, frequency, hoverIntensity, src, intensity, speed])

  return (
    <div className={`relative h-full w-full overflow-hidden ${className}`}>
      {!webglFailed && (
        <canvas
          ref={canvasRef}
          onPointerMove={onPointerMove}
          onPointerDown={onPointerDown}
          onPointerEnter={onPointerEnter}
          onPointerLeave={onPointerLeave}
          className="block h-full w-full touch-pan-y split:touch-none"
          aria-hidden
        />
      )}
      {webglFailed && (
        <img src={src} alt={alt} className="block h-full w-full object-cover" />
      )}
    </div>
  )
}
