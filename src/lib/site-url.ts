/**
 * The site's public origin for links in emails. Emails are often sent from
 * hooks with no browser request behind them, so this can't read the Host
 * header.
 *
 *   SITE_URL                         explicit override, e.g. https://bothsides.business
 *   FIGMA_PUBLIC_URL                 inside Figma Make
 *   VERCEL_PROJECT_PRODUCTION_URL    production on Vercel (the custom domain)
 *   VERCEL_URL                       preview deployments
 */
export function siteUrl() {
  const explicit = process.env.SITE_URL || process.env.FIGMA_PUBLIC_URL
  if (explicit) return new URL(explicit).origin
  const vercelHost =
    process.env.VERCEL_ENV === "production"
      ? process.env.VERCEL_PROJECT_PRODUCTION_URL
      : process.env.VERCEL_URL
  if (vercelHost) return `https://${vercelHost}`
  return process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
}
