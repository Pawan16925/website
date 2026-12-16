# StaxTech corporate website

Static HTML, self-hosted CSS/JS and optimized original imagery; no dependency installation or build command is required. The publish directory is the repository root.

## Preview

`python3 -m http.server 8000` from the repository root, then browse `http://localhost:8000`.

## Deployment and contact form

The contact form uses a standard Netlify HTML POST with a honeypot and native browser validation. Enable form detection in the Netlify project before deploying, verify the `staxtech-inquiry` form is detected, review usage/billing, and configure an email notification to `info@staxtech.in`. Run a non-sensitive test submission after deployment. Direct mailto links remain available. See https://docs.netlify.com/manage/forms/setup/ and https://docs.netlify.com/manage/forms/notifications/. No separate paid form handling or account change was made.

## SEO and content

Canonical domain: `https://staxtech.in/`. Indexable pages are in `sitemap.xml`; the success and 404 pages specify noindex. Relevant legacy routes redirect; unrelated retired pages return 404. Organization and WebSite JSON-LD appear throughout; service entities appear on relevant pages. Search indexing and rankings are not guaranteed; verify DNS, HTTPS, redirects and Search Console submission after deployment.

## Media and policy notes

The logo is original SVG artwork. The workspace photograph is AI-generated illustrative imagery, not an image of actual personnel or premises; responsive WebP versions are self-hosted. Demo figures are synthetic and explicitly labeled. Self-hosted Inter font subsets are distributed under the SIL Open Font License; see `assets/OFL.txt`. The privacy policy and terms describe the intended website setup and are initial drafts; confirm actual hosting/form practices and applicable requirements with an appropriate professional before relying on them. No founder details, fabricated client claims, real client records or verified performance claims appear on the pages.
