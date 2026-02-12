/**
 * Integration test setup and teardown helpers.
 * Manages local test service instance lifecycle.
 *
 * FIX UF-11.4-4: Path resolution via __dirname from compiled location.
 * FIX UF-11.4-5: URL polling with configurable endpoint (no log text matching).
 * FIX UF-11.4-6: Buffer logs and emit only on failure.
 */

import { spawn, ChildProcess } from 'child_process';
import * as path from 'path';

let serviceProcess: ChildProcess | null = null;
let servicePort: number | null = null;

/**
 * Setup local test service instance.
 * Starts the service on a random available port and waits for readiness via URL polling.
 *
 * @returns Service base URL
 * @throws Error if service fails to start within timeout
 */
export async function setupTestService(): Promise<string> {
  // Find available port
  const port = await getAvailablePort();
  servicePort = port;

  // FIX UF-11.4-4: Resolve service path from compiled location
  // Compiled location: dist/test/integration/setup.js
  // Service location: apps/service (from apps/extension)
  const servicePath = path.resolve(__dirname, '../../../../service');

  // FIX UF-11.4-6: Buffer logs
  const logs: string[] = [];

  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      if (serviceProcess) {
        serviceProcess.kill();
      }
      // FIX UF-11.4-6: Emit buffered logs on failure
      console.error('Service startup failed (timeout):');
      console.error(logs.join('\n'));
      reject(new Error('Service startup timeout (30s exceeded)'));
    }, 30000);

    try {
      serviceProcess = spawn('npm', ['run', 'dev'], {
        cwd: servicePath,  // FIX UF-11.4-4: Use resolved path
        env: {
          ...process.env,
          PORT: String(port),
          NODE_ENV: 'test'
        },
        stdio: 'pipe'
      });

      serviceProcess.stdout?.on('data', (data) => {
        logs.push(`[stdout] ${data.toString()}`);  // FIX UF-11.4-6: Buffer
      });

      serviceProcess.stderr?.on('data', (data) => {
        logs.push(`[stderr] ${data.toString()}`);  // FIX UF-11.4-6: Buffer
      });

      serviceProcess.on('error', (error) => {
        clearTimeout(timeout);
        // FIX UF-11.4-6: Emit buffered logs on failure
        console.error('Service startup failed (spawn error):');
        console.error(logs.join('\n'));
        reject(error);
      });

      serviceProcess.on('exit', (code) => {
        if (code !== 0 && code !== null) {
          clearTimeout(timeout);
          // FIX UF-11.4-6: Emit buffered logs on failure
          console.error(`Service exited with code ${code}:`);
          console.error(logs.join('\n'));
          reject(new Error(`Service exited with code ${code}`));
        }
      });

      // FIX UF-11.4-5: Poll URL for readiness (not log text)
      pollServiceReady(`http://localhost:${port}`)
        .then(() => {
          clearTimeout(timeout);
          resolve(`http://localhost:${port}`);
          // FIX UF-11.4-6: Success - logs stay buffered (not emitted)
        })
        .catch((error) => {
          clearTimeout(timeout);
          if (serviceProcess) {
            serviceProcess.kill();
          }
          // FIX UF-11.4-6: Emit buffered logs on failure
          console.error('Service readiness poll failed:');
          console.error(logs.join('\n'));
          reject(error);
        });
    } catch (error) {
      clearTimeout(timeout);
      // FIX UF-11.4-6: Emit buffered logs on failure
      console.error('Service startup failed (exception):');
      console.error(logs.join('\n'));
      reject(error);
    }
  });
}

/**
 * Poll service health endpoint for readiness.
 * FIX UF-11.4-5: URL polling with configurable endpoint and timeout.
 *
 * @param baseUrl - Service base URL
 * @param endpoint - Health check endpoint path (default: /health)
 * @param timeoutMs - Polling timeout in milliseconds (default: 20000)
 * @param intervalMs - Polling interval in milliseconds (default: 500)
 * @returns Promise resolving when service is ready
 */
async function pollServiceReady(
  baseUrl: string,
  endpoint: string = '/health',
  timeoutMs: number = 20000,
  intervalMs: number = 500
): Promise<void> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}${endpoint}`);
      if (response.ok) {
        return;  // Service ready
      }
    } catch (error) {
      // Service not ready yet, continue polling
    }

    await new Promise(resolve => setTimeout(resolve, intervalMs));
  }

  throw new Error(`Service readiness timeout (${timeoutMs}ms exceeded)`);
}

/**
 * Teardown local test service instance.
 * Stops the service process and cleans up resources.
 */
export async function teardownTestService(): Promise<void> {
  if (serviceProcess) {
    return new Promise((resolve) => {
      serviceProcess!.on('exit', () => {
        serviceProcess = null;
        servicePort = null;
        resolve();
      });

      serviceProcess!.kill('SIGTERM');

      // Force kill after 5s if graceful shutdown fails
      setTimeout(() => {
        if (serviceProcess) {
          serviceProcess.kill('SIGKILL');
        }
      }, 5000);
    });
  }
}

/**
 * Get an available port for test service.
 *
 * @returns Promise resolving to available port number
 */
async function getAvailablePort(): Promise<number> {
  const http = await import('http');
  return new Promise((resolve, reject) => {
    const server = http.createServer();
    server.listen(0, () => {
      const address = server.address();
      if (address && typeof address === 'object') {
        const port = address.port;
        server.close(() => resolve(port));
      } else {
        server.close(() => reject(new Error('Failed to get port')));
      }
    });
    server.on('error', reject);
  });
}
