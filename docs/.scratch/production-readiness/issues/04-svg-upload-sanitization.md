Status: ready-for-agent

## What to build

SVG files uploaded as App logos are stored as-is and served statically from the `/uploads` directory. SVGs can contain embedded `<script>` tags, event handlers (`onclick`, `onload`), and `foreignObject` elements that execute JavaScript when the SVG is rendered inline in the browser. This is an XSS vulnerability.

### Fix: Server-side SVG sanitization

Sanitize SVG files in the upload middleware before writing to disk. Strip dangerous elements and attributes while preserving the visual content:

**Remove:**
- `<script>` elements
- Event handler attributes (`on*` — `onclick`, `onload`, `onerror`, `onmouseover`, etc.)
- `<foreignObject>` elements
- `<iframe>`, `<embed>`, `<object>` elements
- `javascript:` URLs in `href`/`xlink:href` attributes
- `<style>` elements with `@import` or `url()` pointing to external resources

**Keep:**
- All visual SVG elements (`<path>`, `<rect>`, `<circle>`, `<text>`, `<g>`, `<svg>`, etc.)
- `fill`, `stroke`, `transform`, `viewBox`, and other visual attributes
- `<defs>`, `<clipPath>`, `<mask>`, `<linearGradient>`, `<radialGradient>`

Use a battle-tested SVG sanitization library (e.g., `dompurify` with `jsdom`, or `svg-sanitizer`). Do not hand-roll regex-based sanitization.

### Alternative/complementary: Serve SVGs safely

As a defense-in-depth measure, serve SVG files with headers that prevent inline rendering as HTML:
- `Content-Type: image/svg+xml` (already correct for SVGs)
- `Content-Disposition: inline` with a `Content-Security-Policy` header that blocks script execution within SVGs

### Where this fits in the upload flow

The upload middleware (`upload-middleware.ts`) currently accepts the file and writes it to disk via Multer. Add a post-upload processing step:
1. Multer writes the file to a temp location (already happens)
2. If the file is an SVG, read it, sanitize it, then write the sanitized version to the final location
3. If sanitization fails or produces an empty result, reject the upload with a 400 error

### Tests

- Upload an SVG with `<script>` tag → script is stripped, SVG still renders
- Upload an SVG with `onload="alert(1)"` → handler is stripped
- Upload an SVG with `<foreignObject>` → removed
- Upload an SVG with `href="javascript:alert(1)"` → URL is stripped
- Upload a clean SVG → passes through unchanged
- Upload a non-SVG image (PNG, JPG, WebP) → unaffected by sanitization
- Upload an SVG that becomes empty after sanitization → rejected with 400

## Acceptance criteria

- [ ] SVG uploads are sanitized server-side before writing to disk
- [ ] `<script>`, event handlers, `<foreignObject>`, `<iframe>`, and `javascript:` URLs are stripped
- [ ] Visual SVG content (paths, shapes, text, gradients) is preserved
- [ ] Non-SVG uploads (PNG, JPG, WebP) are unaffected
- [ ] SVGs that become empty/invalid after sanitization are rejected with 400
- [ ] Defense-in-depth: SVGs served with appropriate security headers
- [ ] Tests cover all dangerous SVG patterns and clean passthrough

## Blocked by

None - can start immediately
