import { describe, expect, it } from 'vitest';
import { resources } from '@/lib/i18n/resources';

/** Every leaf key path of a nested messages object ("actions.save", …). */
function keyPaths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix];
  if (!value || typeof value !== 'object') throw new Error(`Unexpected value at "${prefix}"`);
  return Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key));
}

function leaves(value: unknown, prefix = ''): Array<[string, string]> {
  if (typeof value === 'string') return [[prefix, value]];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key));
}

describe('translation resources', () => {
  it('has the same namespaces in es and en', () => {
    expect(Object.keys(resources.en).sort()).toEqual(Object.keys(resources.es).sort());
  });

  it.each(Object.keys(resources.es))('namespace "%s" has identical key sets in es and en', (ns) => {
    const es = keyPaths(resources.es[ns as keyof typeof resources.es]).sort();
    const en = keyPaths(resources.en[ns as keyof typeof resources.en]).sort();
    expect(en).toEqual(es);
  });

  it.each(['es', 'en'] as const)('has no empty strings in %s', (lng) => {
    const empty = Object.entries(resources[lng]).flatMap(([ns, messages]) =>
      leaves(messages)
        .filter(([, text]) => text.trim() === '')
        .map(([key]) => `${ns}:${key}`),
    );
    expect(empty).toEqual([]);
  });

  it('uses the same {{placeholders}} in both languages', () => {
    const mismatched: string[] = [];
    for (const ns of Object.keys(resources.es) as Array<keyof typeof resources.es>) {
      const en = new Map(leaves(resources.en[ns]));
      for (const [key, text] of leaves(resources.es[ns])) {
        const vars = (s: string) => [...s.matchAll(/{{\s*(\w+)/g)].map((m) => m[1]).sort().join(',');
        if (vars(text) !== vars(en.get(key) ?? '')) mismatched.push(`${ns}:${key}`);
      }
    }
    expect(mismatched).toEqual([]);
  });
});
