/**
 * "Shake to report a bug" switch (Settings). Customer app default: ON.
 * Stored on the device; listeners update the shake detector immediately.
 */
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const KEY = "pickars.shakeToReport.v1";
export const SHAKE_DEFAULT = true;

let value: boolean | null = null;
const listeners = new Set<(v: boolean) => void>();

export const getShakeToReport = async (): Promise<boolean> => {
  if (value !== null) return value;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    value = raw === null ? SHAKE_DEFAULT : raw === "1";
  } catch {
    value = SHAKE_DEFAULT;
  }
  return value;
};

export const setShakeToReport = async (next: boolean) => {
  value = next;
  listeners.forEach((l) => l(next));
  try {
    await AsyncStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    /* stays on for this session */
  }
};

export function useShakeToReportSetting(): [boolean, (v: boolean) => void] {
  const [v, setV] = useState<boolean>(value ?? SHAKE_DEFAULT);
  useEffect(() => {
    let alive = true;
    getShakeToReport().then((x) => alive && setV(x));
    const l = (x: boolean) => setV(x);
    listeners.add(l);
    return () => {
      alive = false;
      listeners.delete(l);
    };
  }, []);
  return [v, (next: boolean) => void setShakeToReport(next)];
}
