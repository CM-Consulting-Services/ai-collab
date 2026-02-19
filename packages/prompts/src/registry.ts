import type { ArtifactType } from '@ai-collab/protocol';
import type { PromptTemplate } from './types.js';

/**
 * Compare two semver strings. Returns negative if a < b, positive if a > b, 0 if equal.
 * Handles simple semver (major.minor.patch). Non-semver strings are compared lexicographically.
 */
function compareSemver(a: string, b: string): number {
  const partsA = a.split('.').map(Number);
  const partsB = b.split('.').map(Number);

  // If either is not valid semver, fall back to lexicographic
  if (partsA.some(isNaN) || partsB.some(isNaN)) {
    return a.localeCompare(b);
  }

  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const numA = partsA[i] ?? 0;
    const numB = partsB[i] ?? 0;
    if (numA !== numB) return numA - numB;
  }
  return 0;
}

/**
 * Registry that maps (artifactType, templateVersion?) to prompt templates.
 *
 * Supports:
 * - Registration of templates with unique (artifactType, version) pairs
 * - Lookup by artifactType (returns latest = highest semver version)
 * - Lookup by artifactType + specific version
 *
 * Throws on:
 * - Duplicate (artifactType, version) registration
 * - Resolve for missing template
 */
export class PromptRegistry {
  private readonly templates: Map<string, PromptTemplate> = new Map();

  /**
   * Generate a unique key for the (artifactType, version) pair.
   */
  private key(artifactType: ArtifactType, version: string): string {
    return `${artifactType}:${version}`;
  }

  /**
   * Register a prompt template.
   *
   * @param template - The template to register
   * @throws Error if a template with the same (artifactType, version) is already registered
   */
  register(template: PromptTemplate): void {
    const k = this.key(template.artifactType, template.version);
    if (this.templates.has(k)) {
      throw new Error(
        `PromptRegistry: duplicate template for artifactType="${template.artifactType}" version="${template.version}"`
      );
    }
    this.templates.set(k, template);
  }

  /**
   * Resolve a template by artifact type and optional version.
   *
   * If version is provided, returns the exact match.
   * If version is omitted, returns the template with the highest semver version
   * for the given artifact type.
   *
   * @param artifactType - The artifact type to look up
   * @param version - Optional specific version to look up
   * @returns The matching PromptTemplate
   * @throws Error if no template is found
   */
  resolve(artifactType: ArtifactType, version?: string): PromptTemplate {
    // Specific version lookup
    if (version !== undefined) {
      const k = this.key(artifactType, version);
      const template = this.templates.get(k);
      if (!template) {
        throw new Error(
          `PromptRegistry: no template found for artifactType="${artifactType}" version="${version}"`
        );
      }
      return template;
    }

    // Latest version lookup: find all templates for the artifact type, return highest semver
    const candidates: PromptTemplate[] = [];
    for (const template of this.templates.values()) {
      if (template.artifactType === artifactType) {
        candidates.push(template);
      }
    }

    if (candidates.length === 0) {
      throw new Error(
        `PromptRegistry: no template found for artifactType="${artifactType}"`
      );
    }

    // Sort by version descending, return first (highest)
    candidates.sort((a, b) => compareSemver(b.version, a.version));
    return candidates[0];
  }

  /**
   * Get all registered artifact types.
   */
  registeredTypes(): ArtifactType[] {
    const types = new Set<ArtifactType>();
    for (const template of this.templates.values()) {
      types.add(template.artifactType);
    }
    return [...types];
  }
}
