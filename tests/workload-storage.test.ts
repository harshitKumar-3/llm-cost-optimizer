import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_WORKLOAD_INPUT } from "@/lib/ai/intake-schema";
import {
  clearStoredWorkloads,
  loadStoredWorkload,
  saveStoredWorkload,
  WORKLOAD_DRAFT_STORAGE_KEY,
  WORKLOAD_SUBMITTED_STORAGE_KEY,
} from "@/lib/storage/workload-storage";

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
  };
}

describe("workload localStorage persistence", () => {
  const originalWindow = globalThis.window;

  beforeEach(() => {
    const mockStorage = createMemoryStorage();
    Object.defineProperty(globalThis, "window", {
      value: { localStorage: mockStorage },
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      Reflect.deleteProperty(globalThis, "window");
    } else {
      Object.defineProperty(globalThis, "window", {
        value: originalWindow,
        configurable: true,
        writable: true,
      });
    }
  });

  it("persists and restores a valid workload input", () => {
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, DEFAULT_WORKLOAD_INPUT);
    const restored = loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY);
    expect(restored).toEqual(DEFAULT_WORKLOAD_INPUT);
  });

  it("safely discards corrupted JSON and outdated or invalid payloads", () => {
    window.localStorage.setItem(WORKLOAD_DRAFT_STORAGE_KEY, "{not-valid-json");
    expect(loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(WORKLOAD_DRAFT_STORAGE_KEY)).toBeNull();

    window.localStorage.setItem(
      WORKLOAD_DRAFT_STORAGE_KEY,
      JSON.stringify({
        ...DEFAULT_WORKLOAD_INPUT,
        currentProvider: "openai",
        currentModelId: "claude-opus-5-5",
      }),
    );
    expect(loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY)).toBeNull();
    expect(window.localStorage.getItem(WORKLOAD_DRAFT_STORAGE_KEY)).toBeNull();
  });

  it("clears both draft and submitted entries on reset", () => {
    saveStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY, DEFAULT_WORKLOAD_INPUT);
    saveStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY, DEFAULT_WORKLOAD_INPUT);

    clearStoredWorkloads();

    expect(loadStoredWorkload(WORKLOAD_DRAFT_STORAGE_KEY)).toBeNull();
    expect(loadStoredWorkload(WORKLOAD_SUBMITTED_STORAGE_KEY)).toBeNull();
  });
});
