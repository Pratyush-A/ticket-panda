import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { findViolations } from './design-rules';

describe('findViolations (the rules in docs/DESIGN.md)', () => {
  it.each([
    ['a purple class', '<div className="bg-purple-600" />', /purple/i],
    ['a violet class', '<div className="text-violet-500" />', /purple/i],
    ['an indigo class', '<div className="border-indigo-400" />', /purple/i],
    ['a black button', '<button className="bg-black text-white" />', /black/i],
    ['black text from a hex value', '.btn { background: #000000; }', /black/i],
    ['a pill chip', '<span className="rounded-full px-3" />', /pill/i],
    ['a solid ink fill', '<div className="bg-ink text-card" />', /ink/i],
    ['a black button style', '<a className="btn-ink" />', /ink/i],
    ['a black checkbox', '<input className="accent-ink" />', /checkbox/i],
    ['the retired bamboo colour', '<div className="bg-bamboo" />', /bamboo/i],
    ['a gradient', '<div className="bg-gradient-to-r from-pine" />', /gradient/i],
    ['the Inter font', "font-family: 'Inter', sans-serif;", /font/i],
    ['the Roboto font', 'font-family: Roboto;', /font/i],
    ['the Space Grotesk font', 'font-family: "Space Grotesk";', /font/i],
    ['a card inside a card marker', '<div data-card><div data-card /></div>', /card/i],
  ])('flags %s', (_label, source, expected) => {
    const found = findViolations(source, 'sample.tsx');
    expect(found.length).toBeGreaterThan(0);
    expect(found.join(' ')).toMatch(expected);
  });

  it('accepts the palette tokens, ink tints and a normal button', () => {
    const source = '<button className="bg-pine text-card rounded-xl border border-edge hover:bg-ink/6">Book</button>';
    expect(findViolations(source, 'ok.tsx')).toEqual([]);
  });
});

describe('the real source follows the design rules', () => {
  const walk = (dir: string): string[] =>
    readdirSync(dir).flatMap((name) => {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) return walk(full);
      return /\.(tsx?|css)$/.test(name) && !name.endsWith('.test.ts') && !name.endsWith('.test.tsx') && !name.endsWith('design-rules.ts') ? [full] : [];
    });

  it('has no banned colours, fonts, pills or gradients in any source file', () => {
    const problems = walk(path.join(__dirname)).flatMap((file) =>
      findViolations(readFileSync(file, 'utf8'), file).map((v) => `${path.relative(__dirname, file)}: ${v}`),
    );
    expect(problems).toEqual([]);
  });
});
