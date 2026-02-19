import type { ArtifactTypeValue } from '@ai-collab/protocol';

/**
 * Returns an emoji icon for an artifact type.
 * Used in artifact lists and timeline views.
 *
 * @param type - The artifact type
 * @returns Emoji icon representing the artifact type
 */
export function getArtifactIcon(type: ArtifactTypeValue): string {
  switch (type) {
    case 'plan':
      return '📋'; // U+1F4CB
    case 'critique':
      return '🔍'; // U+1F50D
    case 'decision':
      return '✅'; // U+2705
    case 'patch':
      return '🔧'; // U+1F527
    default:
      return '📄'; // U+1F4C4 (fallback)
  }
}

/**
 * Returns a descriptive label for an artifact type.
 *
 * @param type - The artifact type
 * @returns Human-readable artifact type label
 */
export function getArtifactTypeLabel(type: ArtifactTypeValue): string {
  switch (type) {
    case 'plan':
      return 'Plan';
    case 'critique':
      return 'Critique';
    case 'decision':
      return 'Decision';
    case 'patch':
      return 'Patch';
    default:
      return 'Artifact';
  }
}
