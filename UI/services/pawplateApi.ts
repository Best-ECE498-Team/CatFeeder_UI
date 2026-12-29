import { fetchPi } from "../constants/api";

const DEFAULT_TIMEOUT_MS = 15000;
export const FOOD_DETECTION_TIMEOUT_MS = 90000;

export type TemperatureReading =
  | { state: "fresh" | "stale"; celsius: number }
  | { state: "unavailable"; celsius: null };

export const THERMAL_CHANNELS = [
  ["serving_food_ir", "Serving food surface (IR)"],
  ["cooling_1_food_ir", "Cooling 1 food surface (IR)"],
  ["cooling_2_food_ir", "Cooling 2 food surface (IR)"],
  ["heatsink_1_ntc", "Heatsink 1 temperature (NTC)"],
  ["heatsink_2_ntc", "Heatsink 2 temperature (NTC)"],
  ["accessible_surface", "Modeled accessible surface"],
] as const;

type ThermalChannel = (typeof THERMAL_CHANNELS)[number][0];
type ThermalStatus = {
  source: "simulator";
  temperatures: Record<ThermalChannel, TemperatureReading>;
  heater_state: "idle" | "heating" | "cutoff" | "unknown";
  cooling_state: "cooling" | "holding" | "unknown";
  fault: "none" | "sensor_missing" | "overheat" | "heat_failed" | "unknown";
};

type PowerStatus = {
  source: "simulator";
  state: "fresh" | "stale" | "unavailable";
  sample_age_ms: number | null;
  power_source: "wall" | "battery" | "offline" | "unknown";
  battery_percent: number | null;
  charge_state: "charging" | "full" | "discharging" | "depleted" | "unknown";
};

const SIMULATOR_FAULTS = ["communication_lost", "thermal_telemetry_lost", "actuator_jammed", "sensor_missing", "overheat", "heat_failed",
  "power_lost", "battery_low", "battery_monitor_unavailable"] as const;
type SimulatorFault = (typeof SIMULATOR_FAULTS)[number];
type FaultMonitor = { active: SimulatorFault[]; last_reported: SimulatorFault[]; observed: boolean; can_recover: boolean };

type HardwareStatus = {
  board_link: "online" | "unknown" | "unreachable";
  sample_age_ms: number | null;
  temperatures: {
    heater_ntc: TemperatureReading;
    cooler_1_ntc: TemperatureReading;
    cooler_2_ntc: TemperatureReading;
  };
  thermal?: ThermalStatus;
  power?: PowerStatus;
};

type ClassifierMode = "legacy" | "shadow" | "local_only" | "hybrid";

function isClassifierMode(mode: unknown): mode is ClassifierMode {
  return mode === "legacy" || mode === "shadow" || mode === "local_only" || mode === "hybrid";
}

export type PawPlateStatus = {
  device: string;
  connected: boolean;
  detection_in_progress?: boolean;
  raspberry_pi_ip: string;
  bowl_id: number;
  food_detected: boolean;
  food_level: string;
  timestamp: string;
  hardware?: HardwareStatus;
  manual_feeding?: "simulator";
  scheduled_feeding?: "simulator";
  food_detection?: ClassifierMode | "simulator" | "unavailable";
  requested_food_detection?: ClassifierMode;
  fault_monitor?: FaultMonitor;
};

export function isSimulatorStatus(status: PawPlateStatus | null) {
  return status?.food_detection === "simulator" || status?.manual_feeding === "simulator" ||
    status?.scheduled_feeding === "simulator" || status?.hardware?.thermal?.source === "simulator" ||
    status?.hardware?.power?.source === "simulator";
}

export type FoodClass =
  | "empty_bowl"
  | "pate_wet_food_bowl"
  | "stew_wet_food_bowl"
  | "milk_bowl"
  | "unclear"
  | "unsupported";

export type FoodAnalysis = {
  foodClass: FoodClass;
  confidence: string;
  uncertain: boolean;
  notes: string;
  displayName: string;
  foodPresent: boolean;
  runtimeSeconds?: number;
  modelUsed?: string;
  imageFilename?: string;
};

export type BowlId = 1 | 2 | 3;

