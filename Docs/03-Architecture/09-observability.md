# Observability

| | |
|------------|----------------------------------------------|
| **Project** | AI Code Collaboration Tool |
| **Status** | Draft |
| **Purpose** | Define observability signals, boundaries, and guarantees |

---

## 1. Observability Goals

Observability exists to support operational understanding of system behavior. This section defines what observability is designed to achieve and what it explicitly excludes.

### Supported Problem Classes

Observability in this system is designed to support:

**Availability diagnosis**: Determining whether the service is running and accepting requests.

**Request failure diagnosis**: Understanding why a specific request failed, including validation errors and internal errors.

**Operational status**: Confirming the service is functioning within expected parameters.

### Decisions Observability Informs

Operators should be able to use observability signals to:

- Confirm service startup and readiness
- Identify failing requests and their error categories
- Detect abnormal error rates through log inspection
- Correlate requests to sessions when debugging issues

### Explicit Non-Goals

Observability is not designed to diagnose:

**Performance bottlenecks**: No latency percentiles, throughput metrics, or resource utilization signals exist.

**Business metrics**: No artifact creation rates, session durations, or usage patterns are tracked.

**Security incidents**: No intrusion detection, anomaly detection, or security-specific signals exist.

**Distributed system behavior**: The system is single-process; distributed tracing is not applicable.

---

## 2. Signal Types Overview

This section describes the categories of observability signals and their implementation status.

### Logs

**Status**: Partially implemented.

Logging is provided through the HTTP framework's built-in logger. Request-level logging exists. Structured application-level logging is minimal.

### Metrics

**Status**: Not implemented.

No application metrics are collected. No counters, gauges, or histograms exist. No metrics export endpoint exists.

### Health Signals

**Status**: Partially implemented.

A health endpoint exists that confirms the service can respond to HTTP requests. Deep health checks are not implemented.

### Traces

**Status**: Not implemented.

No distributed tracing integration exists. No trace context propagation occurs. Request correlation relies on session IDs where present.

---

## 3. Logging Model

### Logging Layers

Different layers have different logging responsibilities:

**Transport Layer** (HTTP handlers):
- Request method and path
- Response status code
- Request duration
- Client errors (4xx responses)

**Application Layer** (services):
- Operation outcomes (success/failure)
- Session state transitions
- Validation failures with context
- Reference resolution failures

**Infrastructure Layer** (repositories, adapters):
- Storage operation failures
- Provider communication failures
- Connection events

### Current Implementation

The current implementation uses HTTP framework default logging only. Application-layer and infrastructure-layer logging is minimal or absent.

### Structured Logging

Logs should be structured as JSON objects with consistent fields:

**Expected fields**:
- `timestamp`: ISO 8601 timestamp
- `level`: Log level (info, warn, error)
- `message`: Human-readable description
- `requestId`: Request correlation identifier (when implemented)
- `sessionId`: Session identifier (when applicable)

**Current state**: Structured logging format is provided by the HTTP framework. Custom application fields are not consistently added.

### Contextual Data

Logs may include:
- Session identifiers
- Artifact identifiers (not content)
- Error codes and categories
- Operation names

Logs must not include:
- Full request or response bodies
- Artifact content (problem summaries, hypotheses, findings)
- Credentials or API keys
- Secrets from configuration

### Log Scope

**Request-scoped**: HTTP request/response logging is tied to individual requests.

**Session-scoped**: Application operations reference session IDs where relevant.

**Process-scoped**: Startup, shutdown, and configuration logging is process-scoped.

---

## 4. Metrics and Counters

### Current State

Metrics collection is not implemented. The following section describes intended metrics for future implementation.

### Intended Counters

When implemented, metrics should include:

**Request counters**:
- Total requests by endpoint
- Requests by response status category (2xx, 4xx, 5xx)
- Requests by error code

**Operation counters**:
- Sessions created
- Artifacts created by type
- Sessions closed

### Intended Gauges

**Process gauges**:
- Active request count
- Memory usage

### Intended Histograms

