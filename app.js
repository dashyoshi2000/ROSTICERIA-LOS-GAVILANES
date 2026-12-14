(() => {
    const root = document.documentElement;
    const themeButton = document.getElementById('themeToggle');
    const mapFrame = document.querySelector('.map-container iframe');
    const mapSkeleton = document.getElementById('mapSkeleton');
    const mapFallback = document.getElementById('mapFallback');

    try {
        if (localStorage.getItem('gavilanes-theme') === 'dark') {
            root.dataset.theme = 'dark';
        }
    } catch {
        // The theme toggle remains usable when browser storage is unavailable.
    }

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

    if (!mapFrame || !mapSkeleton || !mapFallback) return;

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
})();