export type ManualFeedResult = {
  status: "running" | "completed" | "failed" | "unconfirmed" | "skipped";
  detail: string;
  finished_at: string | null;
};

export type ScheduleDraft = { bowl_id: BowlId; time: string; enabled: boolean };
export type SimulatorSchedule = ScheduleDraft & { id: number };
export type ScheduledRun = {
  schedule_id: number;
  day: string;
  bowl_id: BowlId;
  status: "completed" | "failed" | "unconfirmed" | "skipped";
  detail: string;
  timestamp: string;
};
export type SimulatorSchedules = { timezone: string; schedules: SimulatorSchedule[]; runs: ScheduledRun[] };

export const SCHEDULE_TIME = /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/;
const SCHEDULES_PATH = "/simulator/schedules";

export async function getSimulatorSchedules(): Promise<SimulatorSchedules> {
  const snapshot = await requestJson<unknown>(SCHEDULES_PATH);
  if (!isRecord(snapshot) || typeof snapshot.timezone !== "string" || !snapshot.timezone ||
      !Array.isArray(snapshot.schedules) || !Array.isArray(snapshot.runs) ||
      !snapshot.schedules.every(isSchedule) || !snapshot.runs.every(isScheduledRun)) {
    throw new PawPlateApiError("The simulator returned invalid schedules or history.", "backend");
  }
  return { timezone: snapshot.timezone, schedules: snapshot.schedules, runs: snapshot.runs };
}

function isSchedule(row: unknown): row is SimulatorSchedule {
  return isRecord(row) && typeof row.id === "number" && Number.isSafeInteger(row.id) && row.id > 0 &&
    (row.bowl_id === 1 || row.bowl_id === 2 || row.bowl_id === 3) && typeof row.enabled === "boolean" &&
    typeof row.time === "string" && SCHEDULE_TIME.test(row.time);
}

function isScheduledRun(row: unknown): row is ScheduledRun {
  return isRecord(row) && typeof row.schedule_id === "number" && Number.isSafeInteger(row.schedule_id) && row.schedule_id > 0 &&
    (row.bowl_id === 1 || row.bowl_id === 2 || row.bowl_id === 3) && typeof row.day === "string" &&
    typeof row.detail === "string" && typeof row.timestamp === "string" && Number.isFinite(Date.parse(row.timestamp)) &&
    (row.status === "completed" || row.status === "failed" || row.status === "unconfirmed" || row.status === "skipped");
}

export async function saveSimulatorSchedule(draft: ScheduleDraft, id?: number) {
  const response = await requestJson<unknown>(id === undefined ? SCHEDULES_PATH : `${SCHEDULES_PATH}/${id}`, {
    method: id === undefined ? "POST" : "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ bowl_id: draft.bowl_id, time: draft.time, enabled: draft.enabled }),
  });
  if (!isSchedule(response) || (id !== undefined && response.id !== id) || response.bowl_id !== draft.bowl_id ||
      response.time !== draft.time || response.enabled !== draft.enabled) {
    throw new PawPlateApiError("The simulator did not confirm the schedule change.", "backend");
  }
  return response;
}

export async function deleteSimulatorSchedule(id: number) {
  await requestJson<null>(`${SCHEDULES_PATH}/${id}`, { method: "DELETE" });
}

export type FoodDetectionResponse = {
  success: boolean;
  detectionSource?: "simulator" | "legacy" | "shadow" | "local" | "cloud";
  detectionId?: string;
  bowlId: BowlId;
  capturedAt: string;
  completedAt?: string;
  totalRuntimeSeconds?: number;
  capturedImageFilename?: string;
  processedImageFilename?: string;
  analysis: FoodAnalysis;
};

type ApiErrorKind =
  | "backend"
  | "busy"
  | "invalid-json"
  | "network"
  | "not-found"
  | "timeout";

export class PawPlateApiError extends Error {
  kind: ApiErrorKind;
  status?: number;

  constructor(message: string, kind: ApiErrorKind, status?: number) {
    super(message);
    this.name = "PawPlateApiError";
    this.kind = kind;
    this.status = status;
  }
}

type BackendFoodAnalysis = {
  food_class?: string;
  confidence?: string;
  uncertain?: boolean;
  notes?: string;
  display_name?: string;
  food_present?: boolean;
  runtime_seconds?: number;
  model_used?: string;
  image_filename?: string;
};

