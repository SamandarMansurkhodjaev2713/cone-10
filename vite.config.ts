import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { en } from './src/content/en';
import { ru } from './src/content/ru';
import { render } from './src/pages/index';
import { type PageName, PATHS } from './src/pages/parts';

/** The folder the site is served from; only the page for wrong addresses has to know it. */
const home = process.env['SITE_BASE'] ?? '/';

const files = (Object.keys(PATHS) as PageName[]).flatMap((page) => {
  const file = PATHS[page].endsWith('.html') ? PATHS[page] : `${PATHS[page]}index.html`;
  return [{ page, t: en, file }, ...(page === 'lost' ? [] : [{ page, t: ru, file: `ru/${file}` }])];
});

/** Every page is a real HTML file with its whole text inside; the files are written from src/content. */
function pages(): Plugin {
  return {
    name: 'pages',
    config() {
      for (const f of files) {
        mkdirSync(dirname(resolve(f.file)), { recursive: true });
        writeFileSync(resolve(f.file), '<!doctype html><title>Cone 10</title>\n');
      }
    },
    transformIndexHtml: {
      order: 'pre',
      handler(_html, ctx) {
        const f = files.find((x) => resolve(x.file) === resolve(ctx.filename));
        // Links and pictures already point at finished public files; only the script is bundled.
        return f
          ? render(f.page, f.t)
              .replace('<base href="/">', `<base href="${home}">`)
              .replace(
                /<(link|img|source|image|meta property="og:image")(?=[ >])(?![^>]*\/src\/)/g,
                '<$1 vite-ignore',
              )
          : undefined;
      },
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [pages()],
  server: { port: 5103, strictPort: true },
  preview: { port: 5203, strictPort: true },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    rollupOptions: { input: files.map((f) => f.file) },
  },
});
