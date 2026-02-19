/**
 * Tests for Bucket Detail Component
 *
 * WBS 13.2.3
 */

import { describe, it, expect } from 'vitest';
import { renderBucketDetail, renderAllBuckets, getBucketDetailStyles } from './bucket-detail-component';
import type { BucketStatus } from './progress-event-handler';

describe('BucketDetailComponent', () => {
  const createEmptyBucket = (): BucketStatus => ({
    artifactObserved: false,
    errorObserved: false,
  });

  describe('PROG-13.2-DETAIL-1: Bucket details render', () => {
    it('renders bucket with artifact observed', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        artifactObserved: true,
        latestProgressPhase: 'plan.generate',
        latestProgressMessage: 'Generated plan',
        artifactDetails: {
          artifactId: 'art-123',
          artifactType: 'plan',
        },
      };

      const html = renderBucketDetail('plan', bucket, false, false);

      expect(html).toContain('Plan');
      expect(html).toContain('Artifact Observed');
      expect(html).toContain('art-123');
      expect(html).toContain('plan.generate');
      expect(html).toContain('Generated plan');
    });

    it('renders bucket with error observed', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        errorObserved: true,
        latestProgressPhase: 'critique.analyze',
        errorDetails: {
          errorCode: 'PROVIDER_UNAVAILABLE',
          message: 'Provider is down',
        },
      };

      const html = renderBucketDetail('critique', bucket, false, false);

      expect(html).toContain('Critique');
      expect(html).toContain('Error Observed');
      expect(html).toContain('PROVIDER_UNAVAILABLE');
      expect(html).toContain('Provider is down');
    });

    it('renders active bucket', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        latestProgressPhase: 'decision.evaluate',
        latestProgressMessage: 'Evaluating decision',
      };

      const html = renderBucketDetail('decision', bucket, true, false);

      expect(html).toContain('Decision');
      expect(html).toContain('Active');
      expect(html).toContain('decision.evaluate');
      expect(html).toContain('Evaluating decision');
    });

    it('renders pending bucket', () => {
      const bucket = createEmptyBucket();

      const html = renderBucketDetail('patch', bucket, false, false);

      expect(html).toContain('Patch');
      expect(html).toContain('Pending');
    });

    it('renders no artifact observed when done', () => {
      const bucket = createEmptyBucket();

      const html = renderBucketDetail('plan', bucket, false, true);

      expect(html).toContain('No Artifact Observed');
    });

    it('renders unclassified bucket', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        latestProgressPhase: 'custom.step',
        latestProgressMessage: 'Custom processing',
      };

      const html = renderBucketDetail('unclassified', bucket, false, false);

      expect(html).toContain('Unclassified');
      expect(html).toContain('custom.step');
    });

    it('escapes HTML in bucket details', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        artifactObserved: true,
        latestProgressMessage: '<script>alert("xss")</script>',
        artifactDetails: {
          artifactId: 'art-<123>',
          artifactType: 'plan',
        },
      };

      const html = renderBucketDetail('plan', bucket, false, false);

      expect(html).not.toContain('<script>');
      expect(html).toContain('&lt;script&gt;');
      expect(html).toContain('art-&lt;123&gt;');
    });
  });

  describe('PROG-13.2-DETAIL-2: Render all buckets', () => {
    it('renders all bucket types in order', () => {
      const buckets = {
        plan: { ...createEmptyBucket(), artifactObserved: true },
        critique: { ...createEmptyBucket(), errorObserved: true },
        decision: { ...createEmptyBucket(), latestProgressMessage: 'Deciding' },
        patch: createEmptyBucket(),
        unclassified: createEmptyBucket(),
      };

      const html = renderAllBuckets(buckets, 'decision', false);

      expect(html).toContain('Plan');
      expect(html).toContain('Critique');
      expect(html).toContain('Decision');
      expect(html).toContain('Patch');
      expect(html).toContain('Unclassified');

      // Verify order (plan should come before critique)
      const planIndex = html.indexOf('Plan');
      const critiqueIndex = html.indexOf('Critique');
      const decisionIndex = html.indexOf('Decision');
      const patchIndex = html.indexOf('Patch');
      const unclassifiedIndex = html.indexOf('Unclassified');

      expect(planIndex).toBeLessThan(critiqueIndex);
      expect(critiqueIndex).toBeLessThan(decisionIndex);
      expect(decisionIndex).toBeLessThan(patchIndex);
      expect(patchIndex).toBeLessThan(unclassifiedIndex);
    });

    it('marks active bucket', () => {
      const buckets = {
        plan: createEmptyBucket(),
        critique: createEmptyBucket(),
        decision: { ...createEmptyBucket(), latestProgressMessage: 'Evaluating' },
        patch: createEmptyBucket(),
        unclassified: createEmptyBucket(),
      };

      const html = renderAllBuckets(buckets, 'decision', false);

      expect(html).toContain('bucket-active');
      expect(html).toContain('Active');
    });
  });

  describe('Styles', () => {
    it('provides CSS styles', () => {
      const styles = getBucketDetailStyles();

      expect(styles).toContain('.bucket-item');
      expect(styles).toContain('.bucket-header');
      expect(styles).toContain('.bucket-completed');
      expect(styles).toContain('.bucket-error');
      expect(styles).toContain('.bucket-active');
      expect(styles).toContain('.bucket-pending');
    });

    it('includes animation for active bucket', () => {
      const styles = getBucketDetailStyles();

      expect(styles).toContain('@keyframes spin');
      expect(styles).toContain('animation:');
    });
  });

  describe('Edge cases', () => {
    it('handles bucket with only phase, no message', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        latestProgressPhase: 'plan.generate',
      };

      const html = renderBucketDetail('plan', bucket, false, false);

      expect(html).toContain('plan.generate');
      expect(html).toContain('Pending'); // No message, not active, not done
    });

    it('handles bucket with error details as object', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        errorObserved: true,
        errorDetails: {
          errorCode: 'INTERNAL_ERROR',
          message: 'Error occurred',
          details: { reason: 'timeout', retries: 3 },
        },
      };

      const html = renderBucketDetail('plan', bucket, false, false);

      expect(html).toContain('INTERNAL_ERROR');
      expect(html).toContain('reason');
      expect(html).toContain('timeout');
    });

    it('handles bucket with error details as string', () => {
      const bucket: BucketStatus = {
        ...createEmptyBucket(),
        errorObserved: true,
        errorDetails: {
          errorCode: 'VALIDATION_ERROR',
          message: 'Validation failed',
          details: 'Field "name" is required',
        },
      };

      const html = renderBucketDetail('plan', bucket, false, false);

      expect(html).toContain('VALIDATION_ERROR');
      expect(html).toContain('Field &quot;name&quot; is required');
    });
  });
});