type BackendFoodDetectionResponse = {
  success?: boolean;
  detection_source?: unknown;
  detection_id?: string;
  bowl_id?: number;
  captured_at?: string;
  completed_at?: string;
  total_runtime_seconds?: number;
  captured_image_filename?: string;
  processed_image_filename?: string;
  analysis?: BackendFoodAnalysis;
};

type MaybeWrappedFoodDetectionResponse = BackendFoodDetectionResponse & {
  data?: BackendFoodDetectionResponse;
};

export async function getPawPlateStatus(): Promise<PawPlateStatus> {
  const { hardware, manual_feeding, scheduled_feeding, food_detection, requested_food_detection, fault_monitor, ...status } = await requestJson<
    Omit<PawPlateStatus, "hardware" | "manual_feeding" | "scheduled_feeding" | "food_detection" | "fault_monitor"> &
      { hardware?: unknown; manual_feeding?: unknown; scheduled_feeding?: unknown; food_detection?: unknown; fault_monitor?: unknown }
  >("/status");
  const validatedHardware = parseHardwareStatus(hardware);
  const faults = parseFaultMonitor(fault_monitor);
  return {
    ...status,
    ...(validatedHardware && { hardware: validatedHardware }),
    ...(manual_feeding === "simulator" && { manual_feeding }),
    ...(scheduled_feeding === "simulator" && { scheduled_feeding }),
    ...((food_detection === "simulator" || food_detection === "unavailable" || isClassifierMode(food_detection)) && { food_detection }),
    ...(food_detection === "unavailable" && isClassifierMode(requested_food_detection) && { requested_food_detection }),
    ...(faults && { fault_monitor: faults }),
  };
}

export function parseFaultMonitor(value: unknown): FaultMonitor | undefined {
  if (!isRecord(value) || !Array.isArray(value.active) || typeof value.observed !== "boolean" ||
      typeof value.can_recover !== "boolean" || !value.active.every((item) => SIMULATOR_FAULTS.includes(item))) return;
  const active = [...new Set<SimulatorFault>(value.active)];
  const lastReported = Array.isArray(value.last_reported) ? value.last_reported.filter(
    (item) => SIMULATOR_FAULTS.includes(item) && !active.includes(item)
  ) : [];
  return { active, last_reported: [...new Set(lastReported)], observed: value.observed,
    can_recover: value.can_recover && (active.includes("actuator_jammed") || active.includes("overheat")) };
}

export async function requestSimulatorRecovery() {
  const response = await requestJson<unknown>("/simulator/recover", { method: "POST" });
  if (!isRecord(response) || (response.outcome !== "recovered" && response.outcome !== "clear")) {
    throw new PawPlateApiError("The simulator did not confirm recovery.", "invalid-json");
  }
  return response.outcome;
}

export async function requestManualFeed(requestId: string, bowlId: BowlId, check: boolean): Promise<ManualFeedResult> {
  const path = "/simulator/manual-feed";
  const response = check
    ? await requestJson<unknown>(`${path}/${encodeURIComponent(requestId)}`)
    : await requestJson<unknown>(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ request_id: requestId, bowl_id: bowlId }),
      });
  if (!isRecord(response) || response.request_id !== requestId || response.bowl_id !== bowlId) {
    throw new PawPlateApiError("The simulator returned a different feeding request.", "backend");
  }
  const { status, detail, finished_at } = response;
  if (
    typeof detail !== "string" || !detail ||
    (status === "running"
      ? finished_at !== null
      : (status !== "completed" && status !== "failed" && status !== "unconfirmed" && status !== "skipped") ||
        typeof finished_at !== "string" || !Number.isFinite(Date.parse(finished_at)))
  ) {
    throw new PawPlateApiError("The simulator returned an invalid feeding result.", "backend");
  }
  return { status, detail, finished_at } as ManualFeedResult;
}

