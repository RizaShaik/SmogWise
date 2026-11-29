import { useCallback, useEffect, useState } from "react";

function readStoredValue<T>(
  key: string,
  fallback: T,
  validate?: (raw: unknown) => T | null
): T {
  try {
    const item = window.localStorage.getItem(key);
    if (!item) return fallback;
    const parsed: unknown = JSON.parse(item);
    if (validate) {
      return validate(parsed) ?? fallback;
    }
    return parsed as T;
  } catch {
    return fallback;
  }
}

export function useLocalStorage<T>(
  key: string,
  initialValue: T,
  validate?: (raw: unknown) => T | null
): [T, (next: T | ((prev: T) => T)) => void] {
  const [storedValue, setStoredValue] = useState<T>(() =>
    readStoredValue(key, initialValue, validate)
  );

  useEffect(() => {
    setStoredValue(readStoredValue(key, initialValue, validate));
    // Re-sync only when storage key changes (e.g., local calendar date rollover)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const setValue = useCallback(
    (next: T | ((prev: T) => T)) => {
      setStoredValue((prev) => {
        const resolved = typeof next === "function" ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          // Ignore storage quota or private browsing errors
        }
        return resolved;
      });
    },
    [key]
  );

  return [storedValue, setValue];
}
