// apps/service/test/helpers/in-memory-orchestration-logger.ts
// WBS 9.6.3: In-memory logger sink for deterministic testing

import type {
  OrchestrationLogger,
  OrchestrationEvent,
} from '../orchestration/logging.js';

/**
 * In-memory logger sink for deterministic testing.
 * Stores events in array for query and verification.
 * Implements OrchestrationLogger interface (Law 3 dependency inversion).
 */
export class InMemoryOrchestrationLogger implements OrchestrationLogger {
  public events: OrchestrationEvent[] = [];

  logEvent(event: OrchestrationEvent): void {
    // Deep clone to prevent mutation
    this.events.push(JSON.parse(JSON.stringify(event)));
  }

  /**
   * Reset logger state between tests.
   */
  reset(): void {
    this.events = [];
  }

  /**
   * Query events by type for verification.
   */
  getEventsByType<T extends OrchestrationEvent['event']>(
    eventType: T,
  ): Array<Extract<OrchestrationEvent, { event: T }>> {
    return this.events.filter((e) => e.event === eventType) as Array<
      Extract<OrchestrationEvent, { event: T }>
    >;
  }

  /**
   * Get all events for a specific flow.
   */
  getFlowEvents(flowId: string): OrchestrationEvent[] {
    return this.events.filter((e) => e.flowId === flowId);
  }

  /**
   * Check if any event contains specific content (for negative assertions).
   */
  containsContent(searchText: string): boolean {
    const serialized = JSON.stringify(this.events);
    return serialized.includes(searchText);
  }
}
