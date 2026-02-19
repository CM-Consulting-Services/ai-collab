import { z } from 'zod';

console.log('Zod version from package:', z.version || 'unknown');

// Test new z.record API for v4
const schema1 = z.object({
  metadata: z.record(z.unknown()).optional(),
});

console.log('Schema 1 (no key validator):', schema1.safeParse({ metadata: { foo: 'bar' } }));

// Test old API
try {
  const schema2 = z.object({
    metadata: z.record(z.string(), z.unknown()).optional(),
  });
  console.log('Schema 2 (with key validator):', schema2.safeParse({ metadata: { foo: 'bar' } }));
} catch (e) {
  console.log('Schema 2 error:', e.message);
}
