(() => {
    'use strict';

    const root = document.documentElement;
    if (root.dataset.december !== 'on') return;

    const prefersReducedMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    const isCoarsePointer = () => Boolean(
        window.matchMedia && window.matchMedia('(pointer: coarse)').matches
    );

    /* ======================================================================
       Canvas fijo de fuegos artificiales (sin bloquear clics ni scroll)
       ====================================================================== */
    const canvas = document.createElement('canvas');
    canvas.id = 'newyearFireworksCanvas';
    canvas.className = 'newyear-fireworks-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.appendChild(canvas);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    /* Referencias opcionales de la barra de Año Nuevo */
    const launchBtn = document.getElementById('launchFireworksBtn');
    const toggleBtn = document.getElementById('toggleFireworksBtn');
    const cdBox = document.getElementById('newyearCountdownBox');
    const cdHeading = document.getElementById('newyearBannerTitle');
    const cdLabel = document.getElementById('newyearCountdownLabel');
    const cdCelebration = document.getElementById('newyearCelebrationMsg');
    const cdDays = document.getElementById('nyDays');
    const cdHours = document.getElementById('nyHours');
    const cdMins = document.getElementById('nyMins');
    const cdSecs = document.getElementById('nySecs');
    const heroEl = document.querySelector('.hero');

    /* ======================================================================
       Estado y presupuesto adaptable (PC, Tablet, iPhone, Android)
       ====================================================================== */
    let canvasW = 0;
    let canvasH = 0;
    let deviceTier = 'desktop'; // 'desktop' | 'tablet' | 'phone'
    let fireworksEnabled = !prefersReducedMotion;
    let nextAutoLaunch = 0.7;
    let midnightCelebrated = false;

    const rockets = [];
    const sparks = [];
    const flashes = [];

    // Paletas multicolores vibrantes de Año Nuevo (Modo Oscuro y Modo Claro)
    const PALETTES_DARK = [
        ['#ff2e63', '#ff9f1c', '#ffe600', '#00f59b', '#00d9ff', '#a855f7'], // Arcoíris total
        ['#ff2e93', '#00f0ff', '#a3e635', '#ff9100'],                       // Neón tropical
        ['#ef4444', '#22c55e', '#facc15', '#38bdf8', '#e879f9'],            // Fiesta carnaval
        ['#a855f7', '#22d3ee', '#fb7185', '#34d399'],                       // Aurora cósmica
        ['#ff4d6d', '#fb923c', '#f472b6', '#fde047'],                       // Atardecer fuego
        ['#3b82f6', '#06b6d4', '#10b981', '#c084fc'],                       // Zafiro y esmeralda
        ['#f43f5e', '#fbbf24', '#d946ef', '#38bdf8'],                       // Rubí, magenta y cian
        ['#fde047', '#38bdf8', '#f472b6', '#4ade80']                        // Gala multicolor
    ];

    const PALETTES_LIGHT = [
        ['#e11d48', '#ea580c', '#eab308', '#16a34a', '#0284c7', '#9333ea'], // Arcoíris intenso
        ['#db2777', '#0891b2', '#65a30d', '#ea580c'],                       // Neón tropical
        ['#dc2626', '#059669', '#d97706', '#2563eb', '#c026d3'],            // Fiesta carnaval
        ['#7c3aed', '#0284c7', '#e11d48', '#10b981'],                       // Aurora cósmica
        ['#dc2626', '#f97316', '#db2777', '#ca8a04'],                       // Atardecer fuego
        ['#1d4ed8', '#0891b2', '#15803d', '#9333ea'],                       // Zafiro y esmeralda
        ['#be123c', '#d97706', '#a21caf', '#0284c7'],                       // Rubí, magenta y azul
        ['#ca8a04', '#0284c7', '#db2777', '#16a34a']                        // Gala multicolor
    ];

    const RAINBOW_DARK = ['#ff2a5f', '#ff7b00', '#ffe600', '#00e676', '#00e5ff', '#3b82f6', '#a855f7', '#ff2cd6'];
    const RAINBOW_LIGHT = ['#dc2626', '#ea580c', '#eab308', '#16a34a', '#0891b2', '#2563eb', '#7c3aed', '#db2777'];

    const SHELL_TYPES = ['rainbow', 'chrysanthemum', 'willow', 'ring', 'double', 'glitter'];
    let lastPaletteIdx = -1;

    function resize() {
        canvasW = Math.max(240, window.innerWidth);
        canvasH = Math.max(240, window.innerHeight);

        if (canvasW <= 640 || (isCoarsePointer() && canvasW <= 768)) {
            deviceTier = 'phone';
        } else if (canvasW <= 1024) {
            deviceTier = 'tablet';
        } else {
            deviceTier = 'desktop';
        }

        const maxDpr = deviceTier === 'phone' ? 1.25 : 1.5;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        canvas.width = Math.round(canvasW * dpr);
        canvas.height = Math.round(canvasH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function getMaxSparks() {
        if (deviceTier === 'phone') return 170;
        if (deviceTier === 'tablet') return 270;
        return 420;
    }

    function getBurstCount(base) {
        if (deviceTier === 'phone') return Math.round(base * 0.52);
        if (deviceTier === 'tablet') return Math.round(base * 0.74);
        return base;
    }

    function pickPalette() {
        const isDark = root.dataset.theme === 'dark';
        const list = isDark ? PALETTES_DARK : PALETTES_LIGHT;
        let idx = Math.floor(Math.random() * list.length);
        if (idx === lastPaletteIdx) {
            idx = (idx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length;
        }
        lastPaletteIdx = idx;
        return list[idx];
    }

    /* ======================================================================
       Lanzamiento y explosión de cohetes (5 tipos de fuegos artificiales)
       ====================================================================== */
    function launchRocket(targetX, targetY, forcedType) {
        if (rockets.length >= (deviceTier === 'phone' ? 6 : 12)) return;

        const tx = typeof targetX === 'number'
            ? Math.max(canvasW * 0.08, Math.min(canvasW * 0.92, targetX))
            : canvasW * (0.12 + Math.random() * 0.76);
        const ty = typeof targetY === 'number'
            ? Math.max(canvasH * 0.1, Math.min(canvasH * 0.52, targetY))
            : canvasH * (0.12 + Math.random() * 0.34);

        const startX = tx + (Math.random() - 0.5) * Math.min(140, canvasW * 0.24);
        const startY = canvasH + 8;
        const flightTime = 0.58 + Math.random() * 0.34;
        const gravity = 290;

        // Velocidad inicial exacta para alcanzar (tx, ty) en flightTime segundos bajo gravedad
        const vx = (tx - startX) / flightTime;
        const vy = (ty - startY - 0.5 * gravity * flightTime * flightTime) / flightTime;

        const palette = pickPalette();
        const type = forcedType || SHELL_TYPES[Math.floor(Math.random() * SHELL_TYPES.length)];

        rockets.push({
            x: startX,
            y: startY,
            vx,
            vy,
            gravity,
            age: 0,
            flightTime,
            color: palette[0],
            palette,
            type,
            trail: []
        });
    }

    function explodeRocket(r) {
        const isDark = root.dataset.theme === 'dark';
        const scale = deviceTier === 'phone' ? 0.76 : (deviceTier === 'tablet' ? 0.88 : 1);

        // Destello suave de detonación
        flashes.push({
            x: r.x,
            y: r.y,
            radius: (46 + Math.random() * 24) * scale,
            alpha: isDark ? 0.45 : 0.3,
            color: r.palette[0]
        });

        const addSpark = (vx, vy, color, opts) => {
            sparks.push({
                x: r.x,
                y: r.y,
                px: r.x,
                py: r.y,
                vx,
                vy,
                color,
                color2: opts.color2 || null,
                size: (opts.size || 2.3) * scale,
                drag: opts.drag || 0.965,
                gravity: opts.gravity || 92,
                alpha: 1,
                decay: opts.decay || (0.66 + Math.random() * 0.32),
                twinkle: Boolean(opts.twinkle),
                phase: Math.random() * Math.PI * 2
            });
        };

        if (r.type === 'rainbow') {
            // Explosión arcoíris 360° con todos los colores del espectro
            const spectrum = isDark ? RAINBOW_DARK : RAINBOW_LIGHT;
            const count = getBurstCount(64);
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.1;
                const speed = (95 + Math.random() * 105) * scale;
                const specIdx = Math.floor((i / count) * spectrum.length) % spectrum.length;
                const color = spectrum[specIdx];
                const color2 = spectrum[(specIdx + 3) % spectrum.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    color2,
                    size: 2.6,
                    drag: 0.963,
                    gravity: 94,
                    decay: 0.56 + Math.random() * 0.25,
                    twinkle: i % 3 === 0
                });
            }
        } else if (r.type === 'willow') {
            // Sauce multicolor con largas estelas brillantes que cambian de color al caer
            const count = getBurstCount(56);
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
                const speed = (65 + Math.random() * 145) * scale;
                const color = r.palette[i % r.palette.length];
                const color2 = r.palette[(i + 2) % r.palette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    color2,
                    size: 2.5,
                    drag: 0.955,
                    gravity: 132,
                    decay: 0.48 + Math.random() * 0.24,
                    twinkle: true
                });
            }
        } else if (r.type === 'ring') {
            // Anillo festivo multicolor con núcleo interior contrastante
            const ringCount = getBurstCount(44);
            const ringSpeed = (140 + Math.random() * 35) * scale;
            for (let i = 0; i < ringCount; i++) {
                const angle = (Math.PI * 2 * i) / ringCount;
                const jitter = 0.94 + Math.random() * 0.12;
                const color = r.palette[Math.floor((i / ringCount) * r.palette.length) % r.palette.length];
                const color2 = r.palette[(i + 1) % r.palette.length];
                addSpark(Math.cos(angle) * ringSpeed * jitter, Math.sin(angle) * ringSpeed * jitter, color, {
                    color2,
                    size: 2.7,
                    drag: 0.96,
                    gravity: 78,
                    decay: 0.62 + Math.random() * 0.22
                });
            }
            const coreCount = getBurstCount(18);
            for (let i = 0; i < coreCount; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (30 + Math.random() * 58) * scale;
                const coreColor = r.palette[(i + 2) % r.palette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, coreColor, {
                    size: 2.2,
                    drag: 0.95,
                    gravity: 85,
                    decay: 0.76 + Math.random() * 0.25,
                    twinkle: true
                });
            }
        } else if (r.type === 'double') {
            // Doble explosión multicolor: corona exterior + estrella interior contrastante
            const outer = getBurstCount(46);
            for (let i = 0; i < outer; i++) {
                const angle = (Math.PI * 2 * i) / outer + (Math.random() - 0.5) * 0.12;
                const speed = (135 + Math.random() * 55) * scale;
                const color = r.palette[i % r.palette.length];
                const color2 = r.palette[(i + 1) % r.palette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    color2,
                    size: 2.6,
                    drag: 0.962,
                    gravity: 95,
                    decay: 0.6 + Math.random() * 0.24
                });
            }
            const inner = getBurstCount(26);
            const innerPalette = isDark ? RAINBOW_DARK : RAINBOW_LIGHT;
            const offset = Math.floor(Math.random() * innerPalette.length);
            for (let i = 0; i < inner; i++) {
                const angle = (Math.PI * 2 * i) / inner + (Math.random() - 0.5) * 0.2;
                const speed = (55 + Math.random() * 50) * scale;
                const color = innerPalette[(i + offset) % innerPalette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    size: 2.3,
                    drag: 0.958,
                    gravity: 82,
                    decay: 0.7 + Math.random() * 0.24,
                    twinkle: true
                });
            }
        } else if (r.type === 'glitter') {
            // Estallido centelleante multicolor con chispas intermitentes
            const count = getBurstCount(58);
            for (let i = 0; i < count; i++) {
                const angle = Math.random() * Math.PI * 2;
                const speed = (45 + Math.random() * 155) * scale;
                const color = r.palette[i % r.palette.length];
                const color2 = r.palette[(i + 2) % r.palette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    color2,
                    size: 2.5,
                    drag: 0.952,
                    gravity: 100,
                    decay: 0.54 + Math.random() * 0.28,
                    twinkle: true
                });
            }
        } else {
            // Crisantemo multicolor de Año Nuevo con puntas que cambian de color
            const count = getBurstCount(60);
            for (let i = 0; i < count; i++) {
                const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
                const speed = (80 + Math.random() * 115) * scale;
                const color = r.palette[i % r.palette.length];
                const color2 = r.palette[(i + 1) % r.palette.length];
                addSpark(Math.cos(angle) * speed, Math.sin(angle) * speed, color, {
                    color2,
                    size: 2.6,
                    drag: 0.964,
                    gravity: 98,
                    decay: 0.58 + Math.random() * 0.26,
                    twinkle: i % 3 === 0
                });
            }
        }

        const cap = getMaxSparks();
        if (sparks.length > cap) {
            sparks.splice(0, sparks.length - cap);
        }
    }

    function launchSalvo(count) {
        const total = Math.max(2, count);
        for (let i = 0; i < total; i++) {
            const delay = i * 210 + Math.random() * 110;
            window.setTimeout(() => {
                if (document.hidden) return;
                const spread = total > 1 ? (0.14 + (i / (total - 1)) * 0.72) : 0.5;
                const jitter = (Math.random() - 0.5) * 0.1;
                const tx = canvasW * Math.max(0.1, Math.min(0.9, spread + jitter));
                const ty = canvasH * (0.14 + Math.random() * 0.28);
                launchRocket(tx, ty);
            }, delay);
        }
    }

    /* ======================================================================
       Actualización física y renderizado
       ====================================================================== */
    function update(dt) {
        // Lanzamiento automático periódico
        if (fireworksEnabled) {
            nextAutoLaunch -= dt;
            if (nextAutoLaunch <= 0) {
                launchRocket();
                if (deviceTier === 'desktop' && Math.random() < 0.32) {
                    window.setTimeout(() => {
                        if (fireworksEnabled && !document.hidden) launchRocket();
                    }, 260);
                }
                nextAutoLaunch = deviceTier === 'phone'
                    ? (3.1 + Math.random() * 2.1)
                    : (2.2 + Math.random() * 2.0);
            }
        }

        // Actualizar cohetes ascendentes
        for (let i = rockets.length - 1; i >= 0; i--) {
            const r = rockets[i];
            r.trail.push({ x: r.x, y: r.y });
            if (r.trail.length > 8) r.trail.shift();

            r.age += dt;
            r.x += r.vx * dt;
            r.y += r.vy * dt;
            r.vy += r.gravity * dt;

            // Pequeñas chispas de color desprendidas del cohete
            if (Math.random() < (deviceTier === 'phone' ? 0.35 : 0.55) && sparks.length < getMaxSparks()) {
                sparks.push({
                    x: r.x,
                    y: r.y,
                    px: r.x,
                    py: r.y,
                    vx: (Math.random() - 0.5) * 28,
                    vy: 25 + Math.random() * 35,
                    color: r.palette[Math.floor(Math.random() * r.palette.length)],
                    color2: null,
                    size: 1.5,
                    drag: 0.94,
                    gravity: 90,
                    alpha: 0.8,
                    decay: 2.2,
                    twinkle: false,
                    phase: 0
                });
            }

            if (r.age >= r.flightTime || r.vy >= -15) {
                explodeRocket(r);
                rockets.splice(i, 1);
            }
        }

        // Actualizar chispas de explosión
        const dragStep = dt * 60;
        for (let i = sparks.length - 1; i >= 0; i--) {
            const s = sparks[i];
            s.px = s.x;
            s.py = s.y;
            const factor = Math.pow(s.drag, dragStep);
            s.vx *= factor;
            s.vy = s.vy * factor + s.gravity * dt;
            s.x += s.vx * dt;
            s.y += s.vy * dt;
            s.phase += dt * 24;
            s.alpha -= s.decay * dt;

            if (s.alpha <= 0 || s.y > canvasH + 20) {
                sparks.splice(i, 1);
            }
        }

        // Actualizar destellos de detonación
        for (let i = flashes.length - 1; i >= 0; i--) {
            const f = flashes[i];
            f.alpha -= dt * 2.1;
            f.radius += dt * 60;
            if (f.alpha <= 0) {
                flashes.splice(i, 1);
            }
        }
    }

    function draw() {
        ctx.clearRect(0, 0, canvasW, canvasH);
        if (!rockets.length && !sparks.length && !flashes.length) return;

        const isDark = root.dataset.theme === 'dark';

        // Destellos suaves en el punto de explosión
        for (let i = 0; i < flashes.length; i++) {
            const f = flashes[i];
            const grad = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius);
            grad.addColorStop(0, f.color);
            grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.save();
            ctx.globalAlpha = Math.max(0, f.alpha);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Estelas de cohetes ascendentes con su propio color vibrante
        ctx.lineCap = 'round';
        for (let i = 0; i < rockets.length; i++) {
            const r = rockets[i];
            if (r.trail.length > 1) {
                ctx.save();
                ctx.globalAlpha = 0.88;
                ctx.beginPath();
                ctx.moveTo(r.trail[0].x, r.trail[0].y);
                for (let j = 1; j < r.trail.length; j++) {
                    ctx.lineTo(r.trail[j].x, r.trail[j].y);
                }
                ctx.lineTo(r.x, r.y);
                ctx.strokeStyle = r.color;
                ctx.lineWidth = 2.6;
                ctx.stroke();
                ctx.restore();
            }

            ctx.fillStyle = r.color;
            ctx.beginPath();
            ctx.arc(r.x, r.y, 3.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(r.x, r.y, 1.5, 0, Math.PI * 2);
            ctx.fill();
        }

        // Chispas multicolores con resplandor luminoso (cambio de color al caer)
        for (let i = 0; i < sparks.length; i++) {
            const s = sparks[i];
            let alpha = Math.max(0, s.alpha);
            if (s.twinkle && alpha < 0.7) {
                alpha *= 0.45 + 0.55 * Math.abs(Math.sin(s.phase));
            }
            if (alpha <= 0.02) continue;

            const activeColor = (s.color2 && s.alpha < 0.45) ? s.color2 : s.color;

            ctx.save();
            ctx.globalAlpha = alpha;

            // Resplandor coloreado + contraste suave en modo claro
            if (!isDark && s.size >= 1.8) {
                ctx.strokeStyle = 'rgba(15, 23, 42, 0.2)';
                ctx.lineWidth = s.size + 2.2;
                ctx.beginPath();
                ctx.moveTo(s.px, s.py);
                ctx.lineTo(s.x, s.y);
                ctx.stroke();
            } else if (isDark && s.size >= 1.8) {
                ctx.save();
                ctx.globalAlpha = alpha * 0.35;
                ctx.strokeStyle = activeColor;
                ctx.lineWidth = s.size * 2.4;
                ctx.beginPath();
                ctx.moveTo(s.px, s.py);
                ctx.lineTo(s.x, s.y);
                ctx.stroke();
                ctx.restore();
            }

            // Estela de color vibrante
            ctx.strokeStyle = activeColor;
            ctx.lineWidth = s.size + 0.3;
            ctx.beginPath();
            ctx.moveTo(s.px, s.py);
            ctx.lineTo(s.x, s.y);
            ctx.stroke();

            // Punta brillante
            ctx.fillStyle = isDark ? '#ffffff' : activeColor;
            ctx.beginPath();
            ctx.arc(s.x, s.y, s.size * 0.56, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
        }
    }

    /* ======================================================================
       Bucle principal (duerme en 0% CPU cuando no hay fuegos activos)
       ====================================================================== */
    let rafId = null;
    let lastTs = 0;

    function tick(ts) {
        rafId = window.requestAnimationFrame(tick);
        if (document.hidden) {
            lastTs = ts;
            return;
        }
        if (!lastTs) lastTs = ts;
        const dt = Math.min(0.08, (ts - lastTs) / 1000);
        lastTs = ts;

        update(dt);
        draw();

        // Si el usuario pausó los fuegos y ya terminaron todas las partículas, detener el bucle
        if (!fireworksEnabled && !rockets.length && !sparks.length && !flashes.length) {
            window.cancelAnimationFrame(rafId);
            rafId = null;
            lastTs = 0;
        }
    }

    function ensureLoopRunning() {
        if (!rafId) {
            lastTs = 0;
            rafId = window.requestAnimationFrame(tick);
        }
    }

    /* ======================================================================
       Controles interactivos (Botón lanzar, pausar y toque en el cielo del hero)
       ====================================================================== */
    function updateToggleUI() {
        if (!toggleBtn) return;
        toggleBtn.setAttribute('aria-pressed', String(fireworksEnabled));
        toggleBtn.textContent = fireworksEnabled ? '✨ Fuegos: Sí' : '✨ Fuegos: No';
        toggleBtn.setAttribute(
            'aria-label',
            fireworksEnabled ? 'Pausar fuegos artificiales automáticos' : 'Activar fuegos artificiales automáticos'
        );
    }

    if (launchBtn) {
        launchBtn.addEventListener('click', () => {
            ensureLoopRunning();
            launchSalvo(deviceTier === 'phone' ? 4 : (deviceTier === 'tablet' ? 5 : 6));
        });
    }

    if (toggleBtn) {
        updateToggleUI();
        toggleBtn.addEventListener('click', () => {
            fireworksEnabled = !fireworksEnabled;
            updateToggleUI();
            if (fireworksEnabled) {
                nextAutoLaunch = 0.25;
                ensureLoopRunning();
                launchSalvo(deviceTier === 'phone' ? 2 : 3);
            }
        });
    }

    // Al tocar el fondo del encabezado (fuera de botones/enlaces), lanza un fuego hacia ese punto
    if (heroEl) {
        heroEl.addEventListener('click', (e) => {
            if (e.target.closest('a, button, .glass-card')) return;
            ensureLoopRunning();
            launchRocket(e.clientX, Math.min(e.clientY, canvasH * 0.48));
        });
    }

    /* ======================================================================
       Cuenta regresiva en vivo para Año Nuevo (2027 y años siguientes)
       ====================================================================== */
    function pad2(n) {
        return String(Math.max(0, Math.floor(n))).padStart(2, '0');
    }

    function updateNewYearCountdown() {
        if (!cdBox) return;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth(); // 0 = enero, 11 = diciembre
        const day = now.getDate();

        // Celebración activa del 1 al 7 de enero
        const isNewYearWeek = month === 0 && day <= 7;
        const celebrationYear = month === 11 ? year + 1 : year;

        if (isNewYearWeek) {
            cdBox.classList.add('is-celebrating');
            if (cdLabel) cdLabel.textContent = `🎉 ¡Bienvenido ${celebrationYear}!`;
            if (cdHeading) cdHeading.textContent = `🥂 ¡Feliz Año Nuevo ${celebrationYear}! 🎆`;
            if (cdCelebration) {
                cdCelebration.textContent = `✨ Rosticería Los Gavilanes te desea un próspero y delicioso ${celebrationYear} lleno de salud y alegría ✨`;
            }
            if (!midnightCelebrated && fireworksEnabled) {
                midnightCelebrated = true;
                ensureLoopRunning();
                launchSalvo(deviceTier === 'phone' ? 5 : 8);
            }
            return;
        }

        cdBox.classList.remove('is-celebrating');
        const nextYear = year + 1;
        const target = new Date(nextYear, 0, 1, 0, 0, 0);
        const diff = Math.max(0, target.getTime() - now.getTime());

        if (cdLabel) {
            cdLabel.textContent = (month === 11 && day === 31)
                ? `🥂 ¡Hoy despedimos el ${year}! Faltan para el ${nextYear}`
                : `⏳ Cuenta regresiva para Año Nuevo ${nextYear}`;
        }
        if (cdHeading) {
            cdHeading.textContent = `🎆 ¡Recibamos el Año Nuevo ${nextYear} juntos!`;
        }

        const totalSecs = Math.floor(diff / 1000);
        const days = Math.floor(totalSecs / 86400);
        const hours = Math.floor((totalSecs % 86400) / 3600);
        const mins = Math.floor((totalSecs % 3600) / 60);
        const secs = totalSecs % 60;

        if (cdDays) cdDays.textContent = pad2(days);
        if (cdHours) cdHours.textContent = pad2(hours);
        if (cdMins) cdMins.textContent = pad2(mins);
        if (cdSecs) cdSecs.textContent = pad2(secs);
    }

    /* Inicialización */
    resize();
    updateNewYearCountdown();
    const cdTimerId = window.setInterval(updateNewYearCountdown, 1000);

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        if (resizeTimer) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(resize, 120);
    }, { passive: true });

    if (fireworksEnabled) {
        ensureLoopRunning();
        // Salva inicial de bienvenida para disfrutar los fuegos al entrar
        window.setTimeout(() => {
            if (fireworksEnabled && !document.hidden) {
                launchSalvo(deviceTier === 'phone' ? 2 : 3);
            }
        }, 550);
    }

    window.addEventListener('beforeunload', () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        window.clearInterval(cdTimerId);
    });
})();
