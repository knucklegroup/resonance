// Bundle the Remotion Player entry for the web story. Run: npm run web:build
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import {dirname, join} from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
await build({
  entryPoints: [join(root, 'web/player/entry.jsx')],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  minify: true,
  jsx: 'automatic',
  define: {'process.env.NODE_ENV': '"production"'},
  outfile: join(root, 'web/public/player.js'),
  logLevel: 'info',
});
console.log('player bundle written to web/public/player.js');
