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
       Configuración lógica del ciclo (acumulación + limpieza cada 2 minutos)
       ====================================================================== */
    const CLEAR_INTERVAL_MS = 120000; // Exactamente cada 2 minutos (120 segundos)
    const COL_STEP = 4;               // Resolución horizontal del banco de nieve (px)
    const TRACE_SNOW = 1.2;           // Delgada película de escarcha tras pasar la pala

    /* Crear contenedor fijo y canvas en la parte inferior sin bloquear clics */
    const stage = document.createElement('div');
    stage.id = 'snowElfStage';
    stage.className = 'snow-elf-stage';
    stage.setAttribute('aria-hidden', 'true');

    const canvas = document.createElement('canvas');
    canvas.className = 'snow-elf-canvas';
    stage.appendChild(canvas);

    const safeProbe = document.createElement('div');
    safeProbe.className = 'snow-elf-safe-probe';
    stage.appendChild(safeProbe);

    document.body.appendChild(stage);

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    /* ======================================================================
       Estado del escenario, perfil de nieve y partículas
       ====================================================================== */
    let canvasW = 0;
    let canvasH = 0;
    let cols = 0;
    let heights = new Float32Array(0);
    let profileBias = new Float32Array(0);
    let safeBottom = 0;
    let maxSnowH = 38;
    let elfScale = 1;
    let isCompact = false;

    let accumElapsedMs = 0;
    let elfDirection = 1; // Alterna: 1 (izq -> der), -1 (der -> izq)

    const landingFlakes = [];
    const tossedChunks = [];
    const breathPuffs = [];

    /* Estado lógico del duende con pala */
    const elf = {
        active: false,
        x: -80,
        dir: 1,
        phase: 'push',     // 'push' | 'toss' | 'exit'
        walkCycle: 0,
        scoopFill: 0,      // 0..1 cantidad de nieve real cargada en la pala
        pushDist: 0,
        tossProgress: 0,
        tossLaunched: false,
        prevBladeX: -80,
        breathTimer: 0,
        lean: 0.14
    };

    /* ======================================================================
       Lectura de safe-area inferior (iPhone notch/barra) y responsive
       ====================================================================== */
    function readSafeBottom() {
        const computed = window.getComputedStyle(safeProbe);
        const pb = parseFloat(computed.paddingBottom);
        return Number.isFinite(pb) ? Math.max(0, pb) : 0;
    }

    function buildProfileBias(count) {
        const arr = new Float32Array(count);
        const p1 = Math.random() * Math.PI * 2;
        const p2 = Math.random() * Math.PI * 2;
        const p3 = Math.random() * Math.PI * 2;
        for (let i = 0; i < count; i++) {
            const u = count > 1 ? i / (count - 1) : 0;
            // Ondulación natural de ventisca: ligeramente más alta en esquinas y montículos suaves
            const wave =
                0.86 +
                0.14 * Math.sin(u * Math.PI * 3.2 + p1) +
                0.09 * Math.cos(u * Math.PI * 7.1 + p2) +
                0.06 * Math.sin(u * Math.PI * 13.0 + p3) +
                0.1 * Math.pow(Math.abs(u - 0.5) * 2, 2);
            arr[i] = Math.max(0.62, Math.min(1.22, wave));
        }
        return arr;
    }

    function seedInitialSnow() {
        for (let i = 0; i < cols; i++) {
            heights[i] = (3.2 + Math.random() * 1.4) * profileBias[i];
        }
    }

    function initLandingFlakes() {
        landingFlakes.length = 0;
        const count = isCompact ? 16 : 30;
        for (let i = 0; i < count; i++) {
            landingFlakes.push({
                x: Math.random() * canvasW,
                y: Math.random() * canvasH,
                r: 1.2 + Math.random() * 1.9,
                vy: 18 + Math.random() * 24,
                vx: (Math.random() - 0.5) * 10,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    function resize() {
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        isCompact = vw <= 768 || isCoarsePointer();
        const isLandscapePhone = vh <= 500 && vw > vh;
        safeBottom = readSafeBottom();

        if (isLandscapePhone) {
            maxSnowH = 18;
            elfScale = 0.68;
            canvasH = Math.round(74 + safeBottom);
        } else if (vw <= 480) {
            maxSnowH = 24;
            elfScale = 0.78;
            canvasH = Math.round(92 + safeBottom);
        } else if (vw <= 768) {
            maxSnowH = 28;
            elfScale = 0.86;
            canvasH = Math.round(102 + safeBottom);
        } else if (vw <= 1024) {
            maxSnowH = 34;
            elfScale = 0.94;
            canvasH = Math.round(112 + safeBottom);
        } else {
            maxSnowH = 40;
            elfScale = 1.04;
            canvasH = Math.round(124 + safeBottom);
        }

        const oldHeights = heights;
        const oldCols = cols;
        canvasW = Math.max(240, vw);
        cols = Math.max(20, Math.ceil(canvasW / COL_STEP) + 1);

        const maxDpr = isCompact ? 1.5 : 2;
        const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
        canvas.style.width = `${canvasW}px`;
        canvas.style.height = `${canvasH}px`;
        canvas.width = Math.round(canvasW * dpr);
        canvas.height = Math.round(canvasH * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        profileBias = buildProfileBias(cols);
        const nextHeights = new Float32Array(cols);
        if (oldCols > 0) {
            // Conservar la nieve acumulada al girar el teléfono o redimensionar
            for (let i = 0; i < cols; i++) {
                const srcIdx = Math.min(oldCols - 1, Math.round((i / (cols - 1)) * (oldCols - 1)));
                nextHeights[i] = Math.min(maxSnowH * 1.15, oldHeights[srcIdx]);
            }
        }
        heights = nextHeights;
        if (oldCols === 0) {
            seedInitialSnow();
        }
        initLandingFlakes();
    }

    /* ======================================================================
       Física de acumulación gradual y suavizado natural del manto de nieve
       ====================================================================== */
    function depositSnowAt(x, amount) {
        const center = Math.round(x / COL_STEP);
        const radius = 4;
        for (let d = -radius; d <= radius; d++) {
            const idx = center + d;
            if (idx < 0 || idx >= cols) continue;
            const falloff = Math.cos((d / (radius + 1)) * (Math.PI / 2));
            const cap = maxSnowH * profileBias[idx];
            if (heights[idx] < cap) {
                heights[idx] = Math.min(cap, heights[idx] + amount * falloff);
            }
        }
    }

    function smoothSnow(passes) {
        for (let p = 0; p < passes; p++) {
            for (let i = 1; i < cols - 1; i++) {
                const avg = (heights[i - 1] + heights[i] * 2 + heights[i + 1]) * 0.25;
                heights[i] = heights[i] * 0.72 + avg * 0.28;
            }
        }
    }

    function accumulateSnow(dt) {
        if (elf.active) return;

        accumElapsedMs += dt * 1000;
        const progress = Math.min(1, accumElapsedMs / CLEAR_INTERVAL_MS);

        // Crecimiento uniforme + orgánico para alcanzar altura completa exactamente a los 2 minutos
        const baseGrowthRate = (maxSnowH / (CLEAR_INTERVAL_MS / 1000)) * 0.92;
        const delta = baseGrowthRate * dt;

        for (let i = 0; i < cols; i++) {
            const cap = maxSnowH * profileBias[i];
            const target = Math.min(cap, 3.2 * profileBias[i] + cap * progress);
            if (heights[i] < target) {
                const jitter = 0.85 + Math.random() * 0.3;
                heights[i] = Math.min(cap, heights[i] + delta * profileBias[i] * jitter);
            }
        }

        // Suavizado ligero para evitar picos artificiales
        if (Math.random() < 0.35) {
            smoothSnow(1);
        }

        if (accumElapsedMs >= CLEAR_INTERVAL_MS) {
            startElfClearing();
        }
    }

    /* ======================================================================
       Lógica del Duende con Pala: Empujar -> Llenar pala -> Lanzar nieve
       ====================================================================== */
    function getBladeOffsetX() {
        return 46 * elfScale;
    }

    function getGroundY() {
        return canvasH - Math.round(safeBottom * 0.55);
    }

    function startElfClearing() {
        elf.active = true;
        elf.dir = elfDirection;
        elfDirection = -elfDirection; // Siguiente pasada vendrá del lado opuesto

        const margin = 64 * elfScale;
        elf.x = elf.dir === 1 ? -margin : canvasW + margin;
        elf.phase = 'push';
        elf.walkCycle = 0;
        elf.scoopFill = 0;
        elf.pushDist = 0;
        elf.tossProgress = 0;
        elf.tossLaunched = false;
        elf.prevBladeX = elf.x + elf.dir * getBladeOffsetX();
        elf.breathTimer = 0.6;
        elf.lean = 0.14;
    }

    function spawnShovelScrapeSparks(x, y, dir, intensity) {
        const count = Math.min(4, Math.max(1, Math.round(intensity * 2)));
        for (let i = 0; i < count; i++) {
            tossedChunks.push({
                x: x + (Math.random() - 0.5) * 6,
                y: y - 2 - Math.random() * 5,
                vx: dir * (16 + Math.random() * 32),
                vy: -(24 + Math.random() * 44),
                r: 1.4 + Math.random() * 2.1,
                alpha: 0.9,
                decay: 1.5 + Math.random() * 0.8
            });
        }
    }

    function launchShoveledSnow(bladeX, bladeY, dir, fill) {
        const baseCount = isCompact ? 12 : 20;
        const count = Math.max(8, Math.round(baseCount * (0.45 + fill * 0.7)));
        for (let i = 0; i < count; i++) {
            const isChunk = i % 3 === 0;
            // Lanza la nieve con impulso ágil hacia arriba y adelante en arco parabólico
            const speedX = dir * (70 + Math.random() * 115);
            const speedY = -(135 + Math.random() * 115);
            tossedChunks.push({
                x: bladeX + (Math.random() - 0.5) * 12 * elfScale,
                y: bladeY - 4 - Math.random() * 8 * elfScale,
                vx: speedX,
                vy: speedY,
                r: isChunk ? (2.8 + Math.random() * 2.6) * elfScale : (1.5 + Math.random() * 1.6) * elfScale,
                alpha: 0.96,
                decay: 1.0 + Math.random() * 0.5
            });
        }
        const cap = isCompact ? 75 : 140;
        if (tossedChunks.length > cap) {
            tossedChunks.splice(0, tossedChunks.length - cap);
        }
    }

    function spawnBreathPuff() {
        const groundY = getGroundY();
        const mouthX = elf.x + elf.dir * (11 * elfScale);
        const mouthY = groundY - 43 * elfScale;
        breathPuffs.push({
            x: mouthX,
            y: mouthY,
            vx: elf.dir * (12 + Math.random() * 8),
            vy: -(10 + Math.random() * 8),
            r: 2.2 * elfScale,
            alpha: 0.55
        });
    }

    function clearSnowUnderBlade(fromX, toX) {
        const startCol = Math.max(0, Math.min(cols - 1, Math.floor(Math.min(fromX, toX) / COL_STEP)));
        const endCol = Math.max(0, Math.min(cols - 1, Math.ceil(Math.max(fromX, toX) / COL_STEP)));
        let removedTotal = 0;

        for (let i = startCol; i <= endCol; i++) {
            const h = heights[i];
            if (h > TRACE_SNOW) {
                const taken = h - TRACE_SNOW;
                heights[i] = TRACE_SNOW;
                removedTotal += taken;
            }
        }

        // Acumular una pequeña onda de nieve justo delante de la pala al empujar
        if (removedTotal > 0.5) {
            const frontCol = Math.round(toX / COL_STEP) + elf.dir * 2;
            const waveAdd = Math.min(4.5, removedTotal * 0.08);
            for (let k = 0; k < 3; k++) {
                const idx = frontCol + elf.dir * k;
                if (idx >= 0 && idx < cols) {
                    const cap = maxSnowH * 1.28;
                    heights[idx] = Math.min(cap, heights[idx] + waveAdd * (1 - k * 0.3));
                }
            }
        }

        return removedTotal;
    }

    function hasSnowAhead() {
        const bladeX = elf.x + elf.dir * getBladeOffsetX();
        if (elf.dir === 1) {
            const startCol = Math.max(0, Math.floor(bladeX / COL_STEP));
            for (let i = startCol; i < cols; i++) {
                if (heights[i] > TRACE_SNOW + 1) return true;
            }
            return false;
        }
        const endCol = Math.min(cols - 1, Math.ceil(bladeX / COL_STEP));
        for (let i = endCol; i >= 0; i--) {
            if (heights[i] > TRACE_SNOW + 1) return true;
        }
        return false;
    }

    function updateElf(dt) {
        if (!elf.active) return;

        const groundY = getGroundY();
        const bladeOffset = getBladeOffsetX();
        const walkSpeed = (isCompact ? 148 : 210) * elfScale;

        // Vaho frío al respirar mientras trabaja rápido
        elf.breathTimer -= dt;
        if (elf.breathTimer <= 0 && elf.x > 10 && elf.x < canvasW - 10) {
            spawnBreathPuff();
            elf.breathTimer = 0.95 + Math.random() * 0.65;
        }

        if (elf.phase === 'push') {
            const bladeX = elf.x + elf.dir * bladeOffset;
            const colAtBlade = Math.max(0, Math.min(cols - 1, Math.round(bladeX / COL_STEP)));
            const snowDepth = heights[colAtBlade] || 0;

            // Empuja con agilidad y paso rápido a través de la nieve
            const resistance = snowDepth > TRACE_SNOW + 3 ? 0.88 : 1.12;
            const step = walkSpeed * resistance * dt;
            elf.x += elf.dir * step;
            elf.walkCycle += dt * (snowDepth > TRACE_SNOW + 3 ? 16.5 : 19.5);
            elf.lean += ((snowDepth > TRACE_SNOW + 3 ? 0.25 : 0.12) - elf.lean) * Math.min(1, dt * 12);

            const newBladeX = elf.x + elf.dir * bladeOffset;
            const removed = clearSnowUnderBlade(elf.prevBladeX, newBladeX);
            elf.prevBladeX = newBladeX;

            if (removed > 0.2) {
                elf.pushDist += step;
                // Capacidad mayor para barrer tramos largos con menos pausas
                const scoopCapacity = Math.max(190, maxSnowH * (isCompact ? 11 : 15));
                elf.scoopFill = Math.min(1, elf.scoopFill + removed / scoopCapacity);

                if (Math.random() < 0.55) {
                    spawnShovelScrapeSparks(newBladeX, groundY, elf.dir, Math.min(2.5, removed / 14));
                }
            }

            // Cuando la pala se llena o completa un tramo ágil, avienta la nieve rápido
            const maxPushDist = (isCompact ? 115 : 195) * elfScale;
            const reachedFarEdge = elf.dir === 1 ? newBladeX >= canvasW + 4 : newBladeX <= -4;

            if ((elf.scoopFill >= 0.88 || (elf.scoopFill >= 0.3 && elf.pushDist >= maxPushDist)) && !reachedFarEdge) {
                elf.phase = 'toss';
                elf.tossProgress = 0;
                elf.tossLaunched = false;
                elf.pushDist = 0;
            } else if (reachedFarEdge || !hasSnowAhead()) {
                if (elf.scoopFill >= 0.15) {
                    elf.phase = 'toss';
                    elf.tossProgress = 0;
                    elf.tossLaunched = false;
                    elf.pushDist = 0;
                } else {
                    elf.phase = 'exit';
                }
            }
        } else if (elf.phase === 'toss') {
            // Lanzamiento súper ágil y fluido (~0.26s)
            elf.tossProgress += dt / 0.26;
            const p = Math.min(1, elf.tossProgress);
            if (p < 0.45) {
                elf.x += elf.dir * walkSpeed * 0.16 * dt;
            }
            const targetLean = p < 0.45 ? 0.26 - p * 0.78 : -0.09 + (p - 0.45) * 0.4;
            elf.lean += (targetLean - elf.lean) * Math.min(1, dt * 18);

            // En el punto más alto del impulso lanza los trozos de nieve al aire
            if (!elf.tossLaunched && p >= 0.44) {
                elf.tossLaunched = true;
                const launchX = elf.x + elf.dir * (38 * elfScale);
                const launchY = groundY - 26 * elfScale;
                launchShoveledSnow(launchX, launchY, elf.dir, elf.scoopFill);
                elf.scoopFill = 0;
            }

            if (p >= 1) {
                elf.prevBladeX = elf.x + elf.dir * bladeOffset;
                elf.phase = hasSnowAhead() ? 'push' : 'exit';
            }
        } else if (elf.phase === 'exit') {
            // Sale trotando alegremente tras dejar todo limpio
            elf.x += elf.dir * walkSpeed * 1.35 * dt;
            elf.walkCycle += dt * 21;
            elf.lean += (0.08 - elf.lean) * Math.min(1, dt * 12);

            // Limpia cualquier copo rezagado en la orilla
            const newBladeX = elf.x + elf.dir * bladeOffset;
            clearSnowUnderBlade(elf.prevBladeX, newBladeX);
            elf.prevBladeX = newBladeX;

            const exitMargin = 85 * elfScale;
            const exited = elf.dir === 1 ? elf.x > canvasW + exitMargin : elf.x < -exitMargin;
            if (exited) {
                elf.active = false;
                accumElapsedMs = 0;
                // Asegurar limpieza homogénea antes de comenzar el nuevo ciclo de 2 minutos
                for (let i = 0; i < cols; i++) {
                    heights[i] = Math.min(heights[i], TRACE_SNOW);
                }
            }
        }
    }

    /* ======================================================================
       Actualización de partículas (copos que aterrizan, nieve lanzada y vaho)
       ====================================================================== */
    function updateParticles(dt) {
        const groundY = getGroundY();

        // Copos que caen dentro de la franja inferior y depositan nieve donde aterrizan
        for (let i = 0; i < landingFlakes.length; i++) {
            const f = landingFlakes[i];
            f.phase += dt * 2.2;
            f.y += f.vy * dt;
            f.x += (f.vx + Math.sin(f.phase) * 14) * dt;

            if (f.x < -4) f.x = canvasW + 4;
            if (f.x > canvasW + 4) f.x = -4;

            const col = Math.max(0, Math.min(cols - 1, Math.round(f.x / COL_STEP)));
            const surfaceY = groundY - (heights[col] || 0);
            if (f.y >= surfaceY) {
                if (!elf.active) {
                    depositSnowAt(f.x, 0.22);
                }
                f.y = -4 - Math.random() * 20;
                f.x = Math.random() * canvasW;
            }
        }

        // Trozos y polvo de nieve lanzados por la pala del duende
        for (let i = tossedChunks.length - 1; i >= 0; i--) {
            const c = tossedChunks[i];
            c.x += c.vx * dt;
            c.y += c.vy * dt;
            c.vy += 310 * dt; // Gravedad realista
            c.vx *= 0.992;
            c.alpha -= c.decay * dt;
            if (c.alpha <= 0 || c.y > canvasH + 10) {
                tossedChunks.splice(i, 1);
            }
        }

        // Vaho frío del duende
        for (let i = breathPuffs.length - 1; i >= 0; i--) {
            const b = breathPuffs[i];
            b.x += b.vx * dt;
            b.y += b.vy * dt;
            b.r += 5.5 * elfScale * dt;
            b.alpha -= 0.72 * dt;
            if (b.alpha <= 0) {
                breathPuffs.splice(i, 1);
            }
        }
    }

    /* ======================================================================
       Dibujo del banco de nieve acumulado (Modo claro y Modo oscuro)
       ====================================================================== */
    function drawSnowbank() {
        if (cols < 2) return;
        const isDark = root.dataset.theme === 'dark';
        const groundY = getGroundY();

        // Verificar si hay suficiente nieve para dibujar
        let maxH = 0;
        for (let i = 0; i < cols; i++) {
            if (heights[i] > maxH) maxH = heights[i];
        }
        if (maxH < 0.6) return;

        ctx.save();
        ctx.beginPath();
        ctx.moveTo(0, canvasH);
        ctx.lineTo(0, groundY - heights[0]);

        for (let i = 1; i < cols - 1; i++) {
            const xCurr = i * COL_STEP;
            const yCurr = groundY - heights[i];
            const xNext = (i + 1) * COL_STEP;
            const yNext = groundY - heights[i + 1];
            const midX = (xCurr + xNext) * 0.5;
            const midY = (yCurr + yNext) * 0.5;
            ctx.quadraticCurveTo(xCurr, yCurr, midX, midY);
        }

        ctx.lineTo(canvasW, groundY - heights[cols - 1]);
        ctx.lineTo(canvasW, canvasH);
        ctx.closePath();

        const grad = ctx.createLinearGradient(0, groundY - maxH - 4, 0, canvasH);
        if (isDark) {
            grad.addColorStop(0, '#f8fafc');
            grad.addColorStop(0.35, '#e2e8f0');
            grad.addColorStop(0.85, '#cbd5e1');
            grad.addColorStop(1, '#94a3b8');
        } else {
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.42, '#f1f5f9');
            grad.addColorStop(0.85, '#e2e8f0');
            grad.addColorStop(1, '#cbd5e1');
        }
        ctx.fillStyle = grad;
        ctx.fill();

        // Contorno superior sutil para que destaque sobre fondos claros y oscuros
        ctx.beginPath();
        ctx.moveTo(0, groundY - heights[0]);
        for (let i = 1; i < cols - 1; i++) {
            const xCurr = i * COL_STEP;
            const yCurr = groundY - heights[i];
            const xNext = (i + 1) * COL_STEP;
            const yNext = groundY - heights[i + 1];
            ctx.quadraticCurveTo(xCurr, yCurr, (xCurr + xNext) * 0.5, (yCurr + yNext) * 0.5);
        }
        ctx.lineTo(canvasW, groundY - heights[cols - 1]);
        ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.85)' : 'rgba(148, 163, 184, 0.52)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        // Destellos sutiles sobre la nieve acumulada
        ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.95)';
        for (let i = 3; i < cols - 3; i += 11) {
            const h = heights[i];
            if (h > 8) {
                const sx = i * COL_STEP;
                const sy = groundY - h * 0.52;
                ctx.beginPath();
                ctx.arc(sx, sy, 1.3, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        ctx.restore();
    }

    /* ======================================================================
       Dibujo detallado y articulado del Duende Navideño con Pala
       ====================================================================== */
    function drawElf() {
        if (!elf.active) return;

        const groundY = getGroundY();
        const s = elfScale;
        const step = Math.sin(elf.walkCycle);
        const bob = elf.phase === 'toss' ? 0 : Math.abs(Math.cos(elf.walkCycle)) * 2.2;

        // Curva de levantamiento de la pala durante 'toss'
        let shovelLift = 0;
        if (elf.phase === 'toss') {
            const p = Math.min(1, elf.tossProgress);
            if (p < 0.48) {
                const u = p / 0.48;
                shovelLift = Math.sin(u * (Math.PI / 2));
            } else {
                const u = (p - 0.48) / 0.52;
                shovelLift = Math.cos(u * (Math.PI / 2));
            }
        } else if (elf.phase === 'exit') {
            shovelLift = 0.25;
        }

        ctx.save();
        ctx.translate(elf.x, groundY);
        ctx.scale(elf.dir * s, s);

        // Sombra suave sobre el suelo limpio
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.ellipse(2, 1.2, 16, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Helper para dibujar pierna con media a rayas y bota puntiaguda
        function drawLeg(hipX, swing, isFront) {
            const footX = hipX + swing * 7.5;
            const liftY = Math.max(0, -swing * (isFront ? 1 : -1)) * 2.8;
            const footY = -liftY;

            // Media roja y blanca
            ctx.strokeStyle = isFront ? '#dc2626' : '#991b1b';
            ctx.lineWidth = 5.4;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(hipX, -19 - bob);
            ctx.lineTo(footX, footY - 5);
            ctx.stroke();

            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = 4.6;
            ctx.setLineDash([2.8, 3.2]);
            ctx.beginPath();
            ctx.moveTo(hipX, -19 - bob);
            ctx.lineTo(footX, footY - 5);
            ctx.stroke();
            ctx.setLineDash([]);

            // Bota de duende con punta rizada
            ctx.save();
            ctx.translate(footX, footY);
            ctx.fillStyle = isFront ? '#14532d' : '#052e16';
            ctx.beginPath();
            ctx.moveTo(-4, -6);
            ctx.lineTo(3, -6);
            ctx.quadraticCurveTo(9, -6, 12, -9.5); // Punta curva navideña
            ctx.quadraticCurveTo(10, -2, 6, -1);
            ctx.lineTo(-4.5, -1);
            ctx.closePath();
            ctx.fill();

            // Cascabelito dorado en la punta de la bota
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(11.6, -9.4, 1.6, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }

        // Pierna trasera
        drawLeg(-3, -step, false);

        // Coordenadas de los puntos clave de la pala (en espacio local del duende)
        const bladeTipX = 43 - shovelLift * 5;
        const bladeTipY = -shovelLift * 28;
        const bladeHeelX = 28 - shovelLift * 2;
        const bladeHeelY = -10 - shovelLift * 22;
        const gripTopX = -5 + shovelLift * 4;
        const gripTopY = -31 - bob - shovelLift * 5;
        const gripMidX = 12 + shovelLift * 2;
        const gripMidY = -21 - bob - shovelLift * 13;

        // Brazo trasero conectado desde el hombro hasta la empuñadura superior
        const backShoulderX = -2 + Math.sin(elf.lean) * 13;
        const backShoulderY = -33 - bob;
        ctx.strokeStyle = '#14532d';
        ctx.lineWidth = 4.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(backShoulderX, backShoulderY);
        ctx.lineTo(gripTopX, gripTopY);
        ctx.stroke();

        // Pierna delantera
        drawLeg(3, step, true);

        // Torso inclinado lógicamente según esfuerzo
        ctx.save();
        ctx.translate(0, -20 - bob);
        ctx.rotate(elf.lean);

        // Cola ondeante de la bufanda roja detrás
        const scarfWave = Math.sin(elf.walkCycle * 1.4) * 2.5;
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(-6, -15);
        ctx.quadraticCurveTo(-16, -14 + scarfWave, -22, -9 + scarfWave);
        ctx.lineTo(-20, -5 + scarfWave);
        ctx.quadraticCurveTo(-14, -9 + scarfWave, -5, -10);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-19, -7.5 + scarfWave);
        ctx.lineTo(-17, -6 + scarfWave);
        ctx.stroke();

        // Túnica navideña verde
        const coatGrad = ctx.createLinearGradient(-10, -18, 10, 4);
        coatGrad.addColorStop(0, '#22c55e');
        coatGrad.addColorStop(0.55, '#15803d');
        coatGrad.addColorStop(1, '#14532d');
        ctx.fillStyle = coatGrad;
        ctx.beginPath();
        ctx.moveTo(-8, -17);
        ctx.lineTo(8, -17);
        ctx.lineTo(11, 2);
        // Borde dentado clásico de duende
        ctx.lineTo(6.5, -1);
        ctx.lineTo(3, 3);
        ctx.lineTo(-0.5, -1);
        ctx.lineTo(-4.5, 3);
        ctx.lineTo(-8, -0.5);
        ctx.lineTo(-11, 2);
        ctx.closePath();
        ctx.fill();

        // Cinturón negro con hebilla dorada
        ctx.fillStyle = '#1f2937';
        ctx.fillRect(-9.2, -6.5, 18.4, 4.2);
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 1.6;
        ctx.strokeRect(0.5, -6.8, 5.2, 4.8);

        // Cuello blanco de peluche + bufanda roja (compatible con Safari/iOS 14+)
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(0.5, -17, 9, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(-5.3, -19.5);
        ctx.lineTo(6.3, -19.5);
        ctx.quadraticCurveTo(8.5, -19.5, 8.5, -17.3);
        ctx.quadraticCurveTo(8.5, -15.1, 6.3, -15.1);
        ctx.lineTo(-5.3, -15.1);
        ctx.quadraticCurveTo(-7.5, -15.1, -7.5, -17.3);
        ctx.quadraticCurveTo(-7.5, -19.5, -5.3, -19.5);
        ctx.closePath();
        ctx.fill();

        // Cabeza, oreja puntiaguda, rostro y gorro de duende
        ctx.save();
        ctx.translate(1.5, -26.5);

        // Oreja puntiaguda de duende
        ctx.fillStyle = '#fbd3b6';
        ctx.beginPath();
        ctx.moveTo(-8, -1);
        ctx.lineTo(-14.5, -4);
        ctx.lineTo(-8.5, 3.5);
        ctx.closePath();
        ctx.fill();

        // Rostro cálido
        ctx.fillStyle = '#fde2c8';
        ctx.beginPath();
        ctx.arc(0, 0, 9.6, 0, Math.PI * 2);
        ctx.fill();

        // Mejilla sonrosada por el frío
        ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
        ctx.beginPath();
        ctx.arc(4.8, 2.2, 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Naricita alegre
        ctx.fillStyle = '#f5b895';
        ctx.beginPath();
        ctx.arc(9.4, 0.6, 1.8, 0, Math.PI * 2);
        ctx.fill();

        // Ojo brillante
        ctx.fillStyle = '#1f2937';
        ctx.beginPath();
        ctx.arc(4.6, -1.6, 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(5.1, -2.1, 0.55, 0, Math.PI * 2);
        ctx.fill();

        // Sonrisa (esfuerzo contento al aventar nieve)
        ctx.strokeStyle = '#991b1b';
        ctx.lineWidth = 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (elf.phase === 'toss') {
            ctx.arc(5.6, 3.2, 1.8, 0, Math.PI * 2);
        } else {
            ctx.arc(4.5, 2.2, 3.2, 0.15, Math.PI * 0.72);
        }
        ctx.stroke();

        // Gorro largo verde navideño doblado hacia atrás
        const hatBounce = Math.sin(elf.walkCycle * 1.2) * 1.8 - shovelLift * 2.5;
        ctx.fillStyle = '#16a34a';
        ctx.beginPath();
        ctx.moveTo(-9.5, -5);
        ctx.quadraticCurveTo(-4, -20, 7, -8);
        ctx.quadraticCurveTo(-5, -24, -19, -15 + hatBounce);
        ctx.quadraticCurveTo(-13, -8, -9.5, -5);
        ctx.closePath();
        ctx.fill();

        // Franja roja del gorro
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(-9.2, -5.5);
        ctx.quadraticCurveTo(0, -9.5, 8.6, -5.2);
        ctx.stroke();

        // Borde blanco afelpado del gorro
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(-0.2, -5.8, 10.6, 3.3, -0.06, 0, Math.PI * 2);
        ctx.fill();

        // Cascabel dorado en la punta del gorro
        ctx.fillStyle = '#fbbf24';
        ctx.strokeStyle = '#b45309';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(-19.6, -14.8 + hatBounce, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore(); // fin cabeza
        ctx.restore(); // fin torso

        // ====================================================================
        // PALA DE NIEVE (Mango de madera, empuñadura, hoja roja metálica y nieve)
        // ====================================================================
        ctx.save();

        // Mango de madera desde empuñadura trasera hasta cuello de la pala
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 3.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(gripTopX, gripTopY);
        ctx.lineTo(bladeHeelX, bladeHeelY);
        ctx.stroke();

        // Brillo ligero en el mango
        ctx.strokeStyle = '#d97706';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(gripTopX + 1, gripTopY - 0.6);
        ctx.lineTo(bladeHeelX, bladeHeelY - 0.6);
        ctx.stroke();

        // Empuñadura en D (agarre superior)
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(gripTopX - 2.5, gripTopY - 1.5, 3.4, 0, Math.PI * 2);
        ctx.stroke();

        // Hoja curva de la pala de nieve
        const bladeAngle = Math.atan2(bladeTipY - bladeHeelY, bladeTipX - bladeHeelX) - 0.56 - shovelLift * 0.32;
        ctx.save();
        ctx.translate(bladeHeelX, bladeHeelY);
        ctx.rotate(bladeAngle);

        // Nieve REAL cargada dentro de la pala (crece conforme limpia)
        if (elf.scoopFill > 0.04) {
            const moundH = 4 + elf.scoopFill * 12;
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = '#cbd5e1';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(1, 5);
            ctx.quadraticCurveTo(6, -moundH, 13, -moundH * 0.65);
            ctx.quadraticCurveTo(18, -moundH * 0.2, 18.5, 7);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
        }

        // Cuerpo rojo de la hoja de pala
        const bladeGrad = ctx.createLinearGradient(0, -4, 18, 12);
        bladeGrad.addColorStop(0, '#ef4444');
        bladeGrad.addColorStop(1, '#991b1b');
        ctx.fillStyle = bladeGrad;
        ctx.beginPath();
        ctx.moveTo(-1, -1);
        ctx.quadraticCurveTo(2, 9, 19, 8.5);
        ctx.lineTo(17.5, 12.2);
        ctx.quadraticCurveTo(0, 13, -3.5, 2.5);
        ctx.closePath();
        ctx.fill();

        // Borde metálico raspador en la punta de la pala
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(15.2, 8.3, 4.2, 3.8);

        ctx.restore(); // fin hoja pala
        ctx.restore(); // fin pala

        // Brazo delantero + manopla roja sujetando el mango con firmeza
        const shoulderX = 3 + Math.sin(elf.lean) * 14;
        const shoulderY = -33 - bob;
        ctx.strokeStyle = '#16a34a';
        ctx.lineWidth = 5.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.quadraticCurveTo((shoulderX + gripMidX) * 0.5 - 1, (shoulderY + gripMidY) * 0.5 + 3, gripMidX, gripMidY);
        ctx.stroke();

        // Manoplas rojas en ambos agarres
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.arc(gripMidX, gripMidY, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(gripTopX, gripTopY, 3.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    }

    /* ======================================================================
       Dibujo de partículas (copos, nieve lanzada y vaho)
       ====================================================================== */
    function drawParticles() {
        const isDark = root.dataset.theme === 'dark';

        // Copos cayendo en la zona inferior
        ctx.fillStyle = isDark ? 'rgba(255, 255, 255, 0.78)' : 'rgba(255, 255, 255, 0.92)';
        for (let i = 0; i < landingFlakes.length; i++) {
            const f = landingFlakes[i];
            ctx.beginPath();
            ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
            ctx.fill();
        }

        // Trozos de nieve lanzados por la pala
        for (let i = 0; i < tossedChunks.length; i++) {
            const c = tossedChunks[i];
            ctx.save();
            ctx.globalAlpha = Math.max(0, c.alpha);
            ctx.fillStyle = '#ffffff';
            ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.35)' : 'rgba(148, 163, 184, 0.55)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(c.x, c.y, c.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
        }

        // Vaho frío del duende
        for (let i = 0; i < breathPuffs.length; i++) {
            const b = breathPuffs[i];
            ctx.save();
            ctx.globalAlpha = Math.max(0, b.alpha);
            ctx.fillStyle = '#f8fafc';
            ctx.beginPath();
            ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    /* ======================================================================
       Bucle de animación optimizado (20fps en reposo, 60fps con el duende)
       ====================================================================== */
    let lastTs = 0;
    let lastDrawTs = 0;
    let rafId = null;

    function tick(ts) {
        rafId = window.requestAnimationFrame(tick);
        if (document.hidden) {
            lastTs = ts;
            return;
        }
        if (!lastTs) {
            lastTs = ts;
            lastDrawTs = ts;
        }

        const dt = Math.min(0.1, (ts - lastTs) / 1000);
        lastTs = ts;

        accumulateSnow(dt);
        updateElf(dt);
        updateParticles(dt);

        // Ahorro de batería en celulares: 60fps cuando el duende paleo/nieve vuela, ~20fps en acumulación lenta
        const needsHighFps = elf.active || tossedChunks.length > 0 || breathPuffs.length > 0;
        const minFrameMs = needsHighFps ? 0 : (isCompact ? 55 : 42);
        if (ts - lastDrawTs < minFrameMs) return;
        lastDrawTs = ts;

        ctx.clearRect(0, 0, canvasW, canvasH);
        drawSnowbank();
        drawElf();
        drawParticles();
    }

    /* Inicialización */
    resize();

    let resizeTimer = null;
    window.addEventListener('resize', () => {
        if (resizeTimer) window.clearTimeout(resizeTimer);
        resizeTimer = window.setTimeout(resize, 120);
    }, { passive: true });

    if (prefersReducedMotion) {
        // Respetar preferencia de movimiento reducido mostrando solo un borde nevado estático suave
        const drawStatic = () => {
            for (let i = 0; i < cols; i++) {
                heights[i] = Math.min(maxSnowH * 0.45, 12 * profileBias[i]);
            }
            ctx.clearRect(0, 0, canvasW, canvasH);
            drawSnowbank();
        };
        drawStatic();
        if (window.MutationObserver) {
            new MutationObserver(drawStatic).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
        }
    } else {
        rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('beforeunload', () => {
        if (rafId) window.cancelAnimationFrame(rafId);
    });
})();
