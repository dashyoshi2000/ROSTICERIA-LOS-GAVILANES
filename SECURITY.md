# Seguridad, Cloudflare y Análisis SAST (OWASP Top 10) — Rosticería Los Gavilanes

> Todos los archivos existentes (`index.html`, imágenes y audio) se mantuvieron **sin modificaciones**.

---

## 1. Claves y secretos en variables de entorno
- **Estado actual:** Se revisó todo el código del sitio (`index.html`) y **no contiene ninguna clave, token, contraseña ni credencial**.
- **Protección de repositorio y despliegue:**
  - `.gitignore` bloquea `.env`, `.env.*`, `.dev.vars`, `*.pem` y `*.key` para evitar subidas accidentales a Git.
  - `.env.example` documenta las variables para despliegues o futuros endpoints de servidor.
  - `.assetsignore` evita que `.env*`, `code_editor.xml` y documentación interna se publiquen en Cloudflare Pages.
- **Regla si agregas backend (Cloudflare Workers / Pages Functions):**
  - Guarda los secretos en el servidor con `npx wrangler secret put NOMBRE` o en **Cloudflare Dashboard → Workers & Pages → Settings → Variables and Secrets (Secret)**.
  - El navegador nunca debe contener claves privadas; solo debe llamar a tu endpoint propio.

---

## 2. Preparación del dominio en Cloudflare

### A. DNS y despliegue
1. Agrega tu dominio en Cloudflare y cambia los nameservers en tu registrador.
2. En **DNS → Records**, asegúrate de que `@` (raíz) y `www` estén con **Proxy status = Proxied (nube naranja)**.
3. Si despliegas en **Cloudflare Pages**, sube esta carpeta (el archivo `_headers` y `.assetsignore` se aplican automáticamente).
4. En **Rules → Redirect Rules**, redirige `www.tudominio.com` → `https://tudominio.com` (301) para evitar contenido duplicado.
5. Activa **DNS → Settings → DNSSEC**.

### B. HTTPS obligatorio y TLS
1. **SSL/TLS → Overview**: selecciona **Full (strict)**.
2. **SSL/TLS → Edge Certificates**:
   - **Always Use HTTPS**: `On`
   - **Automatic HTTPS Rewrites**: `On`
   - **Minimum TLS Version**: `TLS 1.2`
   - **TLS 1.3**: `On`
   - **HTTP Strict Transport Security (HSTS)**: activar con `Max Age = 12 months (31536000)`, `Apply to subdomains = On`, `No-Sniff = On` (habilita `Preload` solo cuando confirmes que todos tus subdominios funcionan con HTTPS).

### C. WAF (Web Application Firewall)
En **Security → WAF**:
1. **Managed rules**: activa **Cloudflare Managed Ruleset** y **Cloudflare OWASP Core Ruleset** (acción inicial `Managed Challenge` para validar que no haya falsos positivos).
2. **Custom rules** — bloquear métodos HTTP innecesarios (el sitio es estático):
   - Expresión: `(not http.request.method in {"GET" "HEAD" "OPTIONS"})`
   - Acción: `Block`
3. **Rate limiting rules** — mitigar ráfagas/abuso:
   - Expresión: `(http.host eq "tudominio.com")`
   - Umbral: `100 peticiones en 10 segundos` por IP → Acción: `Block` (10 min).

### D. Protección contra bots y extras
1. **Security → Bots**: activa **Bot Fight Mode** (plan Free) o **Super Bot Fight Mode** (plan Pro).
2. **Security → Settings**:
   - **Security Level**: `Medium`
   - **Browser Integrity Check**: `On`
3. **Speed → Optimization**: mantén **Rocket Loader = Off** y **Scrape Shield → Email Address Obfuscation = Off** para que Cloudflare no inyecte scripts inline que la CSP estricta bloquearía.
4. **Scrape Shield → Hotlink Protection**: `On` (evita que otros sitios roben ancho de banda usando tu imagen y `musica_navidad.mp3`).
5. Si en el futuro agregas formularios de pedido, protege el envío con **Cloudflare Turnstile** (clave de sitio en el frontend, clave secreta en el Worker/servidor).

---

## 3. Cabeceras de seguridad (CSP y HSTS)

Las cabeceras ya están definidas en [`_headers`](_headers) para Cloudflare Pages:
- **`Strict-Transport-Security`**: `max-age=31536000; includeSubDomains; preload`
- **`Content-Security-Policy`**:
  - `script-src 'self'` + los **hashes SHA-256 exactos** de los 3 `<script>` de `index.html` (sin `'unsafe-inline'` para JavaScript).
  - `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com` (permite los estilos actuales y las variables inline de la nieve/luces sin tocar `index.html`).
  - `font-src https://fonts.gstatic.com`, `img-src 'self' data:`, `media-src 'self'`, `connect-src 'self'`.
  - `frame-src https://maps.google.com https://www.google.com` (solo el mapa embebido).
  - `frame-ancestors 'none'`, `base-uri 'none'`, `form-action 'none'`, `object-src 'none'`, `upgrade-insecure-requests`.
- **Adicionales**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `COOP`, `CORP`.

> **Importante:**
> - Si alojas el sitio fuera de Cloudflare Pages (por ejemplo, en otro hosting detrás del proxy de Cloudflare), copia las mismas cabeceras en **Cloudflare Dashboard → Rules → Transform Rules → Modify Response Header**.
> - Si en el futuro modificas alguno de los `<script>` dentro de `index.html`, deberás recalcular su hash `sha256-...` en `_headers` (o mover el JS a un archivo `.js` externo).
> - Tras desplegar, valida tus cabeceras en https://securityheaders.com y https://observatory.mozilla.org.

---

