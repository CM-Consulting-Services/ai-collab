/**
 * Unit tests for test utilities.
 */

import { describe, it, expect } from 'vitest';
import {
  createMockExtensionContext,
  createMockConfiguration,
  createMockOutputChannel,
  createMockMemento
} from './test-utils';

describe('createMockExtensionContext', () => {
  it('should create mock context with subscriptions array', () => {
    const context = createMockExtensionContext();
    
    expect(context).toHaveProperty('subscriptions');
    expect(Array.isArray(context.subscriptions)).toBe(true);
    expect(context.subscriptions).toHaveLength(0);
  });

  it('should create mock context with extension path', () => {
    const context = createMockExtensionContext();
    
    expect(context).toHaveProperty('extensionPath');
    expect(typeof context.extensionPath).toBe('string');
  });

  it('should create mock context with globalState and workspaceState', () => {
    const context = createMockExtensionContext();
    
    expect(context).toHaveProperty('globalState');
    expect(context).toHaveProperty('workspaceState');
    expect(context.globalState).toHaveProperty('get');
    expect(context.globalState).toHaveProperty('update');
  });

  it('should accept overrides', () => {
    const context = createMockExtensionContext({
      extensionPath: '/custom/path'
    });
    
    expect(context.extensionPath).toBe('/custom/path');
  });
});

describe('createMockConfiguration', () => {
  it('should return default value when key not found', () => {
    const config = createMockConfiguration();
    
    const value = config.get?.('nonexistent', 'default');
    expect(value).toBe('default');
  });

  it('should return configured value', () => {
    const config = createMockConfiguration({
      'test.key': 'test-value'
    });
    
    const value = config.get?.('test.key');
    expect(value).toBe('test-value');
  });

  it('should implement has() method', () => {
    const config = createMockConfiguration({
      'existing.key': 'value'
    });
    
    expect(config.has?.('existing.key')).toBe(true);
    expect(config.has?.('nonexistent.key')).toBe(false);
  });

  it('should provide mock update() method', () => {
    const config = createMockConfiguration();
    
    expect(config.update).toBeDefined();
    expect(typeof config.update).toBe('function');
  });
});

describe('createMockOutputChannel', () => {
  it('should track appended messages', () => {
    const channel = createMockOutputChannel();
    
    channel.append('test message');
    expect(channel.messages).toHaveLength(1);
    expect(channel.messages[0]).toBe('test message');
  });

  it('should track appended lines', () => {
    const channel = createMockOutputChannel();
    
    channel.appendLine('test line');
    expect(channel.messages).toHaveLength(1);
    expect(channel.messages[0]).toBe('test line\n');
  });

  it('should clear messages', () => {
    const channel = createMockOutputChannel();
    
    channel.append('message 1');
    channel.append('message 2');
    expect(channel.messages).toHaveLength(2);
    
    channel.clear();
    expect(channel.messages).toHaveLength(0);
  });

  it('should track shown state accurately (UF-11.4-2)', () => {
    const channel = createMockOutputChannel();
    
    // Initially not shown
    expect(channel.shown).toBe(false);
    
    // Show channel
    channel.show();
    expect(channel.shown).toBe(true);
    
    // Hide channel
    channel.hide();
    expect(channel.shown).toBe(false);
  });
});

describe('createMockMemento', () => {
  it('should store and retrieve values', async () => {
    const memento = createMockMemento();
    
    await memento.update('key1', 'value1');
    const value = memento.get('key1');
    
    expect(value).toBe('value1');
  });

  it('should return default value when key not found', () => {
    const memento = createMockMemento();
    
    const value = memento.get('nonexistent', 'default');
    expect(value).toBe('default');
  });

  it('should return all keys', async () => {
    const memento = createMockMemento();
    
    await memento.update('key1', 'value1');
    await memento.update('key2', 'value2');
    
    const keys = memento.keys();
    expect(keys).toHaveLength(2);
    expect(keys).toContain('key1');
    expect(keys).toContain('key2');
  });

  it('should update existing values', async () => {
    const memento = createMockMemento();
    
    await memento.update('key1', 'value1');
    expect(memento.get('key1')).toBe('value1');
    
    await memento.update('key1', 'value2');
    expect(memento.get('key1')).toBe('value2');
  });
});
