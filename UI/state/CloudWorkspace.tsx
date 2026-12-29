import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState } from "react-native";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { cloudClient } from "../services/cloudSession";

type Feeder = { id: string; name: string; feeder_events?: { occurred_at: string }[] };
type Workspace = {
  configured: boolean;
  local: boolean;
  session?: Session | null;
  feeders?: Feeder[];
  selected?: Feeder;
  listFailed: boolean;
  listFeeders: () => void;
  selectFeeder: (id: string) => void;
  chooseFeeder: () => void;
  setLocal: (local: boolean) => void;
};

const selectionKey = (userId: string) => `pawplate:feeder:${userId}`;

const WorkspaceContext = createContext<Workspace>({
  configured: false, local: true, listFailed: false,
  listFeeders() {}, selectFeeder() {}, chooseFeeder() {}, setLocal() {},
});

export function useCloudWorkspace() {
  return useContext(WorkspaceContext);
}

export function CloudWorkspaceProvider({ children }: { children: ReactNode }) {
  const [local, setLocal] = useState(!cloudClient);
  const [session, setSession] = useState<Session | null>();
  const [list, setList] = useState<{ userId: string; feeders?: Feeder[]; failed: boolean }>();
  const [selection, setSelection] = useState<{ userId: string; id?: string }>();
  const [revision, setRevision] = useState(0);
  const userId = session?.user.id;

  useEffect(() => {
    if (!cloudClient) return;
    const { data: { subscription } } = cloudClient.auth.onAuthStateChange((event, next) => {
      const id = next?.user.id;
      if (event === "TOKEN_REFRESHED") setRevision(value => value + 1);
      setSession(next);
      setList((current) => current?.userId === id ? current : undefined);
      setSelection((current) => current?.userId === id ? current : undefined);
    });
    const foreground = AppState.addEventListener("change", state => {
      if (state === "active") setRevision(value => value + 1);
    });
    return () => { foreground.remove(); subscription.unsubscribe(); };
  }, []);

  useEffect(() => {
    if (!cloudClient || !userId) return;
    const request = new AbortController();
    const timer = setTimeout(() => request.abort(), 8000);
    let mounted = true;
    void (async () => {
      try {
        const { data, error } = await cloudClient.from("feeders")
          .select("id,name,feeder_events(occurred_at)").eq("owner_id", userId).order("name").order("id")
          .eq("feeder_events.event_type", "simulator_status")
          .order("occurred_at", { referencedTable: "feeder_events", ascending: false })
          .limit(1, { referencedTable: "feeder_events" }).abortSignal(request.signal);
        if (error) throw error;
        if (!mounted) return;
        setList({ userId, feeders: data, failed: false });
        setSelection(current => current?.userId === userId && current.id && !data.some(feeder => feeder.id === current.id)
          ? { userId } : current);
      } catch {
        if (mounted) setList((current) => ({ userId, feeders: current?.userId === userId ? current.feeders : undefined, failed: true }));
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => { mounted = false; clearTimeout(timer); request.abort(); };
  }, [userId, revision]);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void AsyncStorage.getItem(selectionKey(userId)).then((id) => {
      if (active && id) setSelection((current) => current ?? { userId, id });
    }).catch(() => {});
    return () => { active = false; };
  }, [userId]);

  const listFeeders = useCallback(() => setRevision((value) => value + 1), []);
  const feeders = list?.userId === userId ? list?.feeders : undefined;
  const selected = selection?.userId === userId ? feeders?.find((feeder) => feeder.id === selection?.id) : undefined;
  const listFailed = list?.userId === userId && list?.failed === true;
  return (
    <WorkspaceContext.Provider value={{ configured: !!cloudClient, local, session, feeders, selected,
      listFailed, listFeeders, setLocal,
      selectFeeder: (id) => {
        if (!userId || !feeders?.some((feeder) => feeder.id === id)) return;
        setSelection({ userId, id });
        void AsyncStorage.setItem(selectionKey(userId), id).catch(() => {});
      },
      chooseFeeder: () => { if (userId) setSelection({ userId }); },
    }}>
      {children}
    </WorkspaceContext.Provider>
  );
}
