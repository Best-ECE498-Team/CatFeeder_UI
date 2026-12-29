import { gatewayRequest, uuid } from "./aiGateway";
export { aiOrigin as analysisEndpoint } from "./aiGateway";

export type Capture = { feeder_id: string; detection_id: string; bowl_id: number; captured_at: string };
export type Observations = { appearance: string; texture: string; remaining: string; uncertain: boolean };

function eligible(capture: Capture, feeder: string) {
  const age = Date.now() - Date.parse(capture?.captured_at);
  return capture?.feeder_id === feeder && Object.keys(capture).length === 4 &&
    typeof capture.detection_id === "string" && uuid.test(capture.detection_id)
    && [1, 2, 3].includes(capture.bowl_id) && typeof capture.captured_at === "string"
    && age >= 0 && age <= 300_000;
}

export async function requestAnalysis(feeder: string, token: string, signal: AbortSignal, consented?: Capture) {
  if (consented && !eligible(consented, feeder)) return;
  const data = await gatewayRequest("bowl-analysis", feeder, token, signal, {
    body: consented ? { detection_id: consented.detection_id, image_consent: true } : undefined,
  });
  if (!consented) return eligible(data, feeder) ? data as Capture : undefined;
  if (typeof data?.uncertain !== "boolean" || Object.keys(data).length !== 4 ||
    !["wet_food", "liquid", "empty", "unknown"].includes(data.appearance) ||
    !["smooth", "chunky", "mixed", "unknown"].includes(data.texture) ||
    !["none", "little", "some", "most", "unknown"].includes(data.remaining)) return;
  return data as Observations;
}
