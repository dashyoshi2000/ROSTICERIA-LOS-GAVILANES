# Cloudflare deployment

This site is static and can be deployed to Cloudflare Pages from the repository root. Pages serves `_headers` for each response; verify the deployed HTML response includes the CSP, HSTS, and other security headers.

The repository cannot configure zone-level protections. In the Cloudflare dashboard for the production domain:

- Set SSL/TLS encryption mode to **Full (strict)** and enable **Always Use HTTPS**.
- Enable the **Cloudflare Managed Ruleset** in Security rules; add the OWASP Core Ruleset if available on the plan.
- Enable **Bot Fight Mode** or **Super Bot Fight Mode**, depending on plan availability.

No Cloudflare account credentials, zone identifiers, or application secrets belong in the static site. Configure any required secrets as Cloudflare environment variables, and only expose public values to browser code.
