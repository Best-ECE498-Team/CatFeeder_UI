import type { SupabaseClient } from "@supabase/supabase-js";
import { useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { cloudClient } from "../services/cloudSession";
import { useCloudWorkspace } from "./CloudWorkspace";

export function useCloudTelemetry<T>(read: (client: SupabaseClient, signal: AbortSignal, feederId?: string) => Promise<T>) {
  const { session, selected, local } = useCloudWorkspace();
  const scope = !local && session && selected ? `${session.user.id}:${selected.id}` : undefined;
  const feederId = selected?.id;
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((value) => value + 1), []);
  const [snapshot, setSnapshot] = useState<{ scope: string; userId: string; data?: T; failed: boolean }>();

  useFocusEffect(useCallback(() => {
    if (!cloudClient || !scope || !feederId || !session) return;
    const client = cloudClient;
    const account = session.user.id;
    const requestScope = scope;
    let active = true;
    let request: AbortController | undefined;
    async function refresh() {
      if (request) return;
      request = new AbortController();
      const abort = request;
      const timeout = setTimeout(() => abort.abort(), 8000);
      try {
        const data = await read(client, abort.signal, feederId);
        if (active) setSnapshot({ scope: requestScope, userId: account, data, failed: false });
      } catch {
        if (active) setSnapshot((current) => ({
          scope: requestScope, userId: account, data: current?.scope === requestScope ? current.data : undefined, failed: true,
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
  }, [read, revision, scope, feederId, session?.user.id]));

  if (!scope || !session) return undefined;
  return { ...(snapshot?.scope === scope ? snapshot : { userId: session.user.id, failed: false, data: undefined }), refresh };
}
