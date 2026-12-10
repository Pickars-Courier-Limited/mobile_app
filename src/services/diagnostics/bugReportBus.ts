/** Lets Settings open the "Report a bug" sheet without shaking (also works where shake isn't available). */
const listeners = new Set<() => void>();
export const requestBugReport = () => listeners.forEach((l) => l());
export const onBugReportRequest = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};
