"use client";

import { useCallback, useEffect, useEffectEvent, useState } from "react";
import type { ApiRequestError } from "@/lib/api";
import { toApiError, useSession } from "./session";

interface State<T> { key: string | null; data?: T; updatedAt: number; error: ApiRequestError | null; errorKey: string | null }

export interface Resource<T> {
  data: T | undefined;
  /** Set with no data: the first load failed. Set with data: a refresh failed and the data is old. */
  error: ApiRequestError | null;
  loading: boolean;
  /** Showing the previous key's data while the new one loads (keepPrevious only). */
  switching: boolean;
  /** When `data` last arrived, in ms since 1970. */
  updatedAt: number;
  reload(): void;
  setData(update: (data: T) => T): void;
}

interface Options {
  /** Refresh this often while the tab is visible. */
  refreshMs?: number;
  /** Keep showing the last result while a new key loads. */
  keepPrevious?: boolean;
}

/** Loads `load` whenever `key` changes. A null key means "nothing to load". */
export function useResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>, options: Options = {}): Resource<T> {
  const { refreshMs, keepPrevious = false } = options;
  const { expire } = useSession();
  const [state, setState] = useState<State<T>>({ key: null, updatedAt: 0, error: null, errorKey: null });
  const [nonce, setNonce] = useState(0);
  const request = useEffectEvent((signal: AbortSignal) => load(signal));
  const onExpired = useEffectEvent(() => expire());

  useEffect(() => {
    if (key === null) return;
    const controller = new AbortController();
    const { signal } = controller;
    let busy = false;
    let last = 0;

    const run = () => {
      if (busy) return;
      busy = true;
      request(signal)
        .then(
          (data) => {
            if (!signal.aborted) setState({ key, data, updatedAt: Date.now(), error: null, errorKey: null });
          },
          (e) => {
            if (signal.aborted) return;
            const error = toApiError(e);
            if (error.status === 401) onExpired();
            else setState((s) => ({ ...s, error, errorKey: key }));
          },
        )
        .finally(() => {
          busy = false;
          last = Date.now();
        });
    };
    run();

    if (!refreshMs) return () => controller.abort();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") run();
    }, refreshMs);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - last > refreshMs) run();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [key, nonce, refreshMs]);

  const reload = useCallback(() => {
    setState((s) => (s.data === undefined ? { ...s, error: null, errorKey: null } : s));
    setNonce((n) => n + 1);
  }, []);
  const setData = useCallback((update: (data: T) => T) => {
    setState((s) => (s.data === undefined ? s : { ...s, data: update(s.data) }));
  }, []);

  const current = state.key === key;
  const data = key !== null && (current || keepPrevious) ? state.data : undefined;
  const error = state.errorKey === key ? state.error : null;
  return {
    data, error, reload, setData,
    loading: key !== null && data === undefined && !error,
    switching: key !== null && !current && data !== undefined && !error,
    updatedAt: state.updatedAt,
  };
}
