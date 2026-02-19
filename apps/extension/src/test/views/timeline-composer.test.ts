import { describe, it, expect } from 'vitest';
import { composeTimeline } from '../../views/timeline-composer';
import type { SessionType, Artifact } from '@ai-collab/protocol';

describe('timeline-composer', () => {
  const mockSession: SessionType = {
    sessionId: 'session-1',
    state: 'open',
    createdAt: '2024-01-15T10:00:00Z',
    metadata: {}
  };

  const mockArtifacts: Artifact[] = [
    {
      artifactId: 'artifact-1',
      artifactType: 'plan',
      sessionId: 'session-1',
      version: 1,
      createdAt: '2024-01-15T10:05:00Z',
      model: { vendor: 'test', name: 'test-model' },
      tags: [],
      hypothesis: 'test',
      rationale: 'test',
      steps: []
    } as any,
    {
      artifactId: 'artifact-2',
      artifactType: 'critique',
      sessionId: 'session-1',
      version: 1,
      createdAt: '2024-01-15T10:10:00Z',
      model: { vendor: 'test', name: 'test-model' },
      tags: [],
      summary: 'test',
      findings: []
    } as any
  ];

  describe('composeTimeline', () => {
    it('should always include session created event (12.2.3-session-created-test)', () => {
      const timeline = composeTimeline(mockSession, []);
      expect(timeline.length).toBe(1);
      expect(timeline[0].type).toBe('sessionCreated');
      expect(timeline[0].description).toBe('Session created');
      expect(timeline[0].timestamp).toBe(mockSession.createdAt);
    });

    it('should include artifact created events (12.2.3-artifact-events-test)', () => {
      const timeline = composeTimeline(mockSession, mockArtifacts);
      const artifactEvents = timeline.filter(e => e.type === 'artifactCreated');
      expect(artifactEvents.length).toBe(2);
      expect(artifactEvents[0].description).toContain('Plan artifact created');
      expect(artifactEvents[1].description).toContain('Critique artifact created');
    });

    it('should include session closed event if session is closed (12.2.3-session-closed-test)', () => {
      const closedSession: SessionType = {
        ...mockSession,
        state: 'closed',
        closedAt: '2024-01-15T11:00:00Z'
      };
      const timeline = composeTimeline(closedSession, []);
      expect(timeline.length).toBe(2);
      expect(timeline[1].type).toBe('sessionClosed');
      expect(timeline[1].description).toBe('Session closed');
    });

    it('should sort events chronologically (12.2.3-ordering-test)', () => {
      // Create artifacts with out-of-order timestamps
      const outOfOrderArtifacts: Artifact[] = [
        {
          ...mockArtifacts[0],
          createdAt: '2024-01-15T10:15:00Z' // Later
        },
        {
          ...mockArtifacts[1],
          createdAt: '2024-01-15T10:02:00Z' // Earlier
        }
      ];

      const timeline = composeTimeline(mockSession, outOfOrderArtifacts);

      // Verify chronological order
      expect(timeline[0].timestamp).toBe('2024-01-15T10:00:00Z'); // Session created
      expect(timeline[1].timestamp).toBe('2024-01-15T10:02:00Z'); // Artifact 2
      expect(timeline[2].timestamp).toBe('2024-01-15T10:15:00Z'); // Artifact 1
    });

    it('should treat timestamps as ISO 8601 strings (12.2.3-iso-string-test)', () => {
      const timeline = composeTimeline(mockSession, mockArtifacts);
      // Verify all timestamps are valid ISO strings
      timeline.forEach(event => {
        expect(event.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
        const date = new Date(event.timestamp);
        expect(isNaN(date.getTime())).toBe(false);
      });
    });

    it('should include artifact metadata (12.2.3-timeline-test)', () => {
      const timeline = composeTimeline(mockSession, mockArtifacts);
      const artifactEvents = timeline.filter(e => e.type === 'artifactCreated');
      expect(artifactEvents[0].metadata).toHaveProperty('artifactId');
      expect(artifactEvents[0].metadata?.artifactId).toBe('artifact-1');
    });

    it('should use correct icons for each event type', () => {
      const closedSession: SessionType = {
        ...mockSession,
        state: 'closed',
        closedAt: '2024-01-15T11:00:00Z'
      };
      const timeline = composeTimeline(closedSession, mockArtifacts);

      expect(timeline.find(e => e.type === 'sessionCreated')?.icon).toBe('🆕');
      expect(timeline.find(e => e.type === 'sessionClosed')?.icon).toBe('🔒');
      expect(timeline.find(e => e.description.includes('Plan'))?.icon).toBe('📋');
      expect(timeline.find(e => e.description.includes('Critique'))?.icon).toBe('🔍');
    });
  });
});
