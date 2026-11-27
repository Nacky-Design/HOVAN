import { copyFile, mkdir, readFile, realpath } from 'node:fs/promises';
import { isAbsolute } from 'node:path';
import { defineConfig } from 'astro/config';
import baseConfig, { loadPhotoMap, resolvePhoto } from './astro.config.mjs';

function privatePhotoBuild() {
  const assets = new Map();

  return {
    name: 'hovan-private-photo-build',
    hooks: {
      'astro:config:setup': async ({ command, updateConfig }) => {
        if (command !== 'build') return;

        const sourceRoot = process.env.HOVAN_LOCAL_PHOTO_ROOT;
        const map = process.env.HOVAN_LOCAL_PHOTO_MAP;
        if (!sourceRoot || !map || !isAbsolute(sourceRoot) || !isAbsolute(map)) {
          throw new Error('Private build requires absolute HOVAN_LOCAL_PHOTO_ROOT and HOVAN_LOCAL_PHOTO_MAP paths.');
        }

        const root = await realpath(sourceRoot);
        const entries = Object.entries(loadPhotoMap());
        if (!entries.length) throw new Error('The private photo map is empty.');
        for (const [id, relativePath] of entries) {
          const photo = await resolvePhoto(root, relativePath);
          if (!photo) throw new Error('The private photo file is missing or outside the photo root: ' + id);
          assets.set(id, photo.file);
        }
        updateConfig({
          vite: { define: { 'import.meta.env.HOVAN_PRIVATE_PHOTO_IDS': JSON.stringify([...assets.keys()]) } },
        });
      },
      'astro:build:done': async ({ dir }) => {
        const html = await readFile(new URL('index.html', dir), 'utf8');
        const ids = new Set(Array.from(
          html.matchAll(/src="[^"]*\/review-photos\/([a-z0-9-]+)\.webp"/g),
          match => match[1],
        ));
        if (!ids.size) throw new Error('The private home page did not render any photo URLs.');

        const output = new URL('review-photos/', dir);
        await mkdir(output, { recursive: true });
        await Promise.all([...ids].map(id => copyFile(assets.get(id), new URL(id + '.webp', output))));
      },
    },
  };
}

export default defineConfig({
  ...baseConfig,
  outDir: './dist-private',
  integrations: [privatePhotoBuild()],
});
