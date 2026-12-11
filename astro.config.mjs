// @ts-check
import { defineConfig } from 'astro/config';

// GitHub Pages user site: https://<username>.github.io
// Set SITE_URL in the deploy workflow (it is filled in automatically there).
export default defineConfig({
  site: process.env.SITE_URL || 'https://example.github.io',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  output: 'static',
});
