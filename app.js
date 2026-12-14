(() => {
    const root = document.documentElement;
    root.dataset.december = 'on';

    try {
        if (localStorage.getItem('gavilanes-theme') === 'dark') {
            root.dataset.theme = 'dark';
        }
    } catch {
        // The theme toggle remains usable when browser storage is unavailable.
    }

    const themeButton = document.getElementById('themeToggle');
    if (themeButton) {
        function setTheme(isDark) {
            if (isDark) {
                root.dataset.theme = 'dark';
            } else {
                delete root.dataset.theme;
            }

            themeButton.textContent = isDark ? '☀️ Modo claro' : '🌙 Modo oscuro';
            themeButton.setAttribute('aria-label', isDark ? 'Activar tema claro' : 'Activar tema oscuro');
            themeButton.setAttribute('aria-pressed', String(isDark));
        }

        setTheme(root.dataset.theme === 'dark');

        themeButton.addEventListener('click', () => {
            const isDark = root.dataset.theme !== 'dark';
            setTheme(isDark);

            try {
                localStorage.setItem('gavilanes-theme', isDark ? 'dark' : 'light');
            } catch {
                // Keep the selected theme for this page view.
            }
        });
    }

    const mapFrame = document.querySelector('.map-container iframe');
    const mapSkeleton = document.getElementById('mapSkeleton');
    const mapFallback = document.getElementById('mapFallback');

    if (mapFrame && mapSkeleton && mapFallback) {
        let timeoutId;
        let loaded = false;

        function showMap() {
            loaded = true;
            window.clearTimeout(timeoutId);
            mapSkeleton.hidden = true;
            mapFallback.hidden = true;
            mapFrame.style.opacity = '1';
        }

        function showMapFallback() {
            if (loaded) return;
            mapSkeleton.hidden = true;
            mapFallback.hidden = false;
        }

        function startMapTimeout() {
            if (loaded || timeoutId) return;
            timeoutId = window.setTimeout(showMapFallback, 12000);
        }

        mapFrame.addEventListener('load', showMap, { once: true });

        if ('IntersectionObserver' in window) {
            const observer = new IntersectionObserver(([entry]) => {
                if (entry.isIntersecting) {
                    startMapTimeout();
                    observer.disconnect();
                }
            });
            observer.observe(mapFrame);
        } else {
            startMapTimeout();
        }
    }

    const audio = document.getElementById('bgMusic');
    const musicButton = document.getElementById('musicToggle');
    if (!audio || !musicButton) return;

    audio.volume = 0.5;
    let userPaused = false;

    function updateMusicUI(playing) {
        musicButton.classList.toggle('is-playing', playing);
        musicButton.textContent = playing ? '⏸️ Pausar música' : '▶️ Música';
        musicButton.setAttribute('aria-label', playing ? 'Pausar música de fondo' : 'Reproducir música de fondo');
        musicButton.setAttribute('aria-pressed', String(playing));
    }

    audio.addEventListener('play', () => updateMusicUI(true));
    audio.addEventListener('pause', () => updateMusicUI(false));

    function removeUnlockListeners() {
        document.removeEventListener('pointerdown', onFirstInteraction);
        document.removeEventListener('keydown', onFirstInteraction);
    }

    function tryAutoplay() {
        if (userPaused || !audio.paused) return;
        audio.play().then(removeUnlockListeners).catch(() => updateMusicUI(false));
    }

    function onFirstInteraction(event) {
        if (userPaused || event.target === musicButton || musicButton.contains(event.target)) return;
        tryAutoplay();
    }

    document.addEventListener('pointerdown', onFirstInteraction);
    document.addEventListener('keydown', onFirstInteraction);

    musicButton.addEventListener('click', () => {
        removeUnlockListeners();
        if (audio.paused) {
            userPaused = false;
            audio.play().catch(() => updateMusicUI(false));
        } else {
            userPaused = true;
            audio.pause();
        }
    });

    tryAutoplay();
})();
