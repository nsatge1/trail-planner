#!/usr/bin/env node
/**
 * Garde-fou design : aucune couleur en dur hors de src/styles/tokens.css.
 * docs/design.md est la source unique ; tokens.css en est la traduction.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = join(ROOT, 'src');
const ALLOWED = new Set(['src/styles/tokens.css']);
const EXT = /\.(css|svelte|ts|js|html)$/;
// #rgb, #rrggbb, #rrggbbaa, rgb()/rgba()/hsl()/hsla()
const COLOR = /#[0-9a-fA-F]{3,8}\b(?![\w-])|\b(?:rgba?|hsla?)\(/g;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : EXT.test(name) ? [p] : [];
  });
}

const errors = [];
for (const file of walk(SRC)) {
  const rel = relative(ROOT, file);
  if (ALLOWED.has(rel)) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, i) => {
      for (const m of line.matchAll(COLOR)) {
        errors.push(`${rel}:${i + 1}  « ${m[0]} »  → utiliser un token --tp-*`);
      }
    });
}

if (errors.length) {
  console.error(
    `✗ Couleurs en dur hors de tokens.css (${errors.length}) :\n  ${errors.join('\n  ')}`,
  );
  process.exit(1);
}
console.log('✓ Aucune couleur en dur hors de tokens.css');
