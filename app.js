/**
 * WILDCRUMB — TASTE THE SKY
 * Interactive 3D Food E-Commerce Engine
 * 
 * 1. Three.js 3D Cookie Engine (FBX Model + PBR Textures)
 * 2. Smooth Lerp-Based Scroll Animation (No Lag)
 * 3. Global Fixed Viewport (Cookie visible across all sections)
 * 4. Mouse Parallax Tilt
 * 5. Interactive Flavor Switcher with Live 3D Material Morphing
 * 6. Full Cart State Machine & Slide-Out Drawer
 * 7. Web Audio Procedural Sound Synthesis
 */

document.addEventListener('DOMContentLoaded', () => {

  /* ==========================================================================
     1. WEB AUDIO SYNTHESIZER (Tactile Clicks & Chimes)
     ========================================================================== */
  let audioCtx = null;
  let isSoundEnabled = false;
  let ambientNoiseNode = null;
  let ambientGainNode = null;

  function initAudio() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) audioCtx = new AudioContext();
    }
  }

  function playTone(freq = 440, type = 'sine', duration = 0.15, gainVal = 0.06) {
    try {
      initAudio();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();

      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.3, audioCtx.currentTime + duration);

      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

      osc.connect(gain);
      gain.connect(audioCtx.destination);

      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch (e) {
      // Browser autoplay policy fallback
    }
  }

  function playCartAddChime() {
    setTimeout(() => playTone(523.25, 'triangle', 0.25, 0.08), 0);   // C5
    setTimeout(() => playTone(659.25, 'sine', 0.3, 0.07), 70);       // E5
    setTimeout(() => playTone(783.99, 'sine', 0.35, 0.08), 140);     // G5
    setTimeout(() => playTone(1046.50, 'sine', 0.45, 0.09), 210);    // C6
  }

  function playCrunchSound() {
    try {
      initAudio();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') audioCtx.resume();

      // Filtered noise burst for delicate cookie snap
      const bufferSize = audioCtx.sampleRate * 0.08;
      const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = Math.random() * 2 - 1;
      }

      const noise = audioCtx.createBufferSource();
      noise.buffer = buffer;

      const filter = audioCtx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800;
      filter.Q.value = 3.0;

      const gain = audioCtx.createGain();
      gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.08);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(audioCtx.destination);

      noise.start();
    } catch (e) {}
  }

  // Sound Toggle Button
  const btnSoundToggle = document.getElementById('btn-sound-toggle');
  if (btnSoundToggle) {
    btnSoundToggle.addEventListener('click', () => {
      initAudio();
      isSoundEnabled = !isSoundEnabled;
      const iconOn = btnSoundToggle.querySelector('.icon-sound-on');
      const iconOff = btnSoundToggle.querySelector('.icon-sound-off');

      if (isSoundEnabled) {
        if (iconOn) iconOn.style.display = 'block';
        if (iconOff) iconOff.style.display = 'none';
        btnSoundToggle.style.color = 'var(--wild-amber)';
        playTone(659.25, 'sine', 0.2, 0.08);
        startAmbientWind();
      } else {
        if (iconOn) iconOn.style.display = 'none';
        if (iconOff) iconOff.style.display = 'block';
        btnSoundToggle.style.color = '';
        stopAmbientWind();
      }
    });
  }

  function startAmbientWind() {
    try {
      if (!audioCtx || ambientNoiseNode) return;
      const bufferSize = 2 * audioCtx.sampleRate;
      const noiseBuffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < bufferSize; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99 * b0 + white * 0.05;
        b1 = 0.98 * b1 + white * 0.05;
        b2 = 0.96 * b2 + white * 0.05;
        output[i] = b0 + b1 + b2;
      }

      ambientNoiseNode = audioCtx.createBufferSource();
      ambientNoiseNode.buffer = noiseBuffer;
      ambientNoiseNode.loop = true;

      const lowpass = audioCtx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 240;

      ambientGainNode = audioCtx.createGain();
      ambientGainNode.gain.setValueAtTime(0.015, audioCtx.currentTime);

      ambientNoiseNode.connect(lowpass);
      lowpass.connect(ambientGainNode);
      ambientGainNode.connect(audioCtx.destination);

      ambientNoiseNode.start(0);
    } catch (e) {}
  }

  function stopAmbientWind() {
    if (ambientNoiseNode) {
      try {
        ambientNoiseNode.stop();
        ambientNoiseNode.disconnect();
      } catch (e) {}
      ambientNoiseNode = null;
    }
  }

  /* ==========================================================================
     2. THREE.JS 3D COOKIE ENGINE
     GLTF/GLB Model with PBR Textures — Persistent Across All Sections
     ========================================================================== */
  const canvas = document.getElementById('cookie-canvas');
  const viewport = document.getElementById('hero-3d-viewport');

  let renderer, scene, camera;
  let cookieGroup;
  let cookieModel = null;
  let cookieMaterial = null;

  // Smooth scroll state — lerped for butter-smooth animation
  let scrollTarget = 0;
  let scrollCurrent = 0;
  const scrollLerpSpeed = 0.07; // Lower = smoother, higher = snappier

  // Mouse parallax state (gentle tilt only — no 360 dragging)
  let mouse = { x: 0, y: 0, targetX: 0, targetY: 0 };
  const baseRotX = 0.05;   // Very slight forward tilt for depth
  const baseRotY = 0;      // Perfectly centered flat facing camera
  const baseRotZ = 0;

  // Hotspot Elements
  const hotspotCacao = document.getElementById('hotspot-cacao');
  const hotspotButter = document.getElementById('hotspot-butter');
  const hotspotSalt = document.getElementById('hotspot-salt');

  // Hotspot 3D Local Anchor Coordinates on Cookie
  const anchorCacao = new THREE.Vector3(-1.8, 1.2, 0.6);
  const anchorButter = new THREE.Vector3(2.0, -0.8, 0.6);
  const anchorSalt = new THREE.Vector3(-0.4, -1.6, 0.6);

  // Scene element references for scrollytelling
  const scene1Text = document.getElementById('scene-1-text');
  const scene2Text = document.getElementById('scene-2-text');
  const heroActions = document.getElementById('hero-actions');
  const backdropSky = document.getElementById('backdrop-sky');
  const backdropMeadow = document.getElementById('backdrop-meadow');
  const heroHint = document.getElementById('hero-hint');
  const scrollyTrack = document.getElementById('hero-scrolly-track');
  const scatterChars = document.querySelectorAll('.scatter-char');

  // Scatter trajectory physics parameters for each individual letter
  const charScatterConfig = [
    { dx: -240, dy: -320, rotZ: -34, rotX: 25, delay: 0.00 }, // T (Taste)
    { dx: -160, dy: -230, rotZ: -18, rotX: 15, delay: 0.02 }, // a
    { dx: -90,  dy: -180, rotZ:  10, rotX: -12, delay: 0.04 }, // s
    { dx: -25,  dy: -250, rotZ: -16, rotX: 18, delay: 0.01 }, // t
    { dx:  40,  dy: -190, rotZ:  14, rotX: -10, delay: 0.05 }, // e
    { dx:  120, dy: -340, rotZ:  22, rotX: 28, delay: 0.01 }, // T (The)
    { dx:  180, dy: -240, rotZ: -14, rotX: 12, delay: 0.03 }, // h
    { dx:  240, dy: -280, rotZ:  26, rotX: -18, delay: 0.04 }, // e
    { dx:  290, dy: -230, rotZ:  12, rotX: 20, delay: 0.02 }, // S (Sky)
    { dx:  360, dy: -300, rotZ: -20, rotX: 24, delay: 0.03 }, // k
    { dx:  440, dy: -370, rotZ:  34, rotX: -22, delay: 0.00 }  // y
  ];

  if (canvas && window.THREE) {
    const THREE = window.THREE;

    // Renderer
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    // Scene
    scene = new THREE.Scene();

    // Camera
    camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 200);
    camera.position.set(0, 0, 22);

    // Studio Lighting
    const ambientLight = new THREE.AmbientLight(0xffeedd, 1.4);
    scene.add(ambientLight);

    // Warm Sun Key Light (Top-Right)
    const keyLight = new THREE.DirectionalLight(0xfff8ee, 3.2);
    keyLight.position.set(12, 16, 18);
    scene.add(keyLight);

    // Blue Sky Rim Light (Top-Left-Back)
    const rimLight = new THREE.DirectionalLight(0x7dd3fc, 1.8);
    rimLight.position.set(-14, 14, -12);
    scene.add(rimLight);

    // Warm Golden Dough Under-Bounce
    const bounceLight = new THREE.DirectionalLight(0xd97736, 1.0);
    bounceLight.position.set(0, -14, 10);
    scene.add(bounceLight);

    // Soft front fill light for micro-details
    const fillLight = new THREE.DirectionalLight(0xffeedd, 0.8);
    fillLight.position.set(0, 0, 20);
    scene.add(fillLight);

    // Cookie Master Group
    cookieGroup = new THREE.Group();
    cookieGroup.rotation.set(baseRotX, baseRotY, baseRotZ);
    scene.add(cookieGroup);

    // PBR Textures Setup for Cookie_V1_001.glb
    const textureLoader = new THREE.TextureLoader();

    const baseColorTex = textureLoader.load('assets/images/cookie_chocolota_diffuse.png', () => {
      if (renderer && scene && camera) renderer.render(scene, camera);
    });
    baseColorTex.colorSpace = THREE.SRGBColorSpace;
    baseColorTex.flipY = false;

    const normalTex = textureLoader.load('assets/images/cookie_chocolota_normal.png');
    normalTex.flipY = false;

    const roughnessTex = textureLoader.load('assets/images/cookie_chocolota_bump.png');
    roughnessTex.flipY = false;

    cookieMaterial = new THREE.MeshStandardMaterial({
      map: baseColorTex,
      normalMap: normalTex,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: roughnessTex,
      roughness: 0.82,
      metalness: 0.02,
      envMapIntensity: 0.7
    });

    // ── Load Cookie_V1_001.glb via GLTFLoader ──
    if (THREE.GLTFLoader) {
      const gltfLoader = new THREE.GLTFLoader();
      gltfLoader.load(
        'assets/Cookie_V1_001.glb',
        (gltf) => {
          const model = gltf.scene || gltf.scenes[0];

          // Compute bounding box and normalize scale
          const box = new THREE.Box3().setFromObject(model);
          const size = new THREE.Vector3();
          box.getSize(size);
          const maxDim = Math.max(size.x, size.y, size.z);
          const targetSize = 9.2; // Optimal diameter in scene units
          const scaleFactor = targetSize / maxDim;
          model.scale.setScalar(scaleFactor);

          // Center the model precisely at (0, 0, 0)
          box.setFromObject(model);
          const center = new THREE.Vector3();
          box.getCenter(center);
          model.position.sub(center);

          // Apply high-res PBR material to all meshes
          model.traverse((child) => {
            if (child.isMesh) {
              child.material = cookieMaterial;
              child.castShadow = true;
              child.receiveShadow = true;
              if (child.geometry && child.geometry.attributes.uv && !child.geometry.attributes.uv2) {
                child.geometry.attributes.uv2 = child.geometry.attributes.uv;
              }
            }
          });

          cookieModel = model;
          cookieGroup.add(model);

          renderer.render(scene, camera);
          console.log('✅ Cookie_V1_001.glb loaded successfully with PBR textures');
        },
        (progress) => {
          if (progress.total > 0) {
            console.log(`Loading 3D cookie: ${Math.round((progress.loaded / progress.total) * 100)}%`);
          }
        },
        (error) => {
          console.error('GLTF load failed, trying FBX fallback:', error);
          loadFBXFallback();
        }
      );
    } else {
      loadFBXFallback();
    }

    function loadFBXFallback() {
      if (THREE.FBXLoader) {
        const fbxLoader = new THREE.FBXLoader();
        fbxLoader.load(
          'assets/Cookie/Complete Cookie/Complete Cookie.fbx',
          (fbx) => {
            const box = new THREE.Box3().setFromObject(fbx);
            const size = new THREE.Vector3();
            box.getSize(size);
            const maxDim = Math.max(size.x, size.y, size.z);
            fbx.scale.setScalar(9.2 / maxDim);
            box.setFromObject(fbx);
            const center = new THREE.Vector3();
            box.getCenter(center);
            fbx.position.sub(center);
            fbx.traverse((child) => {
              if (child.isMesh) child.material = cookieMaterial;
            });
            cookieModel = fbx;
            cookieGroup.add(fbx);
          },
          undefined,
          (err) => console.warn('Fallback FBX failed:', err)
        );
      }
    }

    // Window Resize Handler
    window.addEventListener('resize', () => {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });

    // Mouse Parallax Listener (Smooth gyro tilt only — no 360 dragging)
    window.addEventListener('mousemove', (e) => {
      mouse.targetX = (e.clientX / window.innerWidth - 0.5) * 2;
      mouse.targetY = (e.clientY / window.innerHeight - 0.5) * 2;

      // Follower aura
      const follower = document.getElementById('cursor-follower');
      if (follower) {
        follower.style.transform = `translate(${e.clientX}px, ${e.clientY}px) translate(-50%, -50%)`;
      }
    });

    // Smooth scroll target capture (passive for 60/120fps performance)
    window.addEventListener('scroll', () => {
      scrollTarget = window.scrollY;
    }, { passive: true });

    // 3D to 2D Screen Coordinate Projection for Hotspots
    function updateHotspotPosition(hotspotEl, anchorVec3, progress) {
      if (!hotspotEl || !cookieGroup) return;

      // Fade out hotspots as user scrolls past hero
      if (progress > 0.2) {
        hotspotEl.style.opacity = '0';
        hotspotEl.style.pointerEvents = 'none';
        return;
      }

      const worldPos = anchorVec3.clone();
      cookieGroup.localToWorld(worldPos);

      const projected = worldPos.clone().project(camera);

      if (projected.z > 1) {
        hotspotEl.style.opacity = '0';
        hotspotEl.style.pointerEvents = 'none';
        return;
      }

      hotspotEl.style.opacity = `${Math.max(0, 1 - progress * 5)}`;
      hotspotEl.style.pointerEvents = progress < 0.12 ? 'auto' : 'none';

      const screenX = ((projected.x + 1) / 2) * 100;
      const screenY = ((-projected.y + 1) / 2) * 100;

      hotspotEl.style.left = `${screenX}%`;
      hotspotEl.style.top = `${screenY}%`;
    }

    // Scrollytelling Scene Driver (Letters Scattering & Backdrop Morph)
    function updateScrollytelling(progress) {
      // 1. Scene 1 Letters: "Taste The Sky" — physics scatter explosion
      if (scatterChars && scatterChars.length > 0) {
        scatterChars.forEach((el, idx) => {
          const cfg = charScatterConfig[idx] || { dx: 0, dy: -250, rotZ: 0, rotX: 0, delay: 0 };
          const p = Math.max(0, Math.min(1, (progress - cfg.delay) / (0.42 - cfg.delay)));
          // Smooth power easing
          const ease = p * p * (3 - 2 * p);
          const curX = cfg.dx * ease;
          const curY = cfg.dy * ease;
          const curRotZ = cfg.rotZ * ease;
          const curRotX = cfg.rotX * ease;
          const curOpacity = Math.max(0, 1 - ease * 1.5);

          el.style.transform = `translate3d(${curX}px, ${curY}px, 0px) rotate(${curRotZ}deg) rotateX(${curRotX}deg)`;
          el.style.opacity = curOpacity;
        });
      } else if (scene1Text) {
        const s1Opacity = Math.max(0, 1 - progress * 3.5);
        const s1TranslateY = -progress * 220;
        scene1Text.style.opacity = s1Opacity;
        scene1Text.style.transform = `translateY(${s1TranslateY}px)`;
      }

      // 2. Hero bottom action bar — fades out smoothly on initial scroll
      if (heroActions) {
        const actOpacity = Math.max(0, 1 - progress * 4.5);
        heroActions.style.opacity = actOpacity;
        heroActions.style.pointerEvents = progress > 0.12 ? 'none' : 'auto';
      }

      if (heroHint) {
        heroHint.style.opacity = Math.max(0, 1 - progress * 6);
      }

      // 3. Scene 2 Typography: "The Difference" — rises from below into center
      const diffText = document.getElementById('difference-text');
      if (diffText) {
        if (progress < 0.32) {
          diffText.style.opacity = '0';
          diffText.style.transform = 'translateY(100px)';
        } else if (progress <= 0.75) {
          const s2Prog = (progress - 0.32) / 0.35;
          const s2Clamped = Math.max(0, Math.min(1, s2Prog));
          const s2Smooth = s2Clamped * (2 - s2Clamped); // ease-out
          const translateY = (1 - s2Smooth) * 100;
          diffText.style.opacity = s2Smooth;
          diffText.style.transform = `translateY(${translateY}px)`;
        } else {
          // Scrolling past hero stage into ingredients
          const exitProg = Math.min(1, (progress - 0.75) / 0.25);
          diffText.style.opacity = Math.max(0, 1 - exitProg * 1.6);
          diffText.style.transform = `translateY(${-exitProg * 60}px)`;
        }
      }

      // 4. Dual Backdrop Crossfade: Sky -> Meadow
      if (backdropSky && backdropMeadow) {
        const fadeProg = Math.max(0, Math.min(1, (progress - 0.22) / 0.45));
        backdropSky.style.opacity = 1 - fadeProg;
        backdropMeadow.style.opacity = fadeProg;
      }
    }

    // Animation Render Loop — butter-smooth with lerped scroll
    const clock = new THREE.Clock();

    function render3D() {
      requestAnimationFrame(render3D);
      const time = clock.getElapsedTime();

      // ── Smooth scroll interpolation (zero lag) ──
      scrollCurrent += (scrollTarget - scrollCurrent) * scrollLerpSpeed;

      // Calculate scroll progress relative to the hero track height
      const trackHeight = scrollyTrack ? scrollyTrack.offsetHeight : window.innerHeight * 2.7;
      const winH = window.innerHeight;
      const scrollProgress = Math.min(Math.max(scrollCurrent / (trackHeight - winH), 0), 1);

      // Total page progress for cookie positioning across all content sections
      const pageHeight = document.body.scrollHeight - winH;
      const pageProgress = pageHeight > 0 ? Math.min(scrollCurrent / pageHeight, 1) : 0;

      // ── Spring physics lerp for mouse parallax tilt ──
      mouse.x += (mouse.targetX - mouse.x) * 0.06;
      mouse.y += (mouse.targetY - mouse.y) * 0.06;

      const tiltX = baseRotX - mouse.y * 0.16;
      const tiltY = baseRotY + mouse.x * 0.22;
      const tiltZ = mouse.x * 0.04;

      // ── Cookie transform — scroll-driven Y-axis spin & multi-section positioning ──
      const gentleFloat = Math.sin(time * 1.3) * 0.12;
      const gentleSway = Math.cos(time * 0.9) * 0.03;

      // ── Continuous smooth scroll rotation & glide curve (Zero jerk, zero flip) ──
      const heroEnd = trackHeight - winH;
      let cookieX = 0;
      let cookieY = gentleFloat;
      let cookieZ = 0;
      let cookieScale = 1;
      let scrollRotY = 0;
      let scrollRotZ = 0;

      const targetX = window.innerWidth > 1024 ? 4.8 : (window.innerWidth > 640 ? 2.5 : 0);

      if (scrollCurrent <= heroEnd) {
        // INSIDE HERO STAGE:
        // 0.0 -> Front flat face (0 deg)
        // 0.45 -> Side profile edge (90 deg)
        // 1.0 -> Continuous smoothly into side profile (180 deg)
        scrollRotY = scrollProgress * Math.PI;
        scrollRotZ = Math.sin(scrollProgress * Math.PI) * 0.06;

        // Smoothly glide to the right in the final 30% of hero
        if (scrollProgress > 0.7) {
          const slideProgress = (scrollProgress - 0.7) / 0.3;
          const smoothSlide = slideProgress * slideProgress * (3 - 2 * slideProgress);
          cookieX = smoothSlide * targetX;
          cookieY = gentleFloat - smoothSlide * 0.6;
          cookieScale = 1.0 - smoothSlide * 0.22;
        }
      } else {
        // IN SUBSEQUENT CONTENT SECTIONS:
        // Continuous smooth rotation from PI onward (no jump, holds clean side profile)
        const restHeight = Math.max(1, pageHeight - heroEnd);
        const extraScroll = scrollCurrent - heroEnd;
        const contentProgress = Math.min(Math.max(extraScroll / restHeight, 0), 1);

        scrollRotY = Math.PI + contentProgress * (Math.PI * 1.2);
        scrollRotZ = 0.05;

        cookieX = targetX;
        cookieY = gentleFloat - 0.6;
        cookieScale = 0.78;
      }

      // Rotation is strictly scroll-driven (+ subtle mouse parallax gyro tilt)
      cookieGroup.position.set(cookieX, cookieY, cookieZ);
      cookieGroup.rotation.set(
        tiltX,
        tiltY + scrollRotY,
        tiltZ + scrollRotZ
      );
      cookieGroup.scale.setScalar(cookieScale);

      // ── Drive scrollytelling elements ──
      updateScrollytelling(scrollProgress);

      // ── Update projected 2D hotspot pins ──
      updateHotspotPosition(hotspotCacao, anchorCacao, scrollProgress);
      updateHotspotPosition(hotspotButter, anchorButter, scrollProgress);
      updateHotspotPosition(hotspotSalt, anchorSalt, scrollProgress);

      renderer.render(scene, camera);
    }

    render3D();
  }

  /* ==========================================================================
     3. INTERACTIVE FLAVOR COLLECTION (Section 3)
     Live Flavor Switching + Sensory Radar Bar Updates
     ========================================================================== */
  const flavorData = {
    classic: {
      tag: 'SIGNATURE FLAGSHIP',
      title: 'The Peak Classic',
      desc: 'Our timeless recipe. Crisp caramelized edges yielding to a tender, molten heart of 70% Ecuadorian chocolate chunks and crunchy bursts of sea salt.',
      crisp: 90,
      gooey: 95,
      bitter: 65,
      price: '$24 / 6-Pack',
      colorTint: 0xfff2e6
    },
    hazelnut: {
      tag: 'NUTTY & SMOKED',
      title: 'Smoked Hazelnut Gold',
      desc: 'Roasted IGP Piedmont hazelnuts browned in clarified butter, folded into dough infused with toasted maple and cold-pressed hazelnut praline.',
      crisp: 95,
      gooey: 85,
      bitter: 45,
      price: '$26 / 6-Pack',
      colorTint: 0xffe6cb
    },
    ember: {
      tag: 'INTENSE OBSIDIAN',
      title: 'Double Cacao Ember',
      desc: 'An homage to midnight campfires. 85% raw obsidian cacao dough studded with single-estate dark chips and dusted with fine Ethiopian espresso.',
      crisp: 85,
      gooey: 90,
      bitter: 88,
      price: '$26 / 6-Pack',
      colorTint: 0x9c7a68
    },
    pistachio: {
      tag: 'MEDITERRANEAN CLOUD',
      title: 'Pistachio Cloud',
      desc: 'Emerald Sicilian Bronte pistachios gently folded with white chocolate drops, wild orange blossom zest, and crushed cardamom pods.',
      crisp: 88,
      gooey: 92,
      bitter: 35,
      price: '$28 / 6-Pack',
      colorTint: 0xf5f7e6
    }
  };

  const flavorBtns = document.querySelectorAll('.flavor-card-btn');
  const stageFlavorTag = document.getElementById('stage-flavor-tag');
  const stageFlavorTitle = document.getElementById('stage-flavor-title');
  const stageFlavorDesc = document.getElementById('stage-flavor-desc');
  const meterCrisp = document.getElementById('meter-crisp');
  const meterGooey = document.getElementById('meter-gooey');
  const meterBitter = document.getElementById('meter-bitter');
  const stageCookieImg = document.getElementById('stage-cookie-img');
  const btnAddFlavor = document.getElementById('btn-add-flavor-to-cart');

  let activeFlavorKey = 'classic';

  flavorBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const flavorKey = btn.dataset.flavor;
      if (!flavorKey || !flavorData[flavorKey]) return;

      activeFlavorKey = flavorKey;
      playCrunchSound();

      flavorBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');

      const data = flavorData[flavorKey];
      if (stageFlavorTag) stageFlavorTag.textContent = data.tag;
      if (stageFlavorTitle) stageFlavorTitle.textContent = data.title;
      if (stageFlavorDesc) stageFlavorDesc.textContent = data.desc;
      if (meterCrisp) meterCrisp.style.width = `${data.crisp}%`;
      if (meterGooey) meterGooey.style.width = `${data.gooey}%`;
      if (meterBitter) meterBitter.style.width = `${data.bitter}%`;
      if (btnAddFlavor) btnAddFlavor.innerHTML = `<span>Add 6-Pack to Cart (${data.price.split(' ')[0]})</span><span class="btn-arrow">+</span>`;

      // Animate preview cookie image rotation
      if (stageCookieImg) {
        stageCookieImg.style.transform = 'scale(0.88) rotate(-15deg)';
        setTimeout(() => {
          stageCookieImg.style.transform = 'scale(1) rotate(0deg)';
        }, 200);
      }
    });
  });

  if (btnAddFlavor) {
    btnAddFlavor.addEventListener('click', () => {
      const data = flavorData[activeFlavorKey];
      const priceNum = parseInt(data.price.replace(/[^0-9]/g, ''), 10) || 24;
      addItemToCart(`${data.title} (6-Pack)`, priceNum);
    });
  }

  /* ==========================================================================
     4. E-COMMERCE CART STATE MACHINE & DRAWER
     ========================================================================== */
  const cartDrawer = document.getElementById('cart-drawer');
  const cartBackdrop = document.getElementById('cart-backdrop');
  const btnCloseCart = document.getElementById('btn-close-cart');
  const btnCartTrigger = document.getElementById('btn-cart-trigger');
  const cartItemsList = document.getElementById('cart-items-list');
  const cartCounter = document.getElementById('cart-counter');
  const cartSubtotal = document.getElementById('cart-subtotal');
  const cartShipping = document.getElementById('cart-shipping');
  const cartTotal = document.getElementById('cart-total');
  const shippingFill = document.getElementById('shipping-fill');
  const shippingThresholdText = document.getElementById('shipping-threshold-text');
  const btnCheckout = document.getElementById('btn-checkout');
  const btnHeroOrder = document.getElementById('btn-hero-order');

  let cart = [];
  let appliedDiscount = 0;

  function openCart() {
    if (!cartDrawer) return;
    cartDrawer.classList.add('open');
    cartDrawer.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';
    playTone(550, 'sine', 0.15, 0.05);
  }

  function closeCart() {
    if (!cartDrawer) return;
    cartDrawer.classList.remove('open');
    cartDrawer.setAttribute('aria-hidden', 'true');
    document.body.style.overflow = '';
  }

  if (btnCartTrigger) btnCartTrigger.addEventListener('click', openCart);
  if (btnCloseCart) btnCloseCart.addEventListener('click', closeCart);
  if (cartBackdrop) cartBackdrop.addEventListener('click', closeCart);

  if (btnHeroOrder) {
    btnHeroOrder.addEventListener('click', () => {
      addItemToCart('The Summit Dozen (12-Pack)', 42);
      openCart();
    });
  }

  // Hook up tasting box buttons
  const boxOrderBtns = document.querySelectorAll('.btn-box-order');
  boxOrderBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const boxName = btn.dataset.box || 'Artisanal Tasting Box';
      const boxPrice = parseFloat(btn.dataset.price) || 24;
      addItemToCart(boxName, boxPrice);
      openCart();
    });
  });

  function addItemToCart(name, price) {
    const existing = cart.find(item => item.name === name);
    if (existing) {
      existing.quantity += 1;
    } else {
      cart.push({
        id: Date.now() + Math.random(),
        name: name,
        price: price,
        quantity: 1
      });
    }

    playCartAddChime();
    showToast(`Added "${name}" to fresh batch!`);
    updateCartUI();
  }

  function updateCartUI() {
    // Total count
    const totalCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    if (cartCounter) cartCounter.textContent = totalCount;

    // Render items
    if (!cartItemsList) return;

    if (cart.length === 0) {
      cartItemsList.innerHTML = `
        <div class="cart-empty-state">
          <span class="empty-icon">🍪</span>
          <p class="empty-msg">Your cookie box is empty.</p>
          <button type="button" class="btn-wild-secondary btn-shop-now" onclick="document.getElementById('cart-drawer').classList.remove('open')">Browse Fresh Cookies</button>
        </div>
      `;
    } else {
      cartItemsList.innerHTML = cart.map((item) => `
        <div class="cart-item-row" data-id="${item.id}">
          <img src="assets/images/cookie_texture.jpg" alt="${item.name}" class="cart-item-img">
          <div class="cart-item-details">
            <h4 class="cart-item-name">${item.name}</h4>
            <span class="cart-item-price">$${(item.price * item.quantity).toFixed(2)}</span>
          </div>
          <div class="qty-control">
            <button type="button" class="btn-qty btn-minus" data-id="${item.id}" aria-label="Decrease quantity">-</button>
            <span class="qty-val">${item.quantity}</span>
            <button type="button" class="btn-qty btn-plus" data-id="${item.id}" aria-label="Increase quantity">+</button>
          </div>
        </div>
      `).join('');

      // Add event listeners to qty buttons
      cartItemsList.querySelectorAll('.btn-plus').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = parseFloat(btn.dataset.id);
          const itm = cart.find(i => i.id === id);
          if (itm) {
            itm.quantity += 1;
            playTone(600, 'sine', 0.1, 0.04);
            updateCartUI();
          }
        });
      });

      cartItemsList.querySelectorAll('.btn-minus').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = parseFloat(btn.dataset.id);
          const itmIndex = cart.findIndex(i => i.id === id);
          if (itmIndex !== -1) {
            cart[itmIndex].quantity -= 1;
            playTone(450, 'sine', 0.1, 0.04);
            if (cart[itmIndex].quantity <= 0) {
              cart.splice(itmIndex, 1);
            }
            updateCartUI();
          }
        });
      });
    }

    // Totals calculation
    const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0);
    const freeShippingTarget = 42;
    const isFreeShipping = subtotal >= freeShippingTarget || subtotal === 0;
    const shippingCost = isFreeShipping ? 0 : 7.00;
    const discountAmount = subtotal * appliedDiscount;
    const total = Math.max(0, subtotal - discountAmount + (subtotal > 0 ? shippingCost : 0));

    if (cartSubtotal) cartSubtotal.textContent = `$${subtotal.toFixed(2)}`;
    if (cartShipping) cartShipping.textContent = isFreeShipping ? 'FREE' : `$${shippingCost.toFixed(2)}`;
    if (cartTotal) cartTotal.textContent = `$${total.toFixed(2)}`;

    // Shipping Progress Bar
    if (shippingFill && shippingThresholdText) {
      if (subtotal >= freeShippingTarget) {
        shippingFill.style.width = '100%';
        shippingThresholdText.textContent = '🎉 Unlocked Free 2-Day Express Shipping!';
      } else {
        const pct = Math.min(100, Math.round((subtotal / freeShippingTarget) * 100));
        shippingFill.style.width = `${pct}%`;
        const diff = (freeShippingTarget - subtotal).toFixed(2);
        shippingThresholdText.textContent = `Add $${diff} more for Free Express Shipping`;
      }
    }
  }

  // Promo Code Support
  const btnApplyPromo = document.getElementById('btn-apply-promo');
  const inputPromo = document.getElementById('input-promo');

  if (btnApplyPromo && inputPromo) {
    btnApplyPromo.addEventListener('click', () => {
      const code = inputPromo.value.trim().toUpperCase();
      if (code === 'SKY' || code === 'WILD') {
        appliedDiscount = 0.15; // 15% off
        playCartAddChime();
        showToast('Code "SKY" applied: 15% VIP Discount!');
        btnApplyPromo.textContent = '✓ 15% OFF';
        btnApplyPromo.style.background = 'var(--wild-moss)';
        updateCartUI();
      } else {
        showToast('Invalid code. Try "SKY" for 15% off!');
        playTone(300, 'sawtooth', 0.2, 0.05);
      }
    });
  }

  // Checkout Button
  if (btnCheckout) {
    btnCheckout.addEventListener('click', () => {
      if (cart.length === 0) {
        showToast('Your box is empty! Add cookies first.');
        playTone(350, 'sawtooth', 0.2, 0.05);
        return;
      }

      btnCheckout.disabled = true;
      btnCheckout.innerHTML = '<span>Reserving Oven Slot...</span>';

      setTimeout(() => {
        playCartAddChime();
        showToast('✓ Batch confirmed! Your delivery is scheduled for tomorrow.');
        btnCheckout.innerHTML = '<span>✓ Batch Reserved!</span>';
        btnCheckout.style.background = 'var(--wild-moss)';

        setTimeout(() => {
          cart = [];
          updateCartUI();
          closeCart();
          btnCheckout.disabled = false;
          btnCheckout.innerHTML = '<span>Proceed to Secure Checkout</span><span class="btn-arrow">→</span>';
          btnCheckout.style.background = '';
        }, 2200);
      }, 1000);
    });
  }

  // Toast System
  const toastEl = document.getElementById('toast-notify');
  const toastText = document.getElementById('toast-text');
  let toastTimer = null;

  function showToast(message) {
    if (!toastEl || !toastText) return;
    toastText.textContent = message;
    toastEl.classList.add('show');

    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 3200);
  }

  // Newsletter Form
  const newsletterForm = document.getElementById('newsletter-form');
  const newsStatus = document.getElementById('news-status');
  if (newsletterForm) {
    newsletterForm.addEventListener('submit', (e) => {
      e.preventDefault();
      playCartAddChime();
      if (newsStatus) {
        newsStatus.textContent = '✓ You\'re on the secret batch drop list!';
      }
      newsletterForm.reset();
    });
  }

});