export function parseHardwareStatus(value: unknown): HardwareStatus | undefined {
  if (!isRecord(value)) return;

  const { board_link, sample_age_ms, temperatures, thermal, power } = value;
  if (
    (board_link !== "online" && board_link !== "unknown" && board_link !== "unreachable") ||
    (sample_age_ms !== null &&
      (typeof sample_age_ms !== "number" || !Number.isSafeInteger(sample_age_ms) || sample_age_ms < 0)) ||
    !isRecord(temperatures)
  ) return;

  const validatedThermal = parseThermal(thermal, sample_age_ms);
  const validatedPower = parsePower(power);
  return {
    board_link,
    sample_age_ms,
    temperatures: {
      heater_ntc: parseTemperature(temperatures.heater_ntc, sample_age_ms),
      cooler_1_ntc: parseTemperature(temperatures.cooler_1_ntc, sample_age_ms),
      cooler_2_ntc: parseTemperature(temperatures.cooler_2_ntc, sample_age_ms),
    },
    ...(validatedThermal && { thermal: validatedThermal }),
    ...(validatedPower && { power: validatedPower }),
  };
}

function parsePower(value: unknown): PowerStatus | undefined {
  if (!isRecord(value) || value.source !== "simulator") return;
  const { state, sample_age_ms, power_source, battery_percent, charge_state } = value;
  if (state === "unavailable") {
    return { source: "simulator", state, sample_age_ms: null, power_source: "unknown", battery_percent: null, charge_state: "unknown" };
  }
  if ((state !== "fresh" && state !== "stale") || typeof sample_age_ms !== "number" ||
      !Number.isSafeInteger(sample_age_ms) || sample_age_ms < 0 ||
      (battery_percent !== null && (typeof battery_percent !== "number" || !Number.isInteger(battery_percent) ||
        battery_percent < 0 || battery_percent > 100))) return;

  if (state === "stale") {
    return { source: "simulator", state, sample_age_ms, power_source: "unknown", battery_percent, charge_state: "unknown" };
  }
  const wallCharge = battery_percent === 100 ? "full" : "charging";
  if (power_source === "wall" && charge_state === (battery_percent === null ? "unknown" : wallCharge)) {
    return { source: "simulator", state, sample_age_ms, power_source, battery_percent,
      charge_state: battery_percent === null ? "unknown" : wallCharge };
  }
  if (
      (power_source === "battery" && battery_percent !== null && battery_percent > 0 && charge_state === "discharging") ||
      (power_source === "offline" && battery_percent === 0 && charge_state === "depleted")) {
    return { source: "simulator", state, sample_age_ms, power_source, battery_percent, charge_state };
  }
}

function parseThermal(value: unknown, age: number | null): ThermalStatus | undefined {
  if (!isRecord(value) || value.source !== "simulator" || !isRecord(value.temperatures)) return;
  const { heater_state, cooling_state, fault, temperatures } = value;
  return {
    source: "simulator",
    heater_state: heater_state === "idle" || heater_state === "heating" || heater_state === "cutoff" ? heater_state : "unknown",
    cooling_state: cooling_state === "cooling" || cooling_state === "holding" ? cooling_state : "unknown",
    fault: fault === "none" || fault === "sensor_missing" || fault === "overheat" || fault === "heat_failed" ? fault : "unknown",
    temperatures: Object.fromEntries(THERMAL_CHANNELS.map(([name]) => [name, parseTemperature(temperatures[name], age)])) as
      Record<ThermalChannel, TemperatureReading>,
  };
}

function parseTemperature(value: unknown, sampleAge: number | null): TemperatureReading {
  if (sampleAge !== null && isRecord(value)) {
    const { state, celsius } = value;
    if ((state === "fresh" || state === "stale") &&
        typeof celsius === "number" && Number.isInteger(celsius) &&
        celsius >= -32768 && celsius <= 32767) {
      return { state, celsius };
    }
  }
  return { state: "unavailable", celsius: null };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function detectFood(bowlId = 1): Promise<FoodDetectionResponse> {
  const response = await requestJson<MaybeWrappedFoodDetectionResponse>(
    "/detect-food",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bowl_id: bowlId }),
    },
    FOOD_DETECTION_TIMEOUT_MS
  );

  return parseFoodDetectionResponse(response, bowlId);
}

