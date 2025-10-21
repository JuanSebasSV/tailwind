// main.js
// Maneja:
// - navegación entre practiceX.html con burst overlay
// - canvas overlay (2D) para ráfaga frontal tipo "energía digital"
// - fondo 3D (Three.js) que persiste sutilmente y decae (tipo atmósfera)
// - utiliza sessionStorage para pasar intensidad entre páginas

(function () {
  // CONFIG
  const NAV_DELAY = 1800; // tiempo antes de navegar (ms) - efecto intenso ~1.8-2s
  const BURST_PARTICLES = 160;
  const BG_PARTICLES = 1200;
  const BG_DECAY_MS = 4000; // tiempo en el que el fondo se calma
  const THREE_CDN = 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r134/three.min.js';

  // load three if not present
  function loadThree(cb) {
    if (window.THREE) return cb();
    const s = document.createElement('script');
    s.src = THREE_CDN;
    s.onload = cb;
    document.head.appendChild(s);
  }

  // helpers
  function getCurrentPage() {
    const m = window.location.pathname.match(/practice(\d+)\.html$/);
    return m ? parseInt(m[1], 10) : 1;
  }

  // populate select (only once per page)
  function populateSelect() {
    const sel = document.getElementById('exerciseSelect');
    if (!sel) return;
    if (sel.options.length >= 10) return;
    for (let i = 1; i <= 10; i++) {
      const o = document.createElement('option');
      o.value = i;
      o.textContent = `Ejercicio ${i}`;
      sel.appendChild(o);
    }
    sel.value = getCurrentPage();
  }

  // Overlay burst (front) - canvas2D
  function playBurstOverlay(colorPalette = ['#00f0ff', '#9f5cff', '#ff2ec7', '#2effb4', '#ffffff']) {
    const cvs = document.createElement('canvas');
    cvs.id = 'burstOverlay';
    cvs.style.position = 'fixed';
    cvs.style.left = '0';
    cvs.style.top = '0';
    cvs.style.width = '100%';
    cvs.style.height = '100%';
    cvs.style.zIndex = '9999';
    cvs.style.pointerEvents = 'none';
    document.body.appendChild(cvs);

    const ctx = cvs.getContext('2d');
    function resize() {
      cvs.width = innerWidth * devicePixelRatio;
      cvs.height = innerHeight * devicePixelRatio;
      cvs.style.width = innerWidth + 'px';
      cvs.style.height = innerHeight + 'px';
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize);

    const cx = innerWidth / 2;
    const cy = innerHeight / 2;
    // particle objects
    const parts = [];
    for (let i = 0; i < BURST_PARTICLES; i++) {
      const ang = Math.random() * Math.PI * 2;
      const speed = 2 + Math.random() * 10;
      const size = 0.6 + Math.random() * 3.2;
      const col = colorPalette[Math.floor(Math.random() * colorPalette.length)];
      parts.push({
        x: cx,
        y: cy,
        vx: Math.cos(ang) * speed * (0.8 + Math.random() * 0.8),
        vy: Math.sin(ang) * speed * (0.8 + Math.random() * 0.8) - (Math.random() * 0.6),
        size,
        life: 1,
        decay: 0.01 + Math.random() * 0.02,
        col
      });
    }

    let t = 0;
    function frame() {
      t++;
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      // subtle vignette
      ctx.fillStyle = 'rgba(0,0,0,0.08)';
      ctx.fillRect(0, 0, innerWidth, innerHeight);

      parts.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.985; p.vy *= 0.99;
        p.life -= p.decay;
        const a = Math.max(0, p.life);
        // glow
        ctx.globalAlpha = a * 0.9;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, Math.max(8, p.size * 5));
        g.addColorStop(0, p.col);
        g.addColorStop(0.25, p.col + '88');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(6, p.size * 4), 0, Math.PI * 2);
        ctx.fill();

        // small sharp core
        ctx.globalAlpha = a;
        ctx.fillStyle = p.col;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      });

      ctx.globalAlpha = 1;
      if (t < 140) {
        requestAnimationFrame(frame);
      } else {
        // fade out overlay slowly
        let fadeT = 0;
        function fade() {
          fadeT++;
          ctx.fillStyle = `rgba(0,0,0,${0.02})`;
          ctx.fillRect(0, 0, innerWidth, innerHeight);
          if (fadeT < 40) requestAnimationFrame(fade);
          else {
            window.removeEventListener('resize', resize);
            document.body.removeChild(cvs);
          }
        }
        requestAnimationFrame(fade);
      }
    }
    frame();
  }

  // Background 3D field using Three.js
  function createBackground3D(initialIntensity = 1.0) {
    // create container canvas that sits behind content (z-index low)
    let container = document.getElementById('bg3d');
    if (!container) {
      container = document.createElement('div');
      container.id = 'bg3d';
      container.style.position = 'fixed';
      container.style.left = '0';
      container.style.top = '0';
      container.style.width = '100%';
      container.style.height = '100%';
      container.style.zIndex = '10'; // behind main content; main content z-index should be 20
      container.style.pointerEvents = 'none';
      document.body.appendChild(container);
    }

    loadThree(() => {
      const THREE = window.THREE;
      // scene setup
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
      camera.position.z = 400;

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(window.devicePixelRatio || 1);
      renderer.setSize(window.innerWidth, window.innerHeight);
      renderer.domElement.style.display = 'block';
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      // particles (points)
      const geom = new THREE.BufferGeometry();
      const positions = new Float32Array(BG_PARTICLES * 3);
      const colors = new Float32Array(BG_PARTICLES * 3);
      const sizes = new Float32Array(BG_PARTICLES);
      const color = new THREE.Color();
      for (let i = 0; i < BG_PARTICLES; i++) {
        const i3 = i * 3;
        const r = (Math.random() - 0.5) * 1600;
        const y = (Math.random() - 0.5) * 900;
        const z = (Math.random() - 0.5) * 1200;
        positions[i3 + 0] = r;
        positions[i3 + 1] = y;
        positions[i3 + 2] = z;

        // multicolor palette
        const pal = [
          new THREE.Color(0x00f0ff),
          new THREE.Color(0x9f5cff),
          new THREE.Color(0xff2ec7),
          new THREE.Color(0x2effb4),
          new THREE.Color(0xffffff)
        ];
        const c = pal[Math.floor(Math.random() * pal.length)];
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;

        sizes[i] = 1 + Math.random() * 4;
      }

      geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geom.setAttribute('customColor', new THREE.BufferAttribute(colors, 3));
      geom.setAttribute('size', new THREE.BufferAttribute(sizes, 1));

      // Points material - using built-in PointsMaterial with size attenuation
      const material = new THREE.PointsMaterial({
        vertexColors: true,
        size: 6,
        transparent: true,
        opacity: Math.min(0.9, 0.5 + initialIntensity * 0.6),
        depthWrite: false,
        blending: THREE.AdditiveBlending
      });

      const particles = new THREE.Points(geom, material);
      scene.add(particles);

      // subtle fog-like background plane (very faint)
      const bgMat = new THREE.MeshBasicMaterial({ color: 0x05060a, transparent: true, opacity: 0.0 });
      const bgGeo = new THREE.PlaneGeometry(3000, 3000);
      const bgPlane = new THREE.Mesh(bgGeo, bgMat);
      bgPlane.position.z = -600;
      scene.add(bgPlane);

      let time = 0;
      function animate() {
        time += 0.006;
        // rotate camera slowly for parallax
        camera.position.x = Math.sin(time * 0.2) * 40;
        camera.position.y = Math.cos(time * 0.12) * 18;
        camera.lookAt(scene.position);

        // wobble particles
        const posAttr = geom.attributes.position;
        for (let i = 0; i < BG_PARTICLES; i++) {
          const i3 = i * 3;
          posAttr.array[i3 + 2] += Math.sin(time + i) * 0.02; // slow z wobble
        }
        posAttr.needsUpdate = true;

        renderer.render(scene, camera);
        requestAnimationFrame(animate);
      }
      animate();

      // fade intensity down over BG_DECAY_MS
      const start = performance.now();
      (function decay() {
        const now = performance.now();
        const elapsed = now - start;
        const t = Math.min(1, elapsed / BG_DECAY_MS);
        material.opacity = Math.max(0.12, (1 - t) * (0.5 + initialIntensity * 0.6));
        bgMat.opacity = 0.001 + t * 0.02;
        if (t < 1) requestAnimationFrame(decay);
      })();

      // handle resize
      function onResize() {
        camera.aspect = innerWidth / innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(innerWidth, innerHeight);
      }
      window.addEventListener('resize', onResize);

      // clean up if needed (not invoked here) - left for GC on SPA
    });
  }

  // NAVIGATION helper that triggers overlay & background behavior
  function navigateTo(pageNum) {
    if (pageNum < 1 || pageNum > 10) return;
    // set sessionStorage intensity flag so new page initializes with stronger background
    const seed = {
      intensity: 1.0,
      ts: Date.now()
    };
    try {
      sessionStorage.setItem('particleTransition_seed', JSON.stringify(seed));
    } catch (e) { /* ignore */ }

    // play front burst immediately
    playBurstOverlay();

    // then delay and navigate
    setTimeout(() => {
      window.location.href = `practice${pageNum}.html`;
    }, NAV_DELAY);
  }

  // attach nav handlers
  function attachNavs() {
    const prev = document.getElementById('prevBtn');
    const next = document.getElementById('nextBtn');
    const sel = document.getElementById('exerciseSelect');
    const cur = getCurrentPage();

    if (prev) prev.addEventListener('click', (e) => {
      e.preventDefault();
      const target = cur === 1 ? 10 : cur - 1;
      navigateTo(target);
    });
    if (next) next.addEventListener('click', (e) => {
      e.preventDefault();
      const target = cur === 10 ? 1 : cur + 1;
      navigateTo(target);
    });
    if (sel) {
      sel.addEventListener('change', (e) => {
        const p = parseInt(e.target.value, 10);
        if (p === cur) return;
        navigateTo(p);
      });
    }
  }

  // on load: init select, attach navs, check sessionStorage and create bg 3D
  document.addEventListener('DOMContentLoaded', () => {
    populateSelect();
    attachNavs();

    // make sure main content sits above background
    const main = document.getElementById('content');
    if (main) main.style.zIndex = 20;

    // if there's a seed from previous navigation, start intense bg then decay
    let seed = null;
    try {
      seed = JSON.parse(sessionStorage.getItem('particleTransition_seed'));
    } catch (e) { seed = null; }
    // remove seed so it doesn't repeat
    sessionStorage.removeItem('particleTransition_seed');

    const intensity = seed && seed.intensity ? seed.intensity : 0.45;

    // create background 3D with that intensity
    createBackground3D(intensity);
  });
})();
