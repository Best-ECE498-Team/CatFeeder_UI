import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import {
  clearSavedBowlResults,
  emptyBowlResults,
  loadSavedBowlResults,
  saveBowlResults,
  type BowlId,
  type BowlResults,
} from "../services/bowlStorageService";
import {
  clearHistoryEvents,
  createDetectionHistoryEvent,
  loadHistoryEvents,
  saveHistoryEvents,
  type HistoryEvent,
} from "../services/historyStorageService";
import {
  loadSchedules,
  saveSchedules,
  type FeedingSchedule,
} from "../services/scheduleStorageService";
import {
  detectFood,
  getLatestDetection,
  getPawPlateStatus,
  PawPlateApiError,
  type FoodDetectionResponse,
  type PawPlateStatus,
} from "../services/pawplateApi";

export type ConnectionState =
  | "connected"
  | "connecting"
  | "disconnected"
  | "unknown";

type BowlErrors = Record<BowlId, string | null>;

type SavedData = {
  bowlResults: BowlResults;
  historyEvents: HistoryEvent[];
  schedules: FeedingSchedule[];
};

type PawPlateContextValue = {
  bowlResults: BowlResults;
  bowlErrors: BowlErrors;
  scanningBowlId: BowlId | null;
  scanBowl: (bowlId: BowlId) => Promise<void>;
  clearBowlResults: () => Promise<void>;
  status: PawPlateStatus | null;
  statusTiming: { startedAt: number; receivedAt: number } | null;
  statusError: string | null;
  connectionState: ConnectionState;
  isStatusLoading: boolean;
  refreshStatus: (mode?: "poll") => Promise<void>;
  historyEvents: HistoryEvent[];
  clearHistory: () => Promise<void>;
  schedules: FeedingSchedule[];
  scheduleError: string | null;
  addSchedule: () => Promise<void>;
  toggleSchedule: (id: string) => Promise<void>;
  deleteSchedule: (id: string) => Promise<void>;
};

const PawPlateContext = createContext<PawPlateContextValue | null>(null);

const emptyBowlErrors: BowlErrors = {
  1: null,
  2: null,
  3: null,
};

const emptySavedData: SavedData = {
  bowlResults: emptyBowlResults,
  historyEvents: [],
  schedules: [],
};

