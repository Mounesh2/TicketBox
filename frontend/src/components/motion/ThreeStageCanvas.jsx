import { useEffect, useRef } from 'react'
import * as THREE from 'three'

function createGlowSpriteTexture() {
  const size = 64
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const ctx = c.getContext('2d')
  if (!ctx) return null
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)')
  grad.addColorStop(0.28, 'rgba(255, 255, 255, 0.72)')
  grad.addColorStop(0.65, 'rgba(165, 243, 252, 0.2)')
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(c)
  texture.needsUpdate = true
  return texture
}

export default function ThreeStageCanvas({ paused, pointerTargetRef, onContextError }) {
  const canvasRef = useRef(null)
  const pausedRef = useRef(paused)

  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined

    let renderer = null
    try {
      const parent = canvas.parentElement
      const width = parent?.clientWidth || window.innerWidth || 1280
      const height = parent?.clientHeight || 560
      const isMobile = width < 768

      renderer = new THREE.WebGLRenderer({
        canvas,
        alpha: true,
        antialias: !isMobile,
        powerPreference: 'high-performance',
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
      renderer.setSize(width, height, false)

      const scene = new THREE.Scene()
      scene.fog = new THREE.FogExp2(0x030614, 0.042)

      const camera = new THREE.PerspectiveCamera(52, width / Math.max(height, 1), 0.1, 80)
      camera.position.set(0, 0.4, 13.5)

      // Atmospheric & Accent Lights
      const ambient = new THREE.AmbientLight(0x312e81, 1.1)
      scene.add(ambient)

      const purpleLight = new THREE.PointLight(0x8b5cf6, 18, 35)
      purpleLight.position.set(-7, 4.5, 6)
      scene.add(purpleLight)

      const cyanLight = new THREE.PointLight(0x06b6d4, 16, 35)
      cyanLight.position.set(7.5, -1.5, 7)
      scene.add(cyanLight)

      const blueLight = new THREE.DirectionalLight(0x3b82f6, 1.6)
      blueLight.position.set(0, 8, 5)
      scene.add(blueLight)

      const disposables = []

      // 1. Dynamic 3D Particle Field with Z-depth
      const particleCount = isMobile ? 140 : 380
      const pPositions = new Float32Array(particleCount * 3)
      const pColors = new Float32Array(particleCount * 3)
      const palette = [
        new THREE.Color(0x8b5cf6), // Electric Purple
        new THREE.Color(0x3b82f6), // Electric Blue
        new THREE.Color(0x22d3ee), // Neon Cyan
      ]

      for (let i = 0; i < particleCount; i += 1) {
        const i3 = i * 3
        pPositions[i3] = (((i * 73) % 100) / 100 - 0.5) * 28
        pPositions[i3 + 1] = (((i * 41) % 100) / 100 - 0.5) * 14
        pPositions[i3 + 2] = (((i * 29) % 100) / 100 - 0.5) * 18 - 2
        const c = palette[i % palette.length]
        pColors[i3] = c.r
        pColors[i3 + 1] = c.g
        pColors[i3 + 2] = c.b
      }

      const particleGeo = new THREE.BufferGeometry()
      particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3))
      particleGeo.setAttribute('color', new THREE.BufferAttribute(pColors, 3))
      const glowSprite = createGlowSpriteTexture()
      if (glowSprite) disposables.push(glowSprite)

      const particleMat = new THREE.PointsMaterial({
        size: isMobile ? 0.24 : 0.28,
        map: glowSprite || undefined,
        vertexColors: true,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
      const particles = new THREE.Points(particleGeo, particleMat)
      scene.add(particles)
      disposables.push(particleGeo, particleMat)

      // 2. Large Flowing Neon Energy Waves (displaced meshes)
      const waveSegX = isMobile ? 28 : 48
      const waveSegY = isMobile ? 12 : 20

      const createWaveMesh = (colorHex, opacity, yOffset, zOffset) => {
        const geo = new THREE.PlaneGeometry(34, 14, waveSegX, waveSegY)
        geo.rotateX(-Math.PI / 2.35)
        const baseY = Float32Array.from(
          Array.from({ length: geo.attributes.position.count }, (_, idx) =>
            geo.attributes.position.getY(idx),
          ),
        )
        const mat = new THREE.MeshBasicMaterial({
          color: colorHex,
          wireframe: true,
          transparent: true,
          opacity,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
        const mesh = new THREE.Mesh(geo, mat)
        mesh.position.set(0, yOffset, zOffset)
        scene.add(mesh)
        disposables.push(geo, mat)
        return { geo, baseY, mesh }
      }

      const cyanWave = createWaveMesh(0x06b6d4, 0.22, -3.5, -2.5)
      const purpleWave = createWaveMesh(0x8b5cf6, 0.18, -4.1, -4.0)

      // 3. Floating Transparent Glass Rings, Glass Spheres & Abstract Polyhedra
      const glassMatCyan = new THREE.MeshPhysicalMaterial({
        color: 0xa5f3fc,
        emissive: 0x083344,
        emissiveIntensity: 0.45,
        roughness: 0.12,
        metalness: 0.1,
        transmission: 0.65,
        thickness: 0.8,
        transparent: true,
        opacity: 0.52,
        clearcoat: 1.0,
      })
      const glassMatPurple = new THREE.MeshPhysicalMaterial({
        color: 0xd8b4fe,
        emissive: 0x2e1065,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.1,
        transmission: 0.6,
        thickness: 0.8,
        transparent: true,
        opacity: 0.5,
        clearcoat: 1.0,
      })
      const wirePolyMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        wireframe: true,
        transparent: true,
        opacity: 0.38,
        blending: THREE.AdditiveBlending,
      })
      disposables.push(glassMatCyan, glassMatPurple, wirePolyMat)

      const torusGeoLarge = new THREE.TorusGeometry(2.1, 0.11, 20, 64)
      const torusGeoSmall = new THREE.TorusGeometry(1.25, 0.08, 18, 48)
      const sphereGeo = new THREE.SphereGeometry(0.62, 24, 24)
      const icosaGeo = new THREE.IcosahedronGeometry(1.35, 0)
      disposables.push(torusGeoLarge, torusGeoSmall, sphereGeo, icosaGeo)

      const floatingObjects = [
        {
          mesh: new THREE.Mesh(torusGeoLarge, glassMatCyan),
          base: [-7.2, 2.1, -1.2],
          speed: 0.55,
          depthParallax: 1.15,
          rot: [0.35, 0.45, 0.15],
        },
        {
          mesh: new THREE.Mesh(torusGeoSmall, glassMatPurple),
          base: [7.6, -1.6, 0.5],
          speed: 0.72,
          depthParallax: 1.45,
          rot: [-0.45, 0.35, 0.25],
        },
        {
          mesh: new THREE.Mesh(icosaGeo, wirePolyMat),
          base: [6.8, 2.7, -2.0],
          speed: 0.42,
          depthParallax: 0.9,
          rot: [0.22, 0.42, 0.1],
        },
        {
          mesh: new THREE.Mesh(icosaGeo, wirePolyMat),
          base: [-6.4, -2.5, -2.5],
          speed: 0.48,
          depthParallax: 0.85,
          rot: [0.3, -0.35, 0.2],
        },
        {
          mesh: new THREE.Mesh(sphereGeo, glassMatCyan),
          base: [-4.6, 3.0, 1.4],
          speed: 0.85,
          depthParallax: 1.6,
          rot: [0.1, 0.2, 0.05],
        },
        {
          mesh: new THREE.Mesh(sphereGeo, glassMatPurple),
          base: [4.8, 1.5, 1.8],
          speed: 0.78,
          depthParallax: 1.5,
          rot: [0.15, -0.25, 0.05],
        },
      ]

      floatingObjects.forEach((item) => {
        item.mesh.position.set(...item.base)
        scene.add(item.mesh)
      })

      // 4. Subtle Volumetric Light Beams
      const beamGeo = new THREE.CylinderGeometry(0.18, 4.2, 22, 20, 1, true)
      const cyanBeamMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        transparent: true,
        opacity: 0.055,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      const purpleBeamMat = new THREE.MeshBasicMaterial({
        color: 0x8b5cf6,
        transparent: true,
        opacity: 0.06,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
      disposables.push(beamGeo, cyanBeamMat, purpleBeamMat)

      const beamLeft = new THREE.Mesh(beamGeo, purpleBeamMat)
      beamLeft.position.set(-5.8, 3.8, -5)
      beamLeft.rotation.z = -0.38
      scene.add(beamLeft)

      const beamRight = new THREE.Mesh(beamGeo, cyanBeamMat)
      beamRight.position.set(5.8, 4.0, -4.8)
      beamRight.rotation.z = 0.36
      scene.add(beamRight)

      const handleResize = () => {
        if (!renderer || !canvas.parentElement) return
        const w = canvas.parentElement.clientWidth || 1280
        const h = canvas.parentElement.clientHeight || 560
        camera.aspect = w / Math.max(h, 1)
        camera.updateProjectionMatrix()
        renderer.setSize(w, h, false)
      }
      window.addEventListener('resize', handleResize, { passive: true })

      const smoothPointer = { x: 0, y: 0 }
      let elapsed = 0
      let lastTime = performance.now()
      let rafId = 0

      const updateWave = (wave, t, phaseOffset, amp) => {
        const pos = wave.geo.attributes.position
        for (let i = 0; i < pos.count; i += 1) {
          const x = pos.getX(i)
          const z = pos.getZ(i)
          const displacement =
            Math.sin(x * 0.34 + t * 1.15 + phaseOffset) *
            Math.cos(z * 0.42 + t * 0.85) *
            amp
          pos.setY(i, wave.baseY[i] + displacement)
        }
        pos.needsUpdate = true
      }

      const animate = (now) => {
        rafId = window.requestAnimationFrame(animate)
        if (pausedRef.current) {
          lastTime = now
          return
        }

        const dt = Math.min((now - lastTime) / 1000, 0.05)
        lastTime = now
        elapsed += dt

        // Smooth LERP pointer parallax (no sudden jumps)
        const target = pointerTargetRef?.current || { x: 0, y: 0 }
        smoothPointer.x += (target.x - smoothPointer.x) * 0.045
        smoothPointer.y += (target.y - smoothPointer.y) * 0.045

        camera.position.x = smoothPointer.x * 1.15
        camera.position.y = 0.4 + smoothPointer.y * 0.65
        camera.lookAt(0, -0.2, 0)

        // Subtle particle drift & cursor response
        particles.rotation.y = elapsed * 0.035 + smoothPointer.x * 0.14
        particles.rotation.x = smoothPointer.y * 0.08

        // Flowing neon energy waves
        updateWave(cyanWave, elapsed, 0, 0.72)
        updateWave(purpleWave, elapsed, 1.8, 0.62)

        // Floating glass objects moving at different depths & speeds
        for (const obj of floatingObjects) {
          const t = elapsed * obj.speed
          obj.mesh.position.x =
            obj.base[0] + Math.sin(t * 0.7) * 0.35 + smoothPointer.x * obj.depthParallax * 0.55
          obj.mesh.position.y =
            obj.base[1] + Math.cos(t * 0.9) * 0.42 + smoothPointer.y * obj.depthParallax * 0.45
          obj.mesh.rotation.x += obj.rot[0] * dt
          obj.mesh.rotation.y += obj.rot[1] * dt
          obj.mesh.rotation.z += obj.rot[2] * dt
        }

        // Gentle volumetric beam sway
        beamLeft.rotation.z = -0.38 + Math.sin(elapsed * 0.4) * 0.06
        beamRight.rotation.z = 0.36 - Math.cos(elapsed * 0.35) * 0.06

        renderer.render(scene, camera)
      }

      rafId = window.requestAnimationFrame(animate)

      return () => {
        window.cancelAnimationFrame(rafId)
        window.removeEventListener('resize', handleResize)
        for (const d of disposables) {
          if (typeof d.dispose === 'function') d.dispose()
        }
        if (renderer) renderer.dispose()
      }
    } catch {
      if (typeof onContextError === 'function') onContextError()
      if (renderer) renderer.dispose()
      return undefined
    }
  }, [onContextError, pointerTargetRef])

  return (
    <canvas
      ref={canvasRef}
      data-testid="three-stage-canvas"
      className="absolute inset-0 h-full w-full"
    />
  )
}
