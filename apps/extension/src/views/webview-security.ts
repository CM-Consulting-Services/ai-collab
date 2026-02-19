import * as vscode from 'vscode';
import * as crypto from 'crypto';

/**
 * Generates a cryptographic nonce for Content Security Policy.
 * Used to allow specific inline scripts while blocking others.
 *
 * @returns A base64-encoded random nonce
 */
export function generateNonce(): string {
  return crypto.randomBytes(16).toString('base64');
}

/**
 * Converts a local file path to a webview URI.
 * Required for secure resource loading in webviews.
 *
 * @param webview - The webview instance
 * @param extensionUri - The extension's root URI
 * @param pathSegments - Path segments to join
 * @returns A webview URI that can be safely used in webview HTML
 */
export function getWebviewUri(
  webview: vscode.Webview,
  extensionUri: vscode.Uri,
  pathSegments: string[]
): vscode.Uri {
  return webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, ...pathSegments));
}

/**
 * Escapes HTML entities to prevent XSS attacks.
 * All user-provided or dynamic content must be escaped before rendering.
 *
 * @param text - The text to escape
 * @returns HTML-safe escaped text
 */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/**
 * Generates a Content Security Policy header for webviews.
 * Enforces strict CSP to prevent XSS and unauthorized resource loading.
 * WBS 13.4.x: Updated to allow external scripts and nonce-protected styles
 *
 * @param nonce - The nonce for inline style blocks
 * @param cspSource - The webview CSP source (from webview.cspSource)
 * @returns A CSP string for use in meta tag
 */
export function generateCsp(
  nonce: string,
  cspSource: string
): string {
  // PATCH-005: Allow external scripts from cspSource (not nonce)
  // Nonce used only for style blocks (PATCH-002)
  return `default-src 'none'; img-src ${cspSource}; style-src ${cspSource} 'nonce-${nonce}'; script-src ${cspSource};`;
}
