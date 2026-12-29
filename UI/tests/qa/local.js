// Isolate the entire transport. Never fall back to the platform network.
async function fetchPi(path, options) {
  const response = data => new Response(JSON.stringify(data), { status: 200 });
  const timestamp = new Date().toISOString();
  if (path === "/status") return response({ connected: true, device: "QA", timestamp, food_detection: "shadow" });
  if (path === "/detect-food") return response({ success: true, bowl_id: JSON.parse(options.body).bowl_id,
    captured_at: timestamp, detection_source: "shadow", detection_id: timestamp,
    analysis: { food_class: "unclear", confidence: "low", model_used: "QA fixture" } });
  return new Response("{}", { status: 404 });
}

module.exports = { fetchPi, PI_API_BASE_URL: "https://local.qa.invalid" };