function parseSimulatorDetections(data: unknown) {
  if (!Array.isArray(data)) throw new PawPlateApiError("Invalid simulator detection results.", "invalid-json");
  const seen = new Set<BowlId>();
  return data.map((row) => {
    if (!isRecord(row) || row.success !== true || row.detection_source !== "simulator" ||
        typeof row.detection_id !== "string" || !row.detection_id || typeof row.captured_at !== "string" ||
        !Number.isFinite(Date.parse(row.captured_at)) || (row.bowl_id !== 1 && row.bowl_id !== 2 && row.bowl_id !== 3) ||
        seen.has(row.bowl_id)) {
      throw new PawPlateApiError("Invalid simulator bowl identification.", "invalid-json");
    }
    seen.add(row.bowl_id);
    return parseFoodDetectionResponse(row, row.bowl_id);
  });
}

export async function getSimulatorDetections() {
  return parseSimulatorDetections(await requestJson<unknown>("/simulator/detections"));
}

export async function detectAllSimulatorBowls() {
  const response = await requestJson<unknown>("/simulator/detect-all", { method: "POST" }, FOOD_DETECTION_TIMEOUT_MS);
  if (!isRecord(response) || !isRecord(response.errors)) {
    throw new PawPlateApiError("Invalid simulator scan response.", "invalid-json");
  }
  const detections = parseSimulatorDetections(response.detections);
  const errors: Partial<Record<BowlId, string>> = {};
  for (const bowl of [1, 2, 3] as const) {
    const detail = response.errors[bowl];
    if (typeof detail === "string" && detail && !detections.some((item) => item.bowlId === bowl)) errors[bowl] = detail;
    else if (detail !== undefined || !detections.some((item) => item.bowlId === bowl)) {
      throw new PawPlateApiError("The simulator did not report one outcome for each bowl.", "invalid-json");
    }
  }
  return { detections, errors };
}

export async function getLatestDetection(): Promise<FoodDetectionResponse | null> {
  try {
    const response = await requestJson<MaybeWrappedFoodDetectionResponse>(
      "/latest-detection"
    );

    return parseFoodDetectionResponse(response);
  } catch (error) {
    if (error instanceof PawPlateApiError && error.kind === "not-found") {
      return null;
    }

    throw error;
  }
}

async function requestJson<T>(
  path: string,
  init?: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS
): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchPi(path, {
      ...init,
      signal: controller.signal,
    });
    const json = await parseJsonBody(response);

    if (!response.ok) {
      throw createHttpError(response.status, json);
    }

    return json as T;
  } catch (error) {
    if (error instanceof PawPlateApiError) {
      throw error;
    }

    if (error instanceof Error && error.name === "AbortError") {
      throw new PawPlateApiError("Request timed out.", "timeout");
    }

    console.warn("PawPlate API request failed", error);
    throw new PawPlateApiError("Network request failed.", "network");
  } finally {
    clearTimeout(timeout);
  }
}

async function parseJsonBody(response: Response): Promise<unknown> {
  const text = await response.text();

  if (!text) {
    return null;
  }

  try {
    return JSON.parse(text);
  } catch (error) {
    if (!response.ok) {
      return null;
    }

    console.warn("PawPlate API returned invalid JSON", error);
    throw new PawPlateApiError("Invalid JSON response.", "invalid-json");
  }
}

function createHttpError(status: number, body: unknown) {
  const detail = extractDetail(body);

  if (status === 404) {
    return new PawPlateApiError(detail || "Not found.", "not-found", status);
  }

  if (status === 409) {
    return new PawPlateApiError(
      detail || "PawPlate is already analyzing the bowl.",
      "busy",
      status
    );
  }

  return new PawPlateApiError(
    detail || `Backend request failed with ${status}.`,
    "backend",
    status
  );
}

function extractDetail(body: unknown) {
  if (!body || typeof body !== "object" || !("detail" in body)) {
    return null;
  }

  const detail = (body as { detail?: unknown }).detail;

  if (typeof detail === "string") {
    return detail;
  }

  try {
    return JSON.stringify(detail);
  } catch {
    return null;
  }
}

