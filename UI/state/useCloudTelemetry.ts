import type { SupabaseClient } from "@supabase/supabase-js";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { cloudClient } from "../services/cloudSession";

export function useCloudTelemetry<T>(read: (client: SupabaseClient, signal: AbortSignal) => Promise<T>) {
  const [userId, setUserId] = useState<string>();
  const [snapshot, setSnapshot] = useState<{ userId: string; data?: T; failed: boolean }>();

  useEffect(() => {
    if (!cloudClient) return;
    const { data: { subscription } } = cloudClient.auth.onAuthStateChange((_event, session) => {
      const next = session?.user.id;
      setUserId(next);
      setSnapshot((current) => current?.userId === next ? current : undefined);
    });
    return () => subscription.unsubscribe();
  }, []);

  useFocusEffect(useCallback(() => {
    if (!cloudClient || !userId) return;
    const client = cloudClient;
    const account = userId;
    let active = true;
    let request: AbortController | undefined;
    async function refresh() {
      if (request) return;
      request = new AbortController();
      const abort = request;
      const timeout = setTimeout(() => abort.abort(), 8000);
      try {
        const data = await read(client, abort.signal);
        if (active) setSnapshot({ userId: account, data, failed: false });
      } catch {
        if (active) setSnapshot((current) => ({
          userId: account, data: current?.userId === account ? current?.data : undefined, failed: true,
        }));
      } finally {
        clearTimeout(timeout);
        request = undefined;
      }
    }
    void refresh();
    const interval = setInterval(() => void refresh(), 10000);
    return () => {
      active = false;
      clearInterval(interval);
      request?.abort();
    };
  }, [read, userId]));

  return userId && snapshot?.userId === userId ? snapshot : undefined;
}
