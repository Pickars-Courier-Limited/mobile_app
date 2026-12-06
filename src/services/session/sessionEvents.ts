/** Tiny pub/sub so non-React code (axios interceptors, storage) can end the session. */
type Listener = () => void;
const listeners = new Set<Listener>();

export const sessionEvents = {
  onLogout(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  emitLogout() {
    listeners.forEach((l) => {
      try {
        l();
      } catch (e) {
        console.error("session logout listener failed:", e);
      }
    });
  },
};
