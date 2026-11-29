declare global {
  /** Vacía el `useState` simulado por `test/setup.ts`. */
  var __clearStateStore: () => void;
}

export {};