export function PawPlateProvider({ children }: { children: ReactNode }) {
  const [savedData, setSavedData] = useState(emptySavedData);
  const [latestPiDetection, setLatestPiDetection] = useState<FoodDetectionResponse | null>(null);
  const [bowlErrors, setBowlErrors] = useState<BowlErrors>(emptyBowlErrors);
  const [scanningBowlId, setScanningBowlId] = useState<BowlId | null>(null);
  const [statusSnapshot, setStatusSnapshot] = useState<{
    value: PawPlateStatus;
    startedAt: number;
    receivedAt: number;
  } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("unknown");
  const [isStatusLoading, setIsStatusLoading] = useState(false);
  const [scheduleError, setScheduleError] = useState<string | null>(null);
  const isMounted = useRef(true);
  const statusInFlight = useRef(false);
  const scanInFlight = useRef(false);
  const savedDataRef = useRef(emptySavedData);
  const storageQueue = useRef(Promise.resolve());
  const clearedBowlResults = useRef(false);

  const enqueueStorage = useCallback((operation: () => Promise<void>) => {
    const result = storageQueue.current.then(operation);
    // A failed write must not prevent later operations from running.
    storageQueue.current = result.catch(() => {});
    return result;
  }, []);

  const updateSavedData = useCallback((changes: Partial<SavedData>) => {
    const next = { ...savedDataRef.current, ...changes };
    savedDataRef.current = next;
    if (isMounted.current) setSavedData(next);
  }, []);

  useEffect(() => {
    let active = true;
    isMounted.current = true;

    const restoration = enqueueStorage(async () => {
      const [bowlResults, historyEvents, schedules] = await Promise.all([
        loadSavedBowlResults(),
        loadHistoryEvents(),
        loadSchedules(),
      ]);
      if (active) updateSavedData({ bowlResults, historyEvents, schedules });
    });

    void getLatestDetection().then(
      async (detection) => {
        await restoration;
        if (active && !clearedBowlResults.current) setLatestPiDetection(detection);
      },
      (error) => {
        if (active) console.warn("Unable to load latest PawPlate detection", error);
      }
    );

    return () => {
      active = false;
      isMounted.current = false;
    };
  }, [enqueueStorage, updateSavedData]);

  const refreshStatus = useCallback(async (mode?: "poll") => {
    if (mode !== "poll") {
      setIsStatusLoading(true);
      setConnectionState("connecting");
    }
    if (statusInFlight.current) return;

    statusInFlight.current = true;
    const startedAt = Date.now();

    try {
      const nextStatus = await getPawPlateStatus();

      if (isMounted.current) {
        setStatusSnapshot({ value: nextStatus, startedAt, receivedAt: Date.now() });
        setStatusError(null);
        setConnectionState(nextStatus.connected ? "connected" : "disconnected");
      }
    } catch (error) {
      console.warn("PawPlate status check failed", error);

      if (isMounted.current) {
        setStatusError(getStatusErrorMessage(error));
        setConnectionState("disconnected");
      }
    } finally {
      statusInFlight.current = false;
      if (isMounted.current) {
        setIsStatusLoading(false);
      }
    }
  }, []);

  const scanBowl = useCallback(
    async (bowlId: BowlId) => {
      if (scanInFlight.current) {
        return;
      }

      scanInFlight.current = true;
      setScanningBowlId(bowlId);
      setBowlErrors((currentErrors) => ({
        ...currentErrors,
        [bowlId]: null,
      }));

      let saveErrorMessage: string | undefined;
      try {
        const detection = await detectFood(bowlId);

        if (!isMounted.current) {
          return;
        }

        setConnectionState("connected");
        const event = createDetectionHistoryEvent(bowlId, detection);
        await enqueueStorage(async () => {
          const nextResults = {
            ...savedDataRef.current.bowlResults,
            [bowlId]: detection,
          };

          saveErrorMessage = "Could not save the scan on this device. Please try again.";
          await saveBowlResults(nextResults);
          updateSavedData({ bowlResults: nextResults });

          saveErrorMessage = "The bowl result was saved, but PawPlate could not save its history entry.";
          const savedHistory = await saveHistoryEvents([event, ...savedDataRef.current.historyEvents]);
          updateSavedData({ historyEvents: savedHistory });
        });
      } catch (error) {
        console.warn(`PawPlate scan failed for Bowl ${bowlId}`, error);

        if (isMounted.current) {
          setBowlErrors((currentErrors) => ({
            ...currentErrors,
            [bowlId]: saveErrorMessage ?? getDetectionErrorMessage(error),
          }));

          if (error instanceof PawPlateApiError && error.kind === "network") {
            setConnectionState("disconnected");
          }
        }
      } finally {
        scanInFlight.current = false;

        if (isMounted.current) {
          setScanningBowlId(null);
        }
      }
    },
    [enqueueStorage, updateSavedData]
  );

  const clearBowlResults = useCallback(
    () => enqueueStorage(async () => {
      await clearSavedBowlResults();
      updateSavedData({ bowlResults: emptyBowlResults });
      clearedBowlResults.current = true;
      if (isMounted.current) {
        setLatestPiDetection(null);
        setBowlErrors(emptyBowlErrors);
      }
    }),
    [enqueueStorage, updateSavedData]
  );

  const clearHistory = useCallback(
    () => enqueueStorage(async () => {
      await clearHistoryEvents();
      updateSavedData({ historyEvents: [] });
    }),
    [enqueueStorage, updateSavedData]
  );

  const updateSchedules = useCallback(
    (change: (schedules: FeedingSchedule[]) => FeedingSchedule[]) => enqueueStorage(async () => {
      if (isMounted.current) setScheduleError(null);
      const nextSchedules = change(savedDataRef.current.schedules);
      try {
        await saveSchedules(nextSchedules);
        updateSavedData({ schedules: nextSchedules });
      } catch (error) {
        console.warn("Unable to save PawPlate schedules", error);
        if (isMounted.current) setScheduleError("Could not save the schedule change. Please try again.");
      }
    }),
    [enqueueStorage, updateSavedData]
  );

  const addSchedule = useCallback(
    () => updateSchedules((schedules) => {
      const nextBowlId = ((schedules.length % 3) + 1) as BowlId;
      let id = Date.now();
      while (schedules.some((schedule) => schedule.id === String(id))) {
        id++;
      }
      return [...schedules, {
        id: String(id),
        bowlId: nextBowlId,
        time: "8:00 AM",
        enabled: true,
      }];
    }),
    [updateSchedules]
  );

  const toggleSchedule = useCallback(
    (id: string) => updateSchedules((schedules) => schedules.map((schedule) =>
      schedule.id === id ? { ...schedule, enabled: !schedule.enabled } : schedule
    )),
    [updateSchedules]
  );

  const deleteSchedule = useCallback(
    (id: string) => updateSchedules((schedules) => schedules.filter((schedule) => schedule.id !== id)),
    [updateSchedules]
  );

  const { bowlResults: savedBowls, historyEvents, schedules } = savedData;
  const bowlResults = useMemo(() => {
    if (!latestPiDetection || savedBowls[latestPiDetection.bowlId]) return savedBowls;
    return { ...savedBowls, [latestPiDetection.bowlId]: latestPiDetection };
  }, [latestPiDetection, savedBowls]);

  const value = useMemo(
    () => ({
      bowlResults,
      bowlErrors,
      scanningBowlId,
      scanBowl,
      clearBowlResults,
      status: statusSnapshot?.value ?? null,
      statusTiming: statusSnapshot,
      statusError,
      connectionState,
      isStatusLoading,
      refreshStatus,
      historyEvents,
      clearHistory,
      schedules,
      scheduleError,
      addSchedule,
      toggleSchedule,
      deleteSchedule,
    }),
    [
      addSchedule,
      bowlErrors,
      bowlResults,
      clearBowlResults,
      clearHistory,
      connectionState,
      deleteSchedule,
      historyEvents,
      isStatusLoading,
      refreshStatus,
      scanBowl,
      scheduleError,
      scanningBowlId,
      schedules,
      statusError,
      statusSnapshot,
      toggleSchedule,
    ]
  );

  return (
    <PawPlateContext.Provider value={value}>
      {children}
    </PawPlateContext.Provider>
  );
}

export function usePawPlate() {
  const context = useContext(PawPlateContext);

  if (!context) {
    throw new Error("usePawPlate must be used inside PawPlateProvider.");
  }

  return context;
}

function getStatusErrorMessage(error: unknown) {
  if (error instanceof PawPlateApiError && error.kind === "network") {
    return "Unable to connect to PawPlate. Make sure the Raspberry Pi and this device are on the same network.";
  }

  return "Unable to load Raspberry Pi status.";
}

function getDetectionErrorMessage(error: unknown) {
  if (error instanceof PawPlateApiError) {
    switch (error.kind) {
      case "network":
        return "Unable to connect to PawPlate. Make sure the Raspberry Pi and this device are on the same network.";
      case "timeout":
        return "Food detection took too long. Please try again.";
      case "busy":
        return "PawPlate is already analyzing the bowl. Please wait and try again.";
      case "invalid-json":
        return "PawPlate sent an invalid detection response. Please try again.";
      default:
        return "Food detection failed. Please try again.";
    }
  }

  return "Food detection failed. Please try again.";
}
