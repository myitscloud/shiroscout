import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSortable } from './useSortable';

interface TestItem {
  id: number;
  name: string;
  age: number;
  score: number;
}

const testData: TestItem[] = [
  { id: 1, name: 'Alice', age: 30, score: 95 },
  { id: 2, name: 'Bob', age: 25, score: 88 },
  { id: 3, name: 'Charlie', age: 35, score: 92 },
];

describe('useSortable', () => {
  it('returns unsorted data when no sort key is set', () => {
    const { result } = renderHook(() => useSortable(testData));
    expect(result.current.sorted).toEqual(testData);
    expect(result.current.sortBy).toBe('');
  });

  it('sorts ascending by a key', () => {
    const { result } = renderHook(() => useSortable(testData));

    act(() => {
      result.current.toggleSort('age');
    });

    expect(result.current.sorted[0].age).toBe(25);
    expect(result.current.sorted[1].age).toBe(30);
    expect(result.current.sorted[2].age).toBe(35);
    expect(result.current.sortBy).toBe('age');
    expect(result.current.sortDir).toBe('asc');
  });

  it('sorts descending when same key is toggled twice', () => {
    const { result } = renderHook(() => useSortable(testData));

    act(() => {
      result.current.toggleSort('age');
    });

    act(() => {
      result.current.toggleSort('age');
    });

    expect(result.current.sorted[0].age).toBe(35);
    expect(result.current.sorted[1].age).toBe(30);
    expect(result.current.sorted[2].age).toBe(25);
    expect(result.current.sortDir).toBe('desc');
  });

  it('resets to ascending when a different key is clicked', () => {
    const { result } = renderHook(() => useSortable(testData));

    act(() => {
      result.current.toggleSort('age');
    });

    act(() => {
      result.current.toggleSort('score');
    });

    expect(result.current.sortBy).toBe('score');
    expect(result.current.sortDir).toBe('asc');
    expect(result.current.sorted[0].score).toBe(88);
  });

  it('handles empty data gracefully', () => {
    const { result } = renderHook(() => useSortable([]));

    expect(result.current.sorted).toEqual([]);
    expect(result.current.sortBy).toBe('');
  });

  it('handles single-element data', () => {
    const singleData = [{ id: 1, name: 'Solo' }];
    const { result } = renderHook(() => useSortable(singleData));

    act(() => {
      result.current.toggleSort('name');
    });

    expect(result.current.sorted).toHaveLength(1);
    expect(result.current.sorted[0].name).toBe('Solo');
  });

  it('sorts numbers correctly including zero and negative', () => {
    const numData = [
      { value: 10 },
      { value: -5 },
      { value: 0 },
      { value: 3 },
    ];
    const { result } = renderHook(() => useSortable(numData));

    act(() => {
      result.current.toggleSort('value');
    });

    expect(result.current.sorted[0].value).toBe(-5);
    expect(result.current.sorted[1].value).toBe(0);
    expect(result.current.sorted[2].value).toBe(3);
    expect(result.current.sorted[3].value).toBe(10);
  });

  it('sorts strings case-insensitively', () => {
    const strData = [
      { name: 'banana' },
      { name: 'Apple' },
      { name: 'cherry' },
    ];
    const { result } = renderHook(() => useSortable(strData));

    act(() => {
      result.current.toggleSort('name');
    });

    expect(result.current.sorted[0].name).toBe('Apple');
    expect(result.current.sorted[1].name).toBe('banana');
    expect(result.current.sorted[2].name).toBe('cherry');
  });

  it('provides indicator helper', () => {
    const { result } = renderHook(() => useSortable(testData));

    expect(result.current.indicator('age')).toBe('');

    act(() => {
      result.current.toggleSort('age');
    });

    expect(result.current.indicator('age')).toBe(' ▲');
    expect(result.current.indicator('name')).toBe('');

    act(() => {
      result.current.toggleSort('age');
    });

    expect(result.current.indicator('age')).toBe(' ▼');
  });

  it('accepts default sort key and direction', () => {
    const { result } = renderHook(() => useSortable(testData, 'age', 'desc'));

    expect(result.current.sortBy).toBe('age');
    expect(result.current.sortDir).toBe('desc');
    expect(result.current.sorted[0].age).toBe(35);
  });
});