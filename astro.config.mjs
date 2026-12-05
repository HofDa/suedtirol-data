import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.DEPLOY_SITE,
  base: process.env.DEPLOY_BASE || '/',
});