function parseFoodDetectionResponse(
  response: MaybeWrappedFoodDetectionResponse,
  requestedBowlId?: number
): FoodDetectionResponse {
  const detection = unwrapFoodDetectionResponse(response);
  if (detection?.success === false || response?.success === false) {
    throw new PawPlateApiError("PawPlate reported a failed scan.", "backend");
  }

  const analysis = detection?.analysis;
  if (typeof analysis?.food_class !== "string" || !analysis.food_class.trim()) {
    throw new PawPlateApiError(
      "Detection response is missing analysis data.",
      "invalid-json"
    );
  }

  // Older latest-detection responses without a bowl ID refer to Bowl 1.
  const bowlId = detection.bowl_id ?? response.bowl_id ?? requestedBowlId ?? 1;
  if (
    (bowlId !== 1 && bowlId !== 2 && bowlId !== 3) ||
    (requestedBowlId !== undefined && bowlId !== requestedBowlId) ||
    (response.bowl_id != null && response.bowl_id !== bowlId)
  ) {
    throw new PawPlateApiError("Detection response identifies the wrong bowl.", "invalid-json");
  }

  const source = detection.detection_source;
  const shadow = source === "shadow";
  const foodClass = shadow ? "unclear" : normalizeFoodClass(analysis.food_class);

  return {
    success: true,
    detectionSource: source === "simulator" || source === "legacy" || source === "local" ||
      source === "cloud" || source === "shadow" ? source : undefined,
    detectionId: detection.detection_id,
    bowlId,
    capturedAt: typeof detection.captured_at === "string" ? detection.captured_at : "",
    completedAt: detection.completed_at,
    totalRuntimeSeconds: detection.total_runtime_seconds,
    capturedImageFilename: detection.captured_image_filename,
    processedImageFilename: detection.processed_image_filename,
    analysis: {
      foodClass,
      confidence: typeof analysis.confidence === "string" && (!shadow || analysis.confidence === "low") ? analysis.confidence : "unknown",
      uncertain:
        Boolean(analysis.uncertain) ||
        foodClass === "unclear" ||
        foodClass === "unsupported",
      notes: shadow ? "" : analysis.notes ?? "",
      displayName: shadow ? "Unclear" : analysis.display_name || getFoodClassDisplayName(foodClass),
      foodPresent: !shadow && Boolean(analysis.food_present),
      runtimeSeconds: analysis.runtime_seconds,
      modelUsed: typeof analysis.model_used === "string" ? analysis.model_used.trim() : undefined,
      imageFilename: analysis.image_filename,
    },
  };
}

function unwrapFoodDetectionResponse(
  response: MaybeWrappedFoodDetectionResponse
): BackendFoodDetectionResponse {
  const maybeData = response?.data;

  if (hasFoodDetectionData(maybeData)) {
    return maybeData;
  }

  return response;
}

function hasFoodDetectionData(
  value: BackendFoodDetectionResponse | undefined
): value is BackendFoodDetectionResponse {
  return Boolean(value && typeof value === "object" && "analysis" in value);
}

export function normalizeFoodClass(foodClass: string): FoodClass {
  const normalized = foodClass
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

  switch (normalized) {
    case "empty_bowl":
    case "empty":
      return "empty_bowl";
    case "pate_wet_food_bowl":
    case "pate_wet_food":
      return "pate_wet_food_bowl";
    case "stew_wet_food_bowl":
    case "stew_wet_food":
      return "stew_wet_food_bowl";
    case "milk_bowl":
    case "milk":
      return "milk_bowl";
    case "unclear":
    case "unknown":
      return "unclear";
    default:
      return "unsupported";
  }
}

export function getFoodClassDisplayName(foodClass: FoodClass | string) {
  switch (foodClass) {
    case "empty_bowl":
      return "Empty Bowl";
    case "pate_wet_food_bowl":
      return "Pate Wet Food";
    case "stew_wet_food_bowl":
      return "Stew Wet Food";
    case "milk_bowl":
      return "Milk";
    case "unclear":
      return "Unclear";
    case "unsupported":
      return "Unsupported Result";
    default:
      return "Unclear";
  }
}

export function getConfidenceDisplayName(confidence: string) {
  switch (typeof confidence === "string" && confidence.toLowerCase()) {
    case "low":
      return "Low Confidence";
    case "medium":
      return "Medium Confidence";
    case "high":
      return "High Confidence";
    default:
      return "Confidence unavailable";
  }
}