**Latency histograms**:
- Request duration by endpoint
- Provider response time

### Metric Accuracy

When metrics are implemented:
- Counters will be exact (no sampling)
- Histograms may use bucketing with defined boundaries
- Gauges will reflect point-in-time values

### Metric Dimensions

Expected dimensions (labels):
- `endpoint`: Request path
- `method`: HTTP method
- `status`: Response status code
- `artifact_type`: For artifact operations
- `error_code`: For error counters

Dimensions must be bounded. Unbounded dimensions (artifact IDs, session IDs) must not be used as metric labels.

---

## 5. Health and Readiness Signals

### Health Endpoint

**Endpoint**: `GET /health`

**Response**: JSON object with status indication.

**What it validates**:
- The HTTP server is accepting connections
- The request processing pipeline can execute
- A response can be constructed and returned

**What it does not validate**:
- Storage availability or integrity
- Provider connectivity
- Configuration correctness
- Application state consistency

### Health vs Correctness

Health indicates the service can process requests. It does not indicate the service will produce correct results.

A healthy service may still:
- Return validation errors for invalid requests
- Fail operations due to business rule violations
- Have corrupted or missing data

Health is necessary but not sufficient for correct operation.

### Readiness Signals

**Current state**: No separate readiness endpoint exists.

When the health endpoint returns success, the service is assumed ready to accept traffic. There is no distinction between liveness and readiness.

### Dependency Health

The health endpoint does not check:
- LLM provider availability
- Storage backend health (when persistence exists)
- Network connectivity to external services

These checks are omitted because:
- Provider availability is request-scoped (checked per-request)
- Storage health checks would add latency to health probes
- External dependency failure should not mark the service unhealthy if it can still serve some requests

---

## 6. Correlation and Causality

### Session ID Correlation

Session IDs provide correlation across related operations:
- All artifacts in a session share a session ID
- Logs can be filtered by session ID to see related operations
- Session ID appears in artifact records and can appear in logs

**Current implementation**: Session IDs are present in data but not consistently logged with operations.

### Request ID Correlation

**Current state**: Request IDs are not implemented.

**Intended behavior**: Each request should receive a unique identifier that:
- Is included in all log entries for that request
- Is returned in response headers for client correlation
- Propagates to any downstream calls

### Causality Reconstruction

With session IDs and request IDs, operators can reconstruct:
- Which requests created which artifacts
- The sequence of operations within a session
- Which request caused a specific error

### What Cannot Be Reconstructed

- Operations across multiple sessions (no cross-session correlation)
- The semantic intent behind operations (logs capture what, not why)
- Client-side behavior before requests reach the server
- Provider-side processing details

---

## 7. Error Visibility

### Logged Errors

The following errors are logged:

**Validation errors**:
- Schema validation failures with field paths
- Business rule violations with context

**Internal errors**:
- Unexpected exceptions with stack traces
- Storage failures with operation context
- Provider failures with sanitized details

**Operational errors**:
- Startup failures
- Configuration errors

### Suppressed Information

Error logs suppress:
- Full request bodies (may contain sensitive content)
- Credentials or secrets
- Provider response bodies (may be large or sensitive)

### Error Context Preservation

Errors should preserve:
- Error code and category
- Relevant identifiers (session ID, artifact ID)
- Operation being attempted
- Timestamp

Errors do not preserve:
- Complete call stack for all errors (only unexpected exceptions)
- Request payload
- Previous successful operations in the same request

### Client-Facing vs Internal Errors

**Client-facing errors** (returned in responses):
- Error code
- Human-readable message
- Field-level details for validation errors
- No internal details

**Internal errors** (logged):
- Full exception details
- Stack traces for unexpected errors
- Internal state context
- Sanitized input summaries

The separation ensures clients receive actionable information without internal implementation exposure.

---

## 8. Observability Boundaries and Redaction

### Data Redaction

The following data must be redacted from observability signals:

**Always redacted**:
- API keys and credentials
- Authentication tokens
- Secrets from configuration

