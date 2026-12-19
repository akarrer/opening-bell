"use client";

import { useSyncExternalStore } from "react";

const STEP = 15_000;
const subscribe = (changed: () => void) => {
  const timer = setInterval(changed, STEP);
  return () => clearInterval(timer);
};
const read = () => Math.floor(Date.now() / STEP) * STEP;

/** The time now, updated every 15 seconds. Null on the server, which can't know the reader's time zone. */
export const useNow = (): number | null => useSyncExternalStore<number | null>(subscribe, read, () => null);
