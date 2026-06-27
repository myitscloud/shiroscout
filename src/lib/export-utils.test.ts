import { describe, it, expect, beforeAll, vi } from 'vitest';
import { exportToCsv } from './export-utils';

// Mock browser APIs that don't exist in jsdom
beforeAll(() => {
  if (typeof URL.createObjectURL === 'undefined') {
    URL.createObjectURL = vi.fn().mockReturnValue('blob:mock-url');
    URL.revokeObjectURL = vi.fn();
  }
});

describe('exportToCsv', () => {
  it('exports data as CSV without throwing', () => {
    const data = [
      { name: 'Alice', age: 30 },
      { name: 'Bob', age: 25 },
    ];
    expect(() => exportToCsv(data, 'test.csv')).not.toThrow();
  });

  it('handles empty data gracefully', () => {
    expect(() => exportToCsv([], 'empty.csv')).not.toThrow();
  });

  it('handles null/undefined values in data', () => {
    const data = [
      { name: 'Alice', value: null },
      { name: 'Bob', value: undefined },
    ];
    expect(() => exportToCsv(data, 'nulls.csv')).not.toThrow();
  });

  it('handles values with commas', () => {
    const data = [
      { name: 'Alice, Bob', score: '1,000' },
    ];
    expect(() => exportToCsv(data, 'commas.csv')).not.toThrow();
  });

  it('handles values with quotes', () => {
    const data = [
      { name: 'Alice "A"', score: '100' },
    ];
    expect(() => exportToCsv(data, 'quotes.csv')).not.toThrow();
  });

  it('handles values with newlines', () => {
    const data = [
      { name: 'Alice\nBob', score: '100' },
    ];
    expect(() => exportToCsv(data, 'newlines.csv')).not.toThrow();
  });

  it('handles numeric and boolean values', () => {
    const data = [
      { name: 'Alice', age: 30, active: true },
      { name: 'Bob', age: 25, active: false },
    ];
    expect(() => exportToCsv(data, 'types.csv')).not.toThrow();
  });

  it('handles single row of data', () => {
    const data = [
      { name: 'Solo', value: 42 },
    ];
    expect(() => exportToCsv(data, 'single.csv')).not.toThrow();
  });
});