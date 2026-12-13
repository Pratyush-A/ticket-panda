/**
 * Checks source text against the rules in docs/DESIGN.md and returns one message per problem.
 * A test runs it over every source file, so a banned style cannot come back unnoticed.
 */
interface Rule {
  pattern: RegExp;
  message: string;
}

const RULES: Rule[] = [
  { pattern: /\b(?:bg|text|border|ring|from|to|via|fill|stroke)-(?:purple|violet|indigo|fuchsia)-/, message: 'no purple, violet, indigo or fuchsia' },
  { pattern: /\b(?:bg|text|border)-black\b|#000(?:000)?\b/i, message: 'no pure black (use ink, a warm near-black)' },
  { pattern: /\brounded-full\b|border-radius:\s*(?:9999px|999px|50%)/, message: 'no pill shapes (use the radius scale)' },
  { pattern: /\bbg-ink(?![\w/-])|\bbtn-ink\b/, message: 'no solid ink fills or black buttons (bg-ink/10 tints are fine)' },
  { pattern: /\baccent-ink\b|accent-color:\s*var\(--color-ink\)/, message: 'no black checkboxes or radios (accent is pine)' },
  { pattern: /bamboo|#b3ee55/i, message: 'the lime bamboo palette is retired (use pine)' },
  { pattern: /\bbg-gradient-|\b(?:linear|radial|conic)-gradient\(/, message: 'no gradients' },
  { pattern: /font-family:[^;]*\b(?:Inter|Roboto|Arial|Space Grotesk)\b/i, message: 'banned font (Inter, Roboto, Arial, Space Grotesk)' },
  { pattern: /\bfont-(?:\[['"]?(?:Inter|Roboto|Arial|Space Grotesk))/i, message: 'banned font (Inter, Roboto, Arial, Space Grotesk)' },
];

export function findViolations(source: string, _filename: string): string[] {
  const found = RULES.filter((r) => r.pattern.test(source)).map((r) => r.message);
  // Two card markers on one line (one nested in the other) means a card inside a card.
  if (/data-card[\s\S]*data-card/.test(source)) found.push('no card inside a card');
  return found;
}
