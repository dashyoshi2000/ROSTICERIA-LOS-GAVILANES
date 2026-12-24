(() => {
    'use strict';

    const SVG_NS = 'http://www.w3.org/2000/svg';
    const STORAGE_KEY = 'gavilanes-tree-ornaments';
    const MAX_USER_ORNAMENTS = 40;
    const ALLOWED_PICKS = new Set(['red', 'gold', 'sapphire', 'star', 'snow', 'bell', 'candy', 'chicken']);

    const stage = document.getElementById('treeStage');
    const svg = document.getElementById('gavilanesTreeSvg');
    const lightsLayer = document.getElementById('treeLightsLayer');
    const userOrnamentsLayer = document.getElementById('treeUserOrnaments');
    const dropZone = document.getElementById('treeDropZone');
    const starEl = document.getElementById('treeStar');
    const canvas = document.getElementById('treeSparkleCanvas');

    if (!stage || !svg || !lightsLayer || !userOrnamentsLayer || !dropZone || !starEl || !canvas) {
        return;
    }

    const prefersReducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /* ======================================================================
       Referencias de UI
       ====================================================================== */
    const modeButtons = Array.from(document.querySelectorAll('[data-light-mode]'));
    const modeLabel = document.getElementById('treeModeLabel');
    const powerBtn = document.getElementById('treePowerBtn');
    const showBtn = document.getElementById('treeShowBtn');
    const chimeToggleBtn = document.getElementById('treeChimeToggle');

    const pickButtons = Array.from(document.querySelectorAll('[data-pick]'));
    const ornamentCountBadge = document.getElementById('ornamentCountBadge');
    const undoBtn = document.getElementById('treeUndoBtn');
    const clearBtn = document.getElementById('treeClearBtn');

    const giftEls = Array.from(document.querySelectorAll('.tree-gift'));
    const giftDots = Array.from(document.querySelectorAll('[data-gift-dot]'));
    const giftsText = document.getElementById('treeGiftsText');

    const toastEl = document.getElementById('treeToast');
    const toastIcon = document.getElementById('treeToastIcon');
    const toastTitle = document.getElementById('treeToastTitle');
    const toastText = document.getElementById('treeToastText');
    const toastLink = document.getElementById('treeToastLink');
    const toastAction = document.getElementById('treeToastAction');
    const toastClose = document.getElementById('treeToastClose');

    const countdownBox = document.getElementById('treeCountdownBox');
    const countdownLabel = document.getElementById('treeCountdownLabel');
    const countdownCelebration = document.getElementById('treeCountdownCelebration');
    const cdDays = document.getElementById('cdDays');
    const cdHours = document.getElementById('cdHours');
    const cdMins = document.getElementById('cdMins');
    const cdSecs = document.getElementById('cdSecs');

    const bgMusic = document.getElementById('bgMusic');

    /* ======================================================================
       Estado principal
       ====================================================================== */
    let lightsOn = true;
    let currentMode = 'warm';
    let selectedPick = 'red';
    let chimesEnabled = true;
    let showRunning = false;
    let showTimeouts = [];
    let posadaOffset = 0;
    let toastTimer = null;
    let wishIndex = 0;
    let stageVisible = true;
    let userOrnaments = [];
    const openedGifts = new Set();

    const LIGHT_PALETTES = {
        warm: ['#fef08a', '#fbbf24', '#f59e0b', '#ef4444', '#fffbeb', '#fde047'],
        posada: ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8', '#e879f9', '#fb923c'],
        winter: ['#ffffff', '#bae6fd', '#38bdf8', '#fef9c3', '#93c5fd', '#e0f2fe'],
        rhythm: ['#fbbf24', '#ef4444', '#22c55e', '#fef08a', '#38bdf8', '#f97316']
    };

    const MODE_NAMES = {
        warm: 'Modo: Cálido',
        posada: 'Modo: Posada',
        winter: 'Modo: Invierno',
        rhythm: 'Modo: Al ritmo'
    };

    const STAR_WISHES = [
        {
            icon: '🌟',
            title: '¡Deseo de Navidad concedido!',
            text: 'Que en tu hogar reinen la paz, la salud y el delicioso aroma de una cena en familia.'
        },
        {
            icon: '✨',
            title: '¡Estrella de Los Gavilanes!',
            text: 'Gracias por compartir un año más con nosotros en Santa Ana Nextlalpan. ¡Felices fiestas!'
        },
        {
            icon: '🎄',
            title: '¡Magia de Nochebuena!',
            text: 'Que nunca falten abrazos sinceros, buenas charlas y pollo recién rostizado en tu mesa.'
        },
        {
            icon: '🥂',
            title: '¡Brindis por el Nuevo Año!',
            text: 'Te deseamos un año nuevo lleno de éxitos, alegría y momentos inolvidables junto a los tuyos.'
        },
        {
            icon: '🔔',
            title: '¡Feliz Navidad y Próspero Año!',
            text: 'Seguimos abiertos y con entrega a domicilio rápida para que tú solo disfrutes la celebración.'
        }
    ];

    const GIFT_DATA = {
        '1': {
            icon: '🍗',
            title: 'Regalo 1: Secreto de Nochebuena',
            text: 'Consiente a tu familia con nuestro pollo rostizado y piernas de pavo doraditas. ¡Llámanos y te lo llevamos hasta tu puerta!',
            showCall: true
        },
        '2': {
            icon: '✨',
            title: 'Regalo 2: Deseo de Los Gavilanes',
            text: 'De todo corazón, gracias por tu preferencia todo el año en Santa Ana Nextlalpan. ¡Que esta Navidad brille en tu hogar!'
        },
        '3': {
            icon: '🎵',
            title: 'Regalo 3: ¡Enciende la Posada!',
            text: 'Activa nuestra música navideña y las luces de Fiesta Posada para llenar tu visita de espíritu decembrino.',
            showMusicAction: true
        }
    };

    /* ======================================================================
       Sintetizador suave de campanitas (Web Audio API, sin archivos externos)
       ====================================================================== */
    let audioCtx = null;

    function getAudioCtx() {
        if (!chimesEnabled) return null;
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        if (!audioCtx) {
            try {
                audioCtx = new Ctx();
            } catch (e) {
                return null;
            }
        }
        if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
        }
        return audioCtx;
    }

    function playTone(freq, delaySec, durationSec, volume) {
        const ctx = getAudioCtx();
        if (!ctx) return;
        const now = ctx.currentTime + (delaySec || 0);
        const osc = ctx.createOscillator();
        const harmonic = ctx.createOscillator();
        const gain = ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        harmonic.type = 'triangle';
        harmonic.frequency.setValueAtTime(freq * 2, now);

        const peak = volume || 0.055;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

        const harmGain = ctx.createGain();
        harmGain.gain.setValueAtTime(0.22, now);

        osc.connect(gain);
        harmonic.connect(harmGain);
        harmGain.connect(gain);
        gain.connect(ctx.destination);

        osc.start(now);
        harmonic.start(now);
        osc.stop(now + durationSec + 0.02);
        harmonic.stop(now + durationSec + 0.02);
    }

    function playChime(kind) {
        if (!chimesEnabled) return;
        if (kind === 'ornament') {
            const notes = [783.99, 880, 987.77, 1046.5, 1174.66];
            const freq = notes[Math.floor(Math.random() * notes.length)];
            playTone(freq, 0, 0.38, 0.045);
        } else if (kind === 'star') {
            [523.25, 659.25, 783.99, 1046.5, 1318.51].forEach((f, i) => {
                playTone(f, i * 0.065, 0.55, 0.05);
            });
        } else if (kind === 'gift') {
            [587.33, 739.99, 880, 1174.66].forEach((f, i) => {
                playTone(f, i * 0.06, 0.45, 0.05);
            });
        } else if (kind === 'powerOn') {
            [392, 493.88, 587.33, 783.99, 987.77, 1174.66].forEach((f, i) => {
                playTone(f, i * 0.08, 0.42, 0.04);
            });
        } else if (kind === 'powerOff') {
            [587.33, 440, 329.63].forEach((f, i) => {
                playTone(f, i * 0.07, 0.3, 0.035);
            });
        } else if (kind === 'show') {
            [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
                playTone(f, i * 0.075, 0.6, 0.048);
            });
        }
    }

    /* ======================================================================
       Utilidades SVG y conversión de coordenadas
       ====================================================================== */
    function svgEl(tag, attrs) {
        const el = document.createElementNS(SVG_NS, tag);
        if (attrs) {
            Object.keys(attrs).forEach((key) => {
                el.setAttribute(key, String(attrs[key]));
            });
        }
        return el;
    }

    function svgToCanvasPoint(svgX, svgY) {
        const stageRect = stage.getBoundingClientRect();
        const svgRect = svg.getBoundingClientRect();
        if (!svgRect.width || !svgRect.height) {
            return { x: stageRect.width * 0.5, y: stageRect.height * 0.5 };
        }
        const x = (svgRect.left - stageRect.left) + (svgX / 560) * svgRect.width;
        const y = (svgRect.top - stageRect.top) + (svgY / 660) * svgRect.height;
        return { x, y };
    }

    function clientToSvgPoint(clientX, clientY) {
        const ctm = svg.getScreenCTM();
        if (ctm) {
            const pt = svg.createSVGPoint();
            pt.x = clientX;
            pt.y = clientY;
            const local = pt.matrixTransform(ctm.inverse());
            return { x: local.x, y: local.y };
        }
        const rect = svg.getBoundingClientRect();
        return {
            x: ((clientX - rect.left) / rect.width) * 560,
            y: ((clientY - rect.top) / rect.height) * 660
        };
    }

    /* ======================================================================
       Generación de las 42 luces LED sobre las guirnaldas del árbol
       ====================================================================== */
    function quadBezierPoint(p0, p1, p2, t) {
        const u = 1 - t;
        return {
            x: u * u * p0.x + 2 * u * t * p1.x + t * t * p2.x,
            y: u * u * p0.y + 2 * u * t * p1.y + t * t * p2.y
        };
    }

    const lightSpecs = [];
    const garlandCurves = [
        { tier: 1, count: 4, p0: { x: 238, y: 181 }, p1: { x: 280, y: 207 }, p2: { x: 322, y: 183 } },
        { tier: 2, count: 6, p0: { x: 202, y: 243 }, p1: { x: 282, y: 281 }, p2: { x: 358, y: 245 } },
        { tier: 3, count: 8, p0: { x: 168, y: 307 }, p1: { x: 282, y: 355 }, p2: { x: 392, y: 309 } },
        { tier: 4, count: 9, p0: { x: 136, y: 375 }, p1: { x: 282, y: 431 }, p2: { x: 424, y: 377 } },
        { tier: 5, count: 11, p0: { x: 106, y: 445 }, p1: { x: 282, y: 511 }, p2: { x: 454, y: 447 } }
    ];

    garlandCurves.forEach((curve) => {
        for (let i = 0; i < curve.count; i++) {
            const t = curve.count === 1 ? 0.5 : i / (curve.count - 1);
            const pt = quadBezierPoint(curve.p0, curve.p1, curve.p2, t);
            lightSpecs.push({ x: Math.round(pt.x * 10) / 10, y: Math.round(pt.y * 10) / 10, tier: curve.tier });
        }
    });

    // Luces adicionales en la punta y base del pino
    [
        { x: 280, y: 136, tier: 1 },
        { x: 118, y: 512, tier: 6 },
        { x: 280, y: 520, tier: 6 },
        { x: 442, y: 512, tier: 6 }
    ].forEach((pt) => lightSpecs.push(pt));

    const lightNodes = lightSpecs.map((spec, idx) => {
        const g = svgEl('g', {
            class: 'tree-light-node',
            'data-tier': spec.tier,
            transform: `translate(${spec.x}, ${spec.y})`
        });
        const delay = ((idx * 0.27) % 2.4).toFixed(2) + 's';
        const dur = (1.6 + (idx % 5) * 0.28).toFixed(2) + 's';
        g.style.setProperty('--bulb-delay', delay);
        g.style.setProperty('--bulb-dur', dur);

        const halo = svgEl('circle', { class: 'tree-light-halo', cx: 0, cy: 0, r: 12.5, opacity: 0.42 });
        const bulb = svgEl('circle', { class: 'tree-light-core', cx: 0, cy: 0, r: 5.2 });
        const hot = svgEl('circle', { cx: -1.1, cy: -1.2, r: 2.1, fill: '#ffffff', opacity: 0.92 });

        g.appendChild(halo);
        g.appendChild(bulb);
        g.appendChild(hot);
        lightsLayer.appendChild(g);

        return { g, halo, bulb, tier: spec.tier, idx, x: spec.x, y: spec.y };
    });

    function applyLightColors(mode, offset) {
        const palette = LIGHT_PALETTES[mode] || LIGHT_PALETTES.warm;
        const shift = offset || 0;
        lightNodes.forEach((node, i) => {
            const color = palette[(i + shift) % palette.length];
            node.halo.setAttribute('fill', color);
            node.bulb.setAttribute('fill', color);
        });
    }

    function setLightMode(mode, announce) {
        if (!LIGHT_PALETTES[mode]) return;
        currentMode = mode;
        stage.classList.toggle('mode-rhythm', mode === 'rhythm');
        lightNodes.forEach((n) => {
            n.halo.style.opacity = '';
            n.halo.style.transform = '';
            n.bulb.style.opacity = '';
        });
        applyLightColors(mode, posadaOffset);

        modeButtons.forEach((btn) => {
            const active = btn.dataset.lightMode === mode;
            btn.classList.toggle('is-active', active);
            btn.setAttribute('aria-pressed', String(active));
        });

        if (modeLabel) {
            modeLabel.textContent = MODE_NAMES[mode] || 'Modo: Cálido';
        }

        if (!lightsOn) {
            setPower(true, true);
        }

        if (announce && mode === 'rhythm' && bgMusic && bgMusic.paused) {
            showToast({
                icon: '🎵',
                title: 'Modo Al Ritmo activado',
                text: 'Las luces laten al compás navideño. ¡Enciende la música para que bailen con la canción!',
                showMusicAction: true
            });
        }
    }

    // Cambio animado suave para el modo Posada
    window.setInterval(() => {
        if (!stageVisible || !lightsOn || showRunning || prefersReducedMotion) return;
        if (currentMode === 'posada') {
            posadaOffset = (posadaOffset + 1) % LIGHT_PALETTES.posada.length;
            applyLightColors('posada', posadaOffset);
        }
    }, 650);

    function setPower(turnOn, skipSound) {
        lightsOn = Boolean(turnOn);
        stage.classList.toggle('lights-off', !lightsOn);

        if (powerBtn) {
            powerBtn.textContent = lightsOn ? '🔌 Apagar luces' : '✨ Encender árbol';
            powerBtn.setAttribute('aria-pressed', String(lightsOn));
        }

        if (!skipSound) {
            playChime(lightsOn ? 'powerOn' : 'powerOff');
        }

        if (lightsOn) {
            // Cascada dramática de encendido desde la base hasta la estrella
            for (let tier = 6; tier >= 1; tier--) {
                const step = 6 - tier;
                lightNodes.forEach((n) => {
                    if (n.tier === tier) n.g.classList.add('is-dimmed');
                });
                window.setTimeout(() => {
                    lightNodes.forEach((n) => {
                        if (n.tier === tier) {
                            n.g.classList.remove('is-dimmed');
                            n.g.classList.add('is-flashing');
                            window.setTimeout(() => n.g.classList.remove('is-flashing'), 260);
                        }
                    });
                }, step * 95);
            }
            window.setTimeout(() => {
                const starPt = svgToCanvasPoint(280, 86);
                spawnBurst(starPt.x, starPt.y, 24, ['#fef08a', '#fbbf24', '#ffffff']);
            }, 580);
        }
    }

    function clearShowTimers() {
        showTimeouts.forEach((id) => window.clearTimeout(id));
        showTimeouts = [];
    }

    function runLightShow() {
        if (showRunning) return;
        showRunning = true;
        clearShowTimers();

        if (!lightsOn) {
            setPower(true, true);
        }

        const savedMode = currentMode;
        if (showBtn) {
            showBtn.classList.add('is-running');
            showBtn.textContent = '✨ ¡En vivo!';
        }

        playChime('show');
        showToast({
            icon: '🎇',
            title: '¡Show de Luces Los Gavilanes!',
            text: 'Disfruta la cascada navideña iluminando cada rama hasta la estrella.'
        });

        const schedule = (fn, ms) => {
            showTimeouts.push(window.setTimeout(fn, ms));
        };

        // Fase 1: Oscurecer y subir ola dorada nivel por nivel
        lightNodes.forEach((n) => n.g.classList.add('is-dimmed'));
        applyLightColors('warm', 0);

        for (let tier = 6; tier >= 1; tier--) {
            const step = 6 - tier;
            schedule(() => {
                lightNodes.forEach((n) => {
                    if (n.tier === tier) {
                        n.g.classList.remove('is-dimmed');
                        n.g.classList.add('is-flashing');
                        const pt = svgToCanvasPoint(n.x, n.y);
                        if (n.idx % 3 === 0) spawnBurst(pt.x, pt.y, 6, ['#fef08a', '#fbbf24', '#ffffff']);
                    }
                });
            }, 140 + step * 160);
        }

        // Fase 2: Gran estallido en la estrella + estrellas fugaces
        schedule(() => {
            lightNodes.forEach((n) => n.g.classList.remove('is-flashing'));
            starEl.classList.remove('is-wishing');
            void starEl.getBoundingClientRect();
            starEl.classList.add('is-wishing');
            const starPt = svgToCanvasPoint(280, 86);
            spawnBurst(starPt.x, starPt.y, 42, ['#fffbeb', '#fef08a', '#fbbf24', '#ef4444', '#22c55e']);
            spawnShootingStar();
        }, 1250);

        // Fase 3: Carrusel Fiesta Posada
        for (let i = 0; i < 8; i++) {
            schedule(() => {
                applyLightColors('posada', i);
                if (i === 2 || i === 6) spawnShootingStar();
            }, 1750 + i * 280);
        }

        // Fase 4: Destello Invernal + final dorado
        schedule(() => {
            applyLightColors('winter', 0);
            lightNodes.forEach((n) => n.g.classList.add('is-flashing'));
            const midPt = svgToCanvasPoint(280, 290);
            spawnBurst(midPt.x, midPt.y, 34, ['#ffffff', '#bae6fd', '#fef08a']);
        }, 4200);

        schedule(() => {
            lightNodes.forEach((n) => n.g.classList.remove('is-flashing'));
            applyLightColors('warm', 0);
            const starPt = svgToCanvasPoint(280, 86);
            spawnBurst(starPt.x, starPt.y, 36, ['#fef08a', '#fbbf24', '#ffffff']);
            spawnShootingStar();
        }, 5100);

        // Restaurar modo anterior
        schedule(() => {
            showRunning = false;
            applyLightColors(savedMode, posadaOffset);
            if (showBtn) {
                showBtn.classList.remove('is-running');
                showBtn.textContent = '🎇 Show de Luces';
            }
        }, 6200);
    }

    /* ======================================================================
       Toast flotante de mensajes, deseos y regalos
       ====================================================================== */
    function hideToast() {
        if (!toastEl) return;
        toastEl.classList.remove('is-visible');
        if (toastTimer) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }
    }

    function showToast(opts) {
        if (!toastEl) return;
        if (toastTimer) {
            window.clearTimeout(toastTimer);
            toastTimer = null;
        }

        if (toastIcon) toastIcon.textContent = opts.icon || '🎄';
        if (toastTitle) toastTitle.textContent = opts.title || '';
        if (toastText) toastText.textContent = opts.text || '';

        if (toastLink) {
            toastLink.classList.toggle('is-shown', Boolean(opts.showCall));
        }
        if (toastAction) {
            toastAction.classList.toggle('is-shown', Boolean(opts.showMusicAction));
        }

        toastEl.classList.add('is-visible');
        const duration = opts.showCall || opts.showMusicAction ? 9000 : 6200;
        toastTimer = window.setTimeout(hideToast, duration);
    }

    if (toastClose) {
        toastClose.addEventListener('click', hideToast);
    }

    if (toastAction) {
        toastAction.addEventListener('click', () => {
            setLightMode('posada', false);
            if (bgMusic && bgMusic.paused) {
                bgMusic.play().catch(() => {});
            }
            const starPt = svgToCanvasPoint(280, 86);
            spawnBurst(starPt.x, starPt.y, 30, ['#ef4444', '#fbbf24', '#22c55e', '#38bdf8']);
            showToast({
                icon: '🎉',
                title: '¡Posada encendida!',
                text: 'Música navideña y luces de fiesta listas. ¡Disfruta en Rosticería Los Gavilanes!'
            });
        });
    }

    /* ======================================================================
       Estrella interactiva de la punta
       ====================================================================== */
    function triggerStarWish() {
        if (!lightsOn) {
            setPower(true, true);
        }
        starEl.classList.remove('is-wishing');
        void starEl.getBoundingClientRect();
        starEl.classList.add('is-wishing');

        playChime('star');

        const starPt = svgToCanvasPoint(280, 86);
        spawnBurst(starPt.x, starPt.y, 44, ['#fffbeb', '#fef08a', '#fbbf24', '#f59e0b', '#ffffff']);
        spawnShootingStar();

        // Pequeña ola brillante descendente
        for (let tier = 1; tier <= 6; tier++) {
            window.setTimeout(() => {
                lightNodes.forEach((n) => {
                    if (n.tier === tier) {
                        n.g.classList.add('is-flashing');
                        window.setTimeout(() => n.g.classList.remove('is-flashing'), 220);
                    }
                });
            }, (tier - 1) * 70);
        }

        const wish = STAR_WISHES[wishIndex % STAR_WISHES.length];
        wishIndex += 1;
        showToast(wish);
    }

    starEl.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerStarWish();
    });

    starEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            triggerStarWish();
        }
    });

    /* ======================================================================
       Adornos clásicos pre-colgados (interactivos)
       ====================================================================== */
    const baseOrnaments = Array.from(document.querySelectorAll('#treeBaseOrnaments .tree-ornament'));
    baseOrnaments.forEach((orn) => {
        function activateOrnament() {
            orn.classList.remove('is-swinging');
            void orn.getBoundingClientRect();
            orn.classList.add('is-swinging');

            playChime('ornament');

            const tf = orn.getAttribute('transform') || '';
            const match = tf.match(/translate\(\s*([\d.-]+)\s*,\s*([\d.-]+)\s*\)/);
            if (match) {
                const pt = svgToCanvasPoint(parseFloat(match[1]), parseFloat(match[2]));
                spawnBurst(pt.x, pt.y, 16, ['#fef08a', '#fbbf24', '#ffffff', '#f87171']);
            }

            showToast({
                icon: '🎄',
                title: orn.dataset.ornamentTitle || '¡Adorno navideño!',
                text: orn.dataset.ornamentMsg || '¡Felices fiestas en Rosticería Los Gavilanes!'
            });
        }

        orn.addEventListener('click', (e) => {
            e.stopPropagation();
            activateOrnament();
        });

        orn.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                activateOrnament();
            }
        });
    });

    /* ======================================================================
       Decoración interactiva por el usuario (clic en ramas + localStorage)
       ====================================================================== */
    function buildUserOrnamentNode(item, animate) {
        const g = svgEl('g', {
            class: animate ? 'tree-ornament is-popping' : 'tree-ornament',
            transform: `translate(${item.x}, ${item.y})`,
            role: 'button',
            tabindex: '0',
            'aria-label': 'Adorno colocado por ti (toca para hacerlo brillar)'
        });

        // Gancho metálico pequeño
        g.appendChild(svgEl('line', {
            x1: 0, y1: -17, x2: 0, y2: -11,
            stroke: '#fde68a', 'stroke-width': 1.5, 'stroke-linecap': 'round'
        }));

        if (item.type === 'red' || item.type === 'gold' || item.type === 'sapphire') {
            const gradMap = { red: 'url(#baubleRed)', gold: 'url(#baubleGold)', sapphire: 'url(#baubleSapphire)' };
            g.appendChild(svgEl('rect', { x: -3.5, y: -13.5, width: 7, height: 4.5, rx: 1.4, fill: '#fbbf24' }));
            g.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 11.5, fill: gradMap[item.type] }));
            g.appendChild(svgEl('path', {
                d: 'M -5 -3.5 A 6.5 6.5 0 0 1 1.5 -7',
                fill: 'none', stroke: '#ffffff', 'stroke-width': 1.9, 'stroke-linecap': 'round', opacity: 0.78
            }));
        } else if (item.type === 'star') {
            g.appendChild(svgEl('polygon', {
                points: '0,-13 3.6,-4.2 13,-3.6 5.6,2.2 8.2,11.6 0,6.2 -8.2,11.6 -5.6,2.2 -13,-3.6 -3.6,-4.2',
                fill: 'url(#starFacetLight)', stroke: '#fffbeb', 'stroke-width': 1, 'stroke-linejoin': 'round'
            }));
        } else if (item.type === 'snow') {
            const paths = [
                'M 0 -11 L 0 11', 'M -11 0 L 11 0',
                'M -7.8 -7.8 L 7.8 7.8', 'M 7.8 -7.8 L -7.8 7.8'
            ];
            paths.forEach((d) => {
                g.appendChild(svgEl('path', {
                    d, stroke: '#e0f2fe', 'stroke-width': 2.2, 'stroke-linecap': 'round'
                }));
            });
            g.appendChild(svgEl('circle', { cx: 0, cy: 0, r: 3.2, fill: '#ffffff' }));
        } else if (item.type === 'bell') {
            g.appendChild(svgEl('path', {
                d: 'M 0 -10 C -7 -10, -10 -2, -11 6 L 11 6 C 10 -2, 7 -10, 0 -10 Z',
                fill: 'url(#baubleGold)', stroke: '#fef9c3', 'stroke-width': 1
            }));
            g.appendChild(svgEl('circle', { cx: 0, cy: 8.5, r: 2.8, fill: '#b45309' }));
            g.appendChild(svgEl('path', {
                d: 'M -4 -10 Q 0 -14 4 -10',
                fill: 'none', stroke: '#dc2626', 'stroke-width': 2.4, 'stroke-linecap': 'round'
            }));
        } else if (item.type === 'candy') {
            g.appendChild(svgEl('path', {
                d: 'M 4 11 L 4 -4 C 4 -11, -6 -11, -6 -4',
                fill: 'none', stroke: '#ffffff', 'stroke-width': 5.5, 'stroke-linecap': 'round'
            }));
            g.appendChild(svgEl('path', {
                d: 'M 4 11 L 4 -4 C 4 -11, -6 -11, -6 -4',
                fill: 'none', stroke: '#dc2626', 'stroke-width': 5.5, 'stroke-linecap': 'round', 'stroke-dasharray': '4 5'
            }));
        } else {
            // Especial Los Gavilanes (medallón dorado con pollo)
            g.appendChild(svgEl('circle', {
                cx: 0, cy: 0, r: 13, fill: 'url(#baubleGold)', stroke: '#fef9c3', 'stroke-width': 1.5
            }));
            const txt = svgEl('text', { x: 0, y: 4.5, 'text-anchor': 'middle', 'font-size': 13.5 });
            txt.textContent = '🍗';
            g.appendChild(txt);
        }

        function swingSparkle(e) {
            e.stopPropagation();
            g.classList.remove('is-swinging');
            void g.getBoundingClientRect();
            g.classList.add('is-swinging');
            playChime('ornament');
            const pt = svgToCanvasPoint(item.x, item.y);
            spawnBurst(pt.x, pt.y, 14, ['#fef08a', '#fbbf24', '#ffffff']);
        }

        g.addEventListener('click', swingSparkle);
        g.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                swingSparkle(e);
            }
        });

        return g;
    }

    function updateOrnamentControls() {
        const count = userOrnaments.length;
        if (ornamentCountBadge) {
            ornamentCountBadge.textContent = count === 1 ? '1 adorno tuyo' : `${count} adornos tuyos`;
        }
        if (undoBtn) undoBtn.disabled = count === 0;
        if (clearBtn) clearBtn.disabled = count === 0;
    }

    function saveUserOrnaments() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(userOrnaments));
        } catch (e) {
            // Ignorar si el navegador bloquea storage
        }
    }

    function loadUserOrnaments() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw);
            if (!Array.isArray(parsed)) return;
            userOrnaments = parsed
                .filter((item) => (
                    item &&
                    typeof item.x === 'number' && Number.isFinite(item.x) &&
                    typeof item.y === 'number' && Number.isFinite(item.y) &&
                    item.x >= 76 && item.x <= 484 &&
                    item.y >= 118 && item.y <= 526 &&
                    ALLOWED_PICKS.has(item.type)
                ))
                .slice(0, MAX_USER_ORNAMENTS)
                .map((item) => ({
                    x: Math.round(item.x * 10) / 10,
                    y: Math.round(item.y * 10) / 10,
                    type: item.type
                }));

            userOrnaments.forEach((item) => {
                userOrnamentsLayer.appendChild(buildUserOrnamentNode(item, false));
            });
        } catch (e) {
            userOrnaments = [];
        }
        updateOrnamentControls();
    }

    function addUserOrnament(svgX, svgY) {
        const x = Math.round(Math.max(78, Math.min(482, svgX)) * 10) / 10;
        const y = Math.round(Math.max(120, Math.min(524, svgY)) * 10) / 10;

        if (userOrnaments.length >= MAX_USER_ORNAMENTS) {
            showToast({
                icon: '🎄',
                title: '¡Árbol súper decorado!',
                text: 'Has alcanzado el máximo de 40 adornos propios. Puedes limpiar o deshacer alguno para colgar más.'
            });
            return;
        }

        const item = { x, y, type: selectedPick };
        userOrnaments.push(item);
        const node = buildUserOrnamentNode(item, true);
        userOrnamentsLayer.appendChild(node);
        saveUserOrnaments();
        updateOrnamentControls();
        playChime('ornament');

        const pt = svgToCanvasPoint(x, y);
        spawnBurst(pt.x, pt.y, 18, ['#fef08a', '#fbbf24', '#ffffff', '#ef4444']);

        if (userOrnaments.length === 1) {
            showToast({
                icon: '🎀',
                title: '¡Primer adorno colgado!',
                text: 'Sigue tocando las ramas del árbol para personalizarlo a tu gusto. ¡Tu diseño se guarda automáticamente!'
            });
        } else if (userOrnaments.length === 10) {
            spawnShootingStar();
            showToast({
                icon: '🌟',
                title: '¡10 adornos colgados!',
                text: '¡Qué hermoso te está quedando el árbol navideño de Los Gavilanes!'
            });
        }
    }

    dropZone.addEventListener('click', (e) => {
        const pt = clientToSvgPoint(e.clientX, e.clientY);
        addUserOrnament(pt.x, pt.y);
    });

    pickButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            const pick = btn.dataset.pick;
            if (!ALLOWED_PICKS.has(pick)) return;
            selectedPick = pick;
            pickButtons.forEach((b) => {
                const selected = b.dataset.pick === pick;
                b.classList.toggle('is-selected', selected);
                b.setAttribute('aria-pressed', String(selected));
            });
        });
    });

    if (undoBtn) {
        undoBtn.addEventListener('click', () => {
            if (!userOrnaments.length) return;
            userOrnaments.pop();
            if (userOrnamentsLayer.lastChild) {
                userOrnamentsLayer.removeChild(userOrnamentsLayer.lastChild);
            }
            saveUserOrnaments();
            updateOrnamentControls();
        });
    }

    if (clearBtn) {
        clearBtn.addEventListener('click', () => {
            if (!userOrnaments.length) return;
            userOrnaments = [];
            while (userOrnamentsLayer.firstChild) {
                userOrnamentsLayer.removeChild(userOrnamentsLayer.firstChild);
            }
            saveUserOrnaments();
            updateOrnamentControls();
            showToast({
                icon: '✨',
                title: 'Árbol listo para redecorar',
                text: 'Se retiraron tus adornos personalizados. ¡Toca las ramas para volver a decorarlo!'
            });
        });
    }

    /* ======================================================================
       Regalos abribles bajo el árbol
       ====================================================================== */
    function updateGiftTracker() {
        const count = openedGifts.size;
        if (giftsText) {
            giftsText.textContent = count >= 3
                ? '🎉 ¡Descubriste los 3 regalos sorpresa!'
                : `🎁 Regalos sorpresa por abrir: ${count} / 3`;
        }
        giftDots.forEach((dot) => {
            dot.classList.toggle('is-found', openedGifts.has(dot.dataset.giftDot));
        });
    }

    giftEls.forEach((giftEl) => {
        function openGift(e) {
            e.stopPropagation();
            const id = giftEl.dataset.giftId;
            const info = GIFT_DATA[id];
            if (!info) return;

            const wasNew = !openedGifts.has(id);
            openedGifts.add(id);
            giftEl.classList.add('is-opened');
            updateGiftTracker();

            playChime('gift');

            // Chispas desde el regalo abierto
            const giftCenters = { '1': [143, 560], '2': [280, 582], '3': [414, 558] };
            const coords = giftCenters[id] || [280, 570];
            const pt = svgToCanvasPoint(coords[0], coords[1]);
            spawnBurst(pt.x, pt.y, 28, ['#fef08a', '#fbbf24', '#ef4444', '#22c55e', '#ffffff']);

            showToast(info);

            if (wasNew && openedGifts.size === 3) {
                window.setTimeout(() => {
                    spawnShootingStar();
                    const starPt = svgToCanvasPoint(280, 86);
                    spawnBurst(starPt.x, starPt.y, 38, ['#fef08a', '#fbbf24', '#ef4444', '#22c55e', '#38bdf8']);
                }, 500);
            }
        }

        giftEl.addEventListener('click', openGift);
        giftEl.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openGift(e);
            }
        });
    });

    /* ======================================================================
       Controles de iluminación y sonido
       ====================================================================== */
    modeButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            setLightMode(btn.dataset.lightMode, true);
            playChime('ornament');
        });
    });

    if (powerBtn) {
        powerBtn.addEventListener('click', () => {
            setPower(!lightsOn, false);
        });
    }

    if (showBtn) {
        showBtn.addEventListener('click', runLightShow);
    }

    if (chimeToggleBtn) {
        chimeToggleBtn.addEventListener('click', () => {
            chimesEnabled = !chimesEnabled;
            chimeToggleBtn.setAttribute('aria-pressed', String(chimesEnabled));
            chimeToggleBtn.setAttribute(
                'aria-label',
                chimesEnabled ? 'Desactivar sonidos navideños del árbol' : 'Activar sonidos navideños del árbol'
            );
            chimeToggleBtn.textContent = chimesEnabled ? '🔔 Sonido: Sí' : '🔕 Sonido: No';
            if (chimesEnabled) playChime('ornament');
        });
    }

    /* ======================================================================
       Cuenta regresiva navideña dinámica (Navidad / Año Nuevo)
       ====================================================================== */
    function pad2(n) {
        return String(Math.max(0, Math.floor(n))).padStart(2, '0');
    }

    function updateCountdown() {
        if (!countdownBox || !countdownLabel || !countdownCelebration) return;
        const now = new Date();
        const year = now.getFullYear();
        const month = now.getMonth(); // 0 = enero, 11 = diciembre
        const day = now.getDate();

        // Día de Navidad (25 de diciembre)
        if (month === 11 && day === 25) {
            countdownBox.classList.add('is-holiday');
            countdownLabel.textContent = '🎄 ¡Hoy es Navidad!';
            countdownCelebration.textContent = '✨ ¡Feliz Navidad te desea Rosticería Los Gavilanes! ✨';
            return;
        }

        // Año Nuevo (1 de enero)
        if (month === 0 && day === 1) {
            countdownBox.classList.add('is-holiday');
            countdownLabel.textContent = `🎉 ¡Bienvenido ${year}!`;
            countdownCelebration.textContent = `🥂 ¡Feliz Año Nuevo ${year} de parte de Los Gavilanes! ✨`;
            return;
        }

        countdownBox.classList.remove('is-holiday');
        let target;
        if (month === 11 && day > 25) {
            target = new Date(year + 1, 0, 1, 0, 0, 0);
            countdownLabel.textContent = `🥂 Cuenta regresiva para Año Nuevo ${year + 1}`;
        } else {
            target = new Date(year, 11, 25, 0, 0, 0);
            if (now >= target) {
                target = new Date(year + 1, 11, 25, 0, 0, 0);
            }
            countdownLabel.textContent = (month === 11 && day === 24)
                ? '✨ ¡Feliz Nochebuena! Faltan para Navidad'
                : '⏳ Cuenta regresiva para Navidad';
        }

        const diff = Math.max(0, target.getTime() - now.getTime());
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

    updateCountdown();
    window.setInterval(updateCountdown, 1000);

    /* ======================================================================
       Motor de Canvas HiDPI: nieve suave, polvo dorado, ráfagas y fugaces
       ====================================================================== */
    const ctx = canvas.getContext('2d');
    let canvasW = 0;
    let canvasH = 0;
    const snowParticles = [];
    const burstParticles = [];
    const shootingStars = [];

    function resizeCanvas() {
        const rect = stage.getBoundingClientRect();
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvasW = Math.max(1, Math.round(rect.width));
        canvasH = Math.max(1, Math.round(rect.height));
        canvas.width = Math.round(canvasW * dpr);
        canvas.height = Math.round(canvasH * dpr);
        if (ctx) {
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        }
        if (!snowParticles.length) {
            for (let i = 0; i < 42; i++) {
                snowParticles.push({
                    x: Math.random() * canvasW,
                    y: Math.random() * canvasH,
                    r: 1.1 + Math.random() * 2.4,
                    vy: 0.25 + Math.random() * 0.55,
                    vx: (Math.random() - 0.5) * 0.35,
                    phase: Math.random() * Math.PI * 2,
                    gold: i % 6 === 0
                });
            }
        }
    }

    function spawnBurst(x, y, count, colors) {
        if (prefersReducedMotion || !ctx) return;
        const palette = colors || ['#fef08a', '#fbbf24', '#ffffff'];
        for (let i = 0; i < count; i++) {
            const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
            const speed = 1.4 + Math.random() * 4.2;
            burstParticles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed - 0.8,
                size: 1.8 + Math.random() * 3.1,
                life: 1,
                decay: 0.016 + Math.random() * 0.018,
                color: palette[i % palette.length],
                star: i % 3 === 0
            });
        }
        if (burstParticles.length > 260) {
            burstParticles.splice(0, burstParticles.length - 260);
        }
    }

    function spawnShootingStar() {
        if (prefersReducedMotion || !ctx || !canvasW) return;
        const fromLeft = Math.random() > 0.4;
        shootingStars.push({
            x: fromLeft ? canvasW * (0.08 + Math.random() * 0.35) : canvasW * (0.58 + Math.random() * 0.32),
            y: canvasH * (0.06 + Math.random() * 0.2),
            vx: (fromLeft ? 1 : -1) * (5.2 + Math.random() * 2.4),
            vy: 1.7 + Math.random() * 1.1,
            life: 1
        });
    }

    function drawMiniStar(x, y, r, color, alpha) {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
            const a = (i * Math.PI) / 2;
            const a2 = a + Math.PI / 4;
            const ox = x + Math.cos(a) * r;
            const oy = y + Math.sin(a) * r;
            const ix = x + Math.cos(a2) * (r * 0.35);
            const iy = y + Math.sin(a2) * (r * 0.35);
            if (i === 0) ctx.moveTo(ox, oy);
            else ctx.lineTo(ox, oy);
            ctx.lineTo(ix, iy);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
    }

    let rafId = null;

    function animate(ts) {
        rafId = window.requestAnimationFrame(animate);
        if (!ctx || !stageVisible || document.hidden) return;

        ctx.clearRect(0, 0, canvasW, canvasH);

        // Nieve suave y polvo dorado dentro de la escena
        for (let i = 0; i < snowParticles.length; i++) {
            const p = snowParticles[i];
            p.phase += 0.015;
            p.y += p.gold && lightsOn ? -p.vy * 0.55 : p.vy;
            p.x += p.vx + Math.sin(p.phase) * 0.28;

            if (p.y > canvasH + 6) {
                p.y = -6;
                p.x = Math.random() * canvasW;
            } else if (p.y < -6) {
                p.y = canvasH + 6;
                p.x = Math.random() * canvasW;
            }
            if (p.x > canvasW + 6) p.x = -6;
            else if (p.x < -6) p.x = canvasW + 6;

            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            if (p.gold && lightsOn) {
                ctx.fillStyle = `rgba(254, 240, 138, ${0.32 + 0.35 * Math.sin(p.phase * 2)})`;
            } else {
                ctx.fillStyle = lightsOn ? 'rgba(255, 255, 255, 0.58)' : 'rgba(226, 232, 240, 0.34)';
            }
            ctx.fill();
        }

        // Chispas interactivas
        for (let i = burstParticles.length - 1; i >= 0; i--) {
            const b = burstParticles[i];
            b.x += b.vx;
            b.y += b.vy;
            b.vy += 0.075;
            b.vx *= 0.985;
            b.life -= b.decay;
            if (b.life <= 0) {
                burstParticles.splice(i, 1);
                continue;
            }
            if (b.star) {
                drawMiniStar(b.x, b.y, b.size * 1.6, b.color, b.life);
            } else {
                ctx.save();
                ctx.globalAlpha = b.life;
                ctx.fillStyle = b.color;
                ctx.beginPath();
                ctx.arc(b.x, b.y, b.size, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        // Estrellas fugaces
        for (let i = shootingStars.length - 1; i >= 0; i--) {
            const s = shootingStars[i];
            s.x += s.vx;
            s.y += s.vy;
            s.life -= 0.022;
            if (s.life <= 0) {
                shootingStars.splice(i, 1);
                continue;
            }
            ctx.save();
            const grad = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 9, s.y - s.vy * 9);
            grad.addColorStop(0, `rgba(255, 251, 235, ${s.life})`);
            grad.addColorStop(0.45, `rgba(251, 191, 36, ${s.life * 0.65})`);
            grad.addColorStop(1, 'rgba(251, 191, 36, 0)');
            ctx.strokeStyle = grad;
            ctx.lineWidth = 2.6;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * 9, s.y - s.vy * 9);
            ctx.stroke();
            drawMiniStar(s.x, s.y, 4.5, '#fffbeb', s.life);
            ctx.restore();
        }

        // Modo "Al ritmo": pulso suave sincronizado con la música navideña
        if (lightsOn && currentMode === 'rhythm' && !showRunning) {
            const playing = bgMusic && !bgMusic.paused;
            const clock = playing ? bgMusic.currentTime : ts / 1000;
            const beatFreq = playing ? 3.8 : 2.1;
            const waveTier = ((clock * beatFreq) % 6) + 1;
            lightNodes.forEach((n) => {
                const dist = Math.abs(n.tier - waveTier);
                const intensity = Math.max(0.28, 1 - dist * 0.36);
                const scale = 0.85 + intensity * 0.55;
                n.halo.style.opacity = intensity.toFixed(2);
                n.halo.style.transform = `scale(${scale.toFixed(2)})`;
                n.bulb.style.opacity = (0.55 + intensity * 0.45).toFixed(2);
            });
        }
    }

    resizeCanvas();
    if (window.ResizeObserver) {
        const ro = new ResizeObserver(resizeCanvas);
        ro.observe(stage);
    } else {
        window.addEventListener('resize', resizeCanvas);
    }

    if (window.IntersectionObserver) {
        const io = new IntersectionObserver((entries) => {
            entries.forEach((entry) => {
                stageVisible = entry.isIntersecting;
            });
        }, { threshold: 0.05 });
        io.observe(stage);
    }

    // Inicialización
    applyLightColors(currentMode, 0);
    loadUserOrnaments();
    updateGiftTracker();

    if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(animate);
    }

    // Limpieza ordenada si se descarga la página
    window.addEventListener('beforeunload', () => {
        if (rafId) window.cancelAnimationFrame(rafId);
        clearShowTimers();
    });
})();
