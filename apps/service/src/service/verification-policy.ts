/**
 * Allowlist policy model and evaluator for verification run commands.
 *
 * Law 3: Domain logic is protocol-agnostic — this module has no Zod or HTTP imports.
 * INV-10: Command allowlist is enforced here, not in the protocol schema.
 * INV-11: Canonicalization is applied deterministically at match time.
 * INV-12: An empty allowlist denies all requests (fail-closed).
 */

/**
 * A single allowlist entry.
 * - `command`: Exact executable name (e.g. "npm"). No path expansion — "npm" ≠ "/usr/bin/npm".
 * - `args`: If present, the full args array must match positionally and exactly.
 *           If absent, any arguments are permitted for this command.
 */
export interface AllowlistEntry {
  readonly command: string;
  readonly args?: string[];
}

/**
 * The complete allowlist policy.
 * An empty `entries` array is valid and means all requests are denied (fail-closed).
 */
export interface AllowlistPolicy {
  readonly entries: readonly AllowlistEntry[];
}

/**
 * Discriminated union result from evaluatePolicy.
 */
export type PolicyResult =
  | { readonly allowed: true }
  | { readonly allowed: false; readonly reason: string };

/**
 * Canonicalize a single token: trim leading/trailing whitespace.
 * No case normalization, no path expansion (INV-11).
 */
function canonicalizeToken(token: string): string {
  return token.trim();
}

/**
 * Canonicalize a command string and its args array.
 * Applies to both the request and the allowlist entry at match time.
 */
function canonicalizeEntry(command: string, args: string[] | undefined): { command: string; args: string[] | undefined } {
  return {
    command: canonicalizeToken(command),
    args: args !== undefined ? args.map(canonicalizeToken) : undefined,
  };
}

/**
 * Evaluate whether a given command and args are permitted by the allowlist policy.
 *
 * Matching semantics:
 * 1. An empty allowlist denies all requests (fail-closed, INV-12).
 * 2. Command matching is exact string equality after canonicalization.
 * 3. If the matching entry has `args` defined, the request args must match exactly (positional).
 * 4. If the matching entry has no `args`, any args are permitted.
 *
 * @param policy   The allowlist policy to evaluate against.
 * @param command  The executable name from the request (e.g. "npm").
 * @param args     The arguments array from the request.
 * @returns        PolicyResult — allowed or denied with reason.
 */
export function evaluatePolicy(
  policy: AllowlistPolicy,
  command: string,
  args: string[]
): PolicyResult {
  // Canonicalize the request tokens. Request args are always string[] (never undefined).
  const canonCmd = canonicalizeToken(command);
  const canonArgs: string[] = args.map(canonicalizeToken);

  if (policy.entries.length === 0) {
    return { allowed: false, reason: 'Allowlist is empty — all commands are denied (fail-closed)' };
  }

  for (const entry of policy.entries) {
    const { command: entryCmd, args: entryArgs } = canonicalizeEntry(entry.command, entry.args);

    if (entryCmd !== canonCmd) {
      continue;
    }

    // Command matches. Now check args constraint.
    if (entryArgs === undefined) {
      // No args constraint — any args are permitted.
      return { allowed: true };
    }

    // Args constraint present — must match exactly (positional, full array).
    if (canonArgs.length !== entryArgs.length) {
      // Lengths differ — this entry does not match. Continue to next entry.
      continue;
    }

    const argsMatch = canonArgs.every((arg, index) => arg === entryArgs[index]);
    if (argsMatch) {
      return { allowed: true };
    }

    // Args do not match — continue to next entry (another entry may allow it).
  }

  return {
    allowed: false,
    reason: `Command "${canonCmd}" is not permitted by the allowlist policy`,
  };
}
