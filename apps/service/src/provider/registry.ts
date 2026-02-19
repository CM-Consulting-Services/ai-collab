// apps/service/src/provider/registry.ts
import type { ModelRefType } from '@ai-collab/protocol';
import type { ModelProvider } from './types.js';

/**
 * Typed error thrown by ProviderRegistry.requireProvider() when no provider
 * is registered for a given ModelRef.
 *
 * Extends Error for stack trace and instanceof support.
 * Carries the ref that was not found for diagnostics.
 */
export class ProviderRegistryError extends Error {
  readonly ref: ModelRefType;

  constructor(ref: ModelRefType) {
    super(`No provider registered for ${ref.vendor}/${ref.name}`);
    this.name = 'ProviderRegistryError';
    this.ref = ref;
  }
}

/**
 * Creates a composite key from a ModelRef for Map lookups.
 * Uses vendor + name (not version) since provider instances
 * are not version-specific.
 */
function refKey(ref: ModelRefType): string {
  return `${ref.vendor}::${ref.name}`;
}

/**
 * Registry that maps ModelRef (vendor + name) to ModelProvider instances.
 *
 * - Registration: Associates a ModelRef with a provider implementation
 * - Safe lookup: getProvider() returns undefined for missing
 * - Assertive lookup: requireProvider() throws ProviderRegistryError for missing
 * - Enumeration: Lists registered vendor names
 *
 * Thread-safety: Not applicable (single-threaded Node.js runtime).
 * Concurrency note: Registration is expected at startup only;
 * lookups are read-only during request processing.
 */
export class ProviderRegistry {
  private readonly providers = new Map<string, ModelProvider>();
  private readonly vendors = new Set<string>();

  /**
   * Register a provider for a given model reference.
   *
   * @param ref - Model reference (vendor + name used as key)
   * @param provider - Provider implementation
   * @throws Error if a provider is already registered for this ref
   */
  register(ref: ModelRefType, provider: ModelProvider): void {
    const key = refKey(ref);
    if (this.providers.has(key)) {
      throw new Error(
        `Provider already registered for ${ref.vendor}/${ref.name}`,
      );
    }
    this.providers.set(key, provider);
    this.vendors.add(ref.vendor);
  }

  /**
   * Look up a provider by model reference.
   * Returns undefined if not found — safe for conditional logic.
   *
   * @param ref - Model reference to look up (vendor + name)
   * @returns The registered provider, or undefined if not found
   */
  getProvider(ref: ModelRefType): ModelProvider | undefined {
    return this.providers.get(refKey(ref));
  }

  /**
   * Look up a provider by model reference.
   * Throws ProviderRegistryError if not found — for fail-fast orchestration
   * paths per INV-12.
   *
   * @param ref - Model reference to look up (vendor + name)
   * @returns The registered provider
   * @throws ProviderRegistryError if no provider is registered for this ref
   */
  requireProvider(ref: ModelRefType): ModelProvider {
    const provider = this.getProvider(ref);
    if (provider === undefined) {
      throw new ProviderRegistryError(ref);
    }
    return provider;
  }

  /**
   * Returns all registered vendor names.
   */
  getVendors(): string[] {
    return [...this.vendors];
  }

  /**
   * Returns the number of registered providers.
   */
  get size(): number {
    return this.providers.size;
  }
}
