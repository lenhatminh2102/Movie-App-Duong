'use strict';

const { copyFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');
const { Resvg } = require('@resvg/resvg-js');

const root = path.join(__dirname, '..');
const output = path.join(root, 'dist', 'web');
const primitives = path.join(root, 'dist', 'web-primitives.cjs');
const source = name => path.join(root, 'src', name);

mkdirSync(output, { recursive: true });
buildSync({
  entryPoints: [path.join(__dirname, 'web-primitives.jsx')],
  bundle: true,
  platform: 'node',
  outfile: primitives,
  minify: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  alias: { 'react-native': 'react-native-web' },
  external: ['react', 'react-dom', 'react-dom/server'],
  mainFields: ['module', 'main'],
  resolveExtensions: ['.web.jsx', '.web.js', '.tsx', '.ts', '.jsx', '.js', '.json']
});

const { compileControls, iconSprite, brandIcon } = require(primitives);
const html = readFileSync(source('mobile-app.html'), 'utf8');
writeFileSync(path.join(output, 'mobile-app.html'), compileControls(html.replace('<!-- ui-icons -->', iconSprite())));
writeFileSync(path.join(output, 'mobile-app.js'), compileControls(readFileSync(source('mobile-app.js'), 'utf8')));
copyFileSync(source('mobile-app.css'), path.join(output, 'mobile-app.css'));
const iconDirectory = path.join(output, 'pwa');
mkdirSync(iconDirectory, { recursive: true });
writeFileSync(path.join(output, 'favicon.svg'), brandIcon());
for (const [file, width, maskable] of [
  ['cpmv-180.png', 180, true], ['cpmv-192.png', 192, false],
  ['cpmv-512.png', 512, false], ['cpmv-maskable-512.png', 512, true]
]) {
  const renderer = new Resvg(brandIcon({ maskable }), { fitTo: { mode: 'width', value: width } });
  writeFileSync(path.join(iconDirectory, file), renderer.render().asPng());
}
console.log('Built CPMV Play web UI with Gluestack Button, Pressable and Icon.');
