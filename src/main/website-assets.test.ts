import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const websiteDir = path.resolve(__dirname, '../../website');

describe('website standalone bundle integrity', () => {
  it('ships index.html, styles.css, and app.js with zero external CDN scripts', () => {
    const html = fs.readFileSync(path.join(websiteDir, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(websiteDir, 'styles.css'), 'utf8');
    const js = fs.readFileSync(path.join(websiteDir, 'app.js'), 'utf8');

    expect(html).toContain('<canvas id="beaverCanvas"');
    expect(html).not.toMatch(/<script[^>]+src="https?:\/\//i);
    expect(css).toContain('image-rendering: pixelated');
    expect(js).toContain('FALLBACK_META');
  });

  it('bundles all required pixel-art sprite sheets and app icon in website/assets/', () => {
    const required = [
      'beaver-buddy-icon.png',
      'sprites/beaver-baby.png',
      'sprites/beaver-baby.json',
      'sprites/beaver-young-baby.png',
      'sprites/beaver-young-baby.json',
      'sprites/beaver-teen.png',
      'sprites/beaver-teen.json',
      'sprites/beaver-older-teen.png',
      'sprites/beaver-older-teen.json',
      'sprites/beaver-adult.png',
      'sprites/beaver-adult.json',
      'sprites/tree-stage-1.png',
      'sprites/tree-stage-1.json',
      'sprites/tree-stage-2.png',
      'sprites/tree-stage-2.json',
      'sprites/tree-stage-3.png',
      'sprites/tree-stage-3.json',
    ];

    for (const rel of required) {
      const fullPath = path.join(websiteDir, 'assets', rel);
      expect(fs.existsSync(fullPath), `missing website asset: ${rel}`).toBe(true);
    }
  });
});