## 4. Análisis SAST y OWASP Top 10 (2021)

**Alcance analizado:** `index.html` (757 líneas, 37,960 bytes) y archivos de la carpeta del proyecto.
**Patrones SAST escaneados:** `innerHTML`, `outerHTML`, `document.write`, `eval()`, `new Function`, `setTimeout/setInterval` con strings, `javascript:`, handlers inline `on*=`, enlaces `http://`, `target="_blank"` sin `noopener`, `<iframe>`, `localStorage`/`document.cookie` y patrones de credenciales/secretos (`api_key`, `token`, `secret`, `AIza`, `AKIA`, `BEGIN`, etc.).

**Puntos positivos verificados en el código actual:**
- Cero usos de `innerHTML`, `outerHTML`, `document.write`, `eval` o handlers `onclick=`.
- Las actualizaciones de DOM usan `textContent`, `setAttribute` y `dataset`.
- El enlace externo con `target="_blank"` (línea 577) ya incluye `rel="noopener noreferrer"`.
- No existen claves, tokens ni credenciales hardcodeadas.

### Matriz OWASP Top 10 (2021) — Hallazgos y arreglos

| # | Categoría OWASP | Severidad | Hallazgo en tu código / proyecto | Arreglo |
|---|---|---|---|---|
| **A01** | **Broken Access Control** | Media | `code_editor.xml` (archivo de MySQL Workbench de 42 KB) y `rosticeria_real_bg.png` (no usada) están en la raíz del proyecto; al desplegar la carpeta completa quedarían expuestos públicamente. | **Mitigado sin tocar existentes:** excluidos del despliegue en `.assetsignore`. **Recomendado:** eliminar o sacar `code_editor.xml` de esta carpeta. |
| **A02** | **Cryptographic Failures** | Media | Sin HSTS ni política de actualización a HTTPS; sin `.gitignore` para prevenir fuga de secretos futuros. | **Arreglado:** `Strict-Transport-Security` y `upgrade-insecure-requests` en `_headers`; `.gitignore` y `.env.example` creados; activar SSL **Full (strict)** + **Always Use HTTPS** en Cloudflare. |
| **A03** | **Injection (XSS / CSS)** | Media | `index.html` contiene 3 bloques `<script>` inline (líneas 543 y 698–755) y 44 atributos `style="..."` inline (líneas 545, 552–563) + `<style>` (líneas 12–542). No hay sinks XSS peligrosos hoy, pero sin CSP cualquier inyección futura ejecutaría JS libremente. | **Arreglado para JS sin tocar `index.html`:** `script-src` restringido con hashes SHA-256 exactos en `_headers` (sin `'unsafe-inline'`). **Mejora futura (si editas `index.html`):** extraer CSS y JS a archivos externos (`styles.css`, `app.js`) para quitar `'unsafe-inline'` también de `style-src`. |
| **A04** | **Insecure Design** | Baja | El `<iframe>` de Google Maps (líneas 627–630) no especifica `referrerpolicy="no-referrer"` ni restricciones de permisos del navegador. | **Mitigado sin tocar `index.html`:** `Referrer-Policy`, `Permissions-Policy` y `frame-src` estricto en `_headers`. **Opcional (si editas `index.html`):** añadir `referrerpolicy="no-referrer"` al `<iframe>`. |
| **A05** | **Security Misconfiguration** | Alta | Ausencia total de cabeceras de seguridad HTTP (CSP, HSTS, anti-clickjacking `frame-ancestors`/`X-Frame-Options`, `X-Content-Type-Options`, `COOP`, `CORP`) y sin reglas WAF/Bots configuradas. | **Arreglado:** cabeceras completas en `_headers` y guía paso a paso de WAF, Rate Limiting y Bot Fight Mode en Cloudflare (sección 2). |
| **A06** | **Vulnerable and Outdated Components** | Informativa | No hay librerías `npm` ni backend; solo recursos externos de Google Fonts (línea 11) y Google Maps (línea 628). | Riesgo bajo. Para cero dependencias externas de fuentes, autoalojar `Outfit` en `.woff2` local y retirar los dominios de Google Fonts de la CSP. |
| **A07** | **Identification and Authentication Failures** | N/A | No aplica (sitio estático sin login, cuentas ni cookies). | N/A. Si agregas panel de administración en el futuro, usar Cloudflare Access o autenticación en servidor con cookies `HttpOnly; Secure; SameSite=Lax`. |
| **A08** | **Software and Data Integrity Failures** | Baja | El CSS externo de Google Fonts (línea 11) carece de SRI (`integrity`), ya que Google sirve respuestas distintas por navegador. `localStorage.getItem('gavilanes-theme')` (línea 543) valida estrictamente contra `'dark'` (correcto). | Mitigado por CSP (`style-src`/`font-src` acotados a Google). Si deseas integridad criptográfica total, autoaloja la fuente localmente. |
| **A09** | **Security Logging and Monitoring Failures** | Baja | Al ser estático, no hay registro de eventos de seguridad ni alertas ante escaneos o ataques. | Activar **Security → Events** y **Notifications** (alertas de WAF/DDoS) en el panel de Cloudflare. |
| **A10** | **Server-Side Request Forgery (SSRF)** | N/A | No aplica (no existe código de servidor que realice peticiones HTTP salientes). | N/A. Si agregas Cloudflare Workers en el futuro, validar siempre contra una lista blanca de dominios HTTPS. |

> **Nota sobre SAST automatizado:** Este entorno no tiene `semgrep` ni `node` instalados, por lo que el análisis se ejecutó mediante inspección directa y búsqueda automatizada de patrones sobre el código fuente real. Para CI/CD puedes complementarlo con `semgrep --config p/owasp-top-ten .`.
