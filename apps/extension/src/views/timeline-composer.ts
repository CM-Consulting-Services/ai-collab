import type { SessionType, Artifact } from '@ai-collab/protocol';
import { getArtifactIcon, getArtifactTypeLabel } from '../utils/artifact-utils';

/**
 * Timeline event types.
 */
export type TimelineEventType =
  | 'sessionCreated'
  | 'artifactCreated'
  | 'sessionClosed'
  | 'orchestrationStarted'
  | 'orchestrationCompleted';

/**
 * Timeline event structure.
 */
export interface TimelineEvent {
  timestamp: string; // ISO 8601
  type: TimelineEventType;
  description: string;
  icon: string;
  metadata?: Record<string, unknown>;
}

/**
 * Composes a timeline from session and artifact data.
 * Timeline events are sorted chronologically (ascending).
 *
 * Behavior Guarantee: Timeline events are always in chronological order,
 * regardless of input data ordering.
 *
 * @param session - The session data
 * @param artifacts - Array of artifacts in the session
 * @returns Array of timeline events, sorted by timestamp ascending
 */
export function composeTimeline(session: SessionType, artifacts: Artifact[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  // Session created event (always present)
  events.push({
    timestamp: session.createdAt,
    type: 'sessionCreated',
    description: 'Session created',
    icon: '🆕' // U+1F195
  });

  // Artifact created events
  for (const artifact of artifacts) {
    const typeLabel = getArtifactTypeLabel(artifact.artifactType);
    events.push({
      timestamp: artifact.createdAt,
      type: 'artifactCreated',
      description: `${typeLabel} artifact created`,
      icon: getArtifactIcon(artifact.artifactType),
      metadata: { artifactId: artifact.artifactId }
    });
  }

  // Session closed event (if session is closed)
  if (session.closedAt) {
    events.push({
      timestamp: session.closedAt,
      type: 'sessionClosed',
      description: 'Session closed',
      icon: '🔒' // U+1F512
    });
  }

  // Sort by timestamp ascending (chronological order)
  // Treat all timestamps as ISO 8601 strings
  events.sort((a, b) => {
    const timeA = new Date(a.timestamp).getTime();
    const timeB = new Date(b.timestamp).getTime();
    return timeA - timeB;
  });

  return events;
}
