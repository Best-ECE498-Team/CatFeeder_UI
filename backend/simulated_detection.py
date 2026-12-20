"""Deterministic camera and classifier fixtures for the isolated simulator."""

from pathlib import Path


CLASSES = {
    (145, 87, 68): "pate_wet_food_bowl",
    (101, 70, 54): "stew_wet_food_bowl",
    (244, 240, 213): "milk_bowl",
    (112, 126, 126): "empty_bowl",
}
COLORS = tuple(CLASSES)
SIZE = 512
BORDER = 4
CAPTURE_SIZE = SIZE + BORDER * 2


def ppm_header(size):
    return f"P6\n{size} {size}\n255\n".encode("ascii")


def capture(folder: Path, detection_id, bowl, scenario):
    color = COLORS[bowl - 1]
    if scenario == "empty":
        color = COLORS[3]
    elif scenario == "unclear":
        color = (7, 8, 9)

    folder.mkdir(exist_ok=True)
    image = folder / f"{detection_id}_bowl_{bowl}.ppm"
    edge = bytes((35, 40, 40)) * BORDER
    border_row = edge * (CAPTURE_SIZE // BORDER)
    bowl_row = edge + bytes(color) * SIZE + edge
    image.write_bytes(ppm_header(CAPTURE_SIZE) + border_row * BORDER + bowl_row * SIZE + border_row * BORDER)
    return image


def preprocess(image):
    header = ppm_header(CAPTURE_SIZE)
    data = image.read_bytes()
    if not data.startswith(header) or len(data) != len(header) + CAPTURE_SIZE**2 * 3:
        raise ValueError("Invalid simulated camera image")
    cropped = image.with_stem(f"{image.stem}_crop")
    rows = []
    for row in range(BORDER, BORDER + SIZE):
        offset = len(header) + (row * CAPTURE_SIZE + BORDER) * 3
        rows.append(data[offset:offset + SIZE * 3])
    cropped.write_bytes(ppm_header(SIZE) + b"".join(rows))
    return cropped


def classify(image):
    header = ppm_header(SIZE)
    data = image.read_bytes()
    if not data.startswith(header) or len(data) != len(header) + SIZE**2 * 3:
        return None
    food_class = CLASSES.get(tuple(data[len(header):len(header) + 3]))
    return {"food_class": food_class, "confidence": "high", "notes": "Simulated bowl image."}


def validate(analysis):
    if isinstance(analysis, dict):
        food_class, confidence, notes = (analysis.get(key) for key in ("food_class", "confidence", "notes"))
        if food_class in CLASSES.values() and confidence in ("medium", "high") and isinstance(notes, str):
            return {"food_class": food_class, "confidence": confidence, "notes": notes,
                    "uncertain": False, "food_present": food_class != "empty_bowl"}
    return {"food_class": "unclear", "confidence": "low", "notes": "Simulated bowl contents could not be confirmed.",
            "uncertain": True, "food_present": False}
