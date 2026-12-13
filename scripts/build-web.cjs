'use strict';

const { copyFileSync, mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { buildSync } = require('esbuild');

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

const { compileControls, iconSprite } = require(primitives);
const html = readFileSync(source('mobile-app.html'), 'utf8');
writeFileSync(path.join(output, 'mobile-app.html'), compileControls(html.replace('<!-- ui-icons -->', iconSprite())));
writeFileSync(path.join(output, 'mobile-app.js'), compileControls(readFileSync(source('mobile-app.js'), 'utf8')));
copyFileSync(source('mobile-app.css'), path.join(output, 'mobile-app.css'));
console.log('Built VietStream web UI with Gluestack Button, Pressable and Icon.');