**Conditionally redacted**:
- Full request bodies (logged only at debug level, if at all)
- Full response bodies (not logged)
- Artifact content (identifiers only, not content)

### Trust Boundary Alignment

Observability respects trust boundaries:

**Transport boundary**: Request/response metadata is logged; bodies are not.

**Provider boundary**: Provider requests and responses are logged at the boundary with content redacted. Error messages may be logged; full responses are not.

**Storage boundary**: Storage operations are logged by type and identifier; stored data is not logged.

### Sensitive Input Handling

User-provided content (artifact content, metadata) is treated as potentially sensitive:
- Not included in logs
- Not included in error messages returned to clients
- Not included in metrics dimensions

Session IDs and artifact IDs are not considered sensitive and may appear in logs.

### Credential Handling

Credentials for external services:
- Are loaded from environment or configuration
- Are not logged at any level
- Are not included in error messages
- Are masked if they would appear in error context

---

## 9. Known Gaps and Limitations

### No Metrics Collection

Application metrics are not collected. There is no visibility into:
- Request rates
- Error rates over time
- Latency distributions
- Resource utilization

Operators cannot set alerts based on metrics because metrics do not exist.

### No Log Aggregation

Logs are written to stdout. There is no:
- Persistent log storage
- Log search capability
- Log retention policy
- Cross-instance log aggregation

Log analysis requires manual inspection of stdout output.

### No Request ID Implementation

Request IDs are not generated or propagated. Correlating logs to specific requests requires timestamp matching.

### No Performance Visibility

There are no signals for:
- Request latency percentiles
- Provider response times
- Operation duration breakdowns
- Resource consumption per request

Performance issues must be diagnosed through external profiling.

### No Alerting

There is no alerting capability. Operators must actively monitor logs or health endpoints. There is no notification of failures.

### Minimal Application Logging

Application-layer logging is minimal. Business events (session created, artifact created) are not consistently logged.

### No Audit Trail

There is no security audit trail. Operations are not recorded with actor identity or access context.

---

## 10. Non-Goals and Explicit Exclusions

The following are explicitly out of scope for observability.

### User Behavior Analytics

The system does not track:
- User engagement patterns
- Feature usage frequency
- User journey analysis

Observability is for operational visibility, not product analytics.

### Cost Attribution

The system does not provide:
- Per-request cost tracking
- LLM token usage attribution
- Resource cost allocation

Cost management is an operational concern outside observability scope.

### Long-Term Auditing

The system does not maintain:
- Compliance audit trails
- Long-term operation history
- Forensic investigation logs

Audit requirements, if any, must be met through external systems.

### Business Intelligence

The system does not provide:
- Artifact content analysis
- Session outcome tracking
- Quality metrics for LLM outputs

Business intelligence requires purpose-built data pipelines.

### Capacity Planning

The system does not provide:
- Growth trend analysis
- Capacity utilization metrics
- Scaling recommendations

Capacity planning requires metrics that are not implemented.

### SLA Monitoring

The system does not provide:
- Availability percentage tracking
- Error budget consumption
- SLA violation detection

SLA monitoring requires metrics and alerting that are not implemented.

### Anomaly Detection

The system does not provide:
- Baseline deviation detection
- Automatic anomaly identification
- Predictive failure analysis

Anomaly detection requires historical data and analysis capabilities that are not implemented.

---

## Relationship to Other Documents

This document defines observability boundaries and signals. Related documents provide:

- **Runtime Flows** (`03-runtime-flows.md`): What operations produce observability signals
- **API Boundaries** (`05-api-boundaries.md`): Where observability signals originate
- **Security and Trust Boundaries** (`08-security-and-trust-boundaries.md`): What data must be redacted from signals
- **Architecture Invariants** (`01-architecture-invariants.md`): Constraints that observability must not violate

Observability implementation must respect boundaries and redaction requirements defined in related documents.

---

*This document defines observability architecture and explicitly acknowledges limitations. Many observability capabilities are not implemented. Gaps are documented to inform operational planning and future development.*
