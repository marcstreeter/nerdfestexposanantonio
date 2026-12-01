import { createStore } from "zustand/vanilla";
import { persist } from "zustand/middleware";

const browserStore = createStore(
  persist(() => ({ uuid: "" }), {
    name: "unique-storage",
    version: 1,
    migrate: (stored) => {
      const legacy = stored as { unique?: { uuid?: unknown } } | undefined;
      return {
        uuid:
          typeof legacy?.unique?.uuid === "string" ? legacy.unique.uuid : "",
      };
    },
  }),
);

export function getBrowserUuid() {
  const { uuid } = browserStore.getState();
  if (uuid) return uuid;

  const next = globalThis.crypto?.randomUUID?.() ?? "";
  if (next) browserStore.setState({ uuid: next });
  return next;
}
