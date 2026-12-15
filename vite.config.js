import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { defineConfig } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      {
        name: 'copy-static-assets',
        apply: 'build',
        closeBundle(error) {
          if (error) return;
          const distDir = path.resolve(__dirname, 'dist');
          for (const folder of ['images', 'js']) {
            const srcDir = path.resolve(__dirname, folder);
            const destDir = path.resolve(distDir, folder);
            if (fs.existsSync(distDir) && fs.existsSync(srcDir)) {
              fs.cpSync(srcDir, destDir, { recursive: true, force: true });
            }
          }
        },
      },
    ],
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
