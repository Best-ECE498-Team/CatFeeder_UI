import base64
import json
import mimetypes
import os
import time
from pathlib import Path
from typing import Any

from dotenv import load_dotenv
from openai import OpenAI


# Load the .env file located in the backend directory.
ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH)


# Keep using the model that is already working.
# It can be changed later through backend/.env.
MODEL = os.getenv(
    "OPENAI_MODEL",
    "gpt-5.4-mini",
)


# User-friendly names returned to the React Native app.
FOOD_CLASS_DISPLAY_NAMES = {
    "empty_bowl": "Empty Bowl",
    "pate_wet_food_bowl": "Pâté Wet Food",
    "stew_wet_food_bowl": "Stew Wet Food",
    "milk_bowl": "Milk",
}


# These are the only classes that the cloud model may return.
FOOD_CLASSIFICATION_SCHEMA = {
    "type": "object",
    "properties": {
        "food_class": {
            "type": "string",
            "enum": [
                "empty_bowl",
                "pate_wet_food_bowl",
                "stew_wet_food_bowl",
                "milk_bowl",
            ],
            "description": (
                "The single closest PawPlate classification "
                "for the visible bowl contents."
            ),
        },
        "confidence": {
            "type": "string",
            "enum": [
                "low",
                "medium",
                "high",
            ],
            "description": (
                "The model's confidence in the selected food class."
            ),
        },
        "uncertain": {
            "type": "boolean",
            "description": (
                "True when the image is unclear, poorly lit, blocked, "
                "blurry, or does not closely match one class."
            ),
        },
        "notes": {
            "type": "string",
            "description": (
                "A brief explanation of the visible features that "
                "support the selected classification."
            ),
        },
    },
    "required": [
        "food_class",
        "confidence",
        "uncertain",
        "notes",
    ],
    "additionalProperties": False,
}


def image_to_data_url(
    image_path: Path | str,
) -> str:
    """
    Convert an image file into a Base64 data URL that can
    be supplied to the OpenAI Responses API.
    """

    image_path = Path(image_path)

    if not image_path.exists():
        raise FileNotFoundError(
            f"Image not found: {image_path}"
        )

    if not image_path.is_file():
        raise FileNotFoundError(
            f"Image path is not a file: {image_path}"
        )

    mime_type, _ = mimetypes.guess_type(
        str(image_path)
    )

    if mime_type is None:
        mime_type = "image/jpeg"

    try:
        with image_path.open("rb") as image_file:
            encoded_image = base64.b64encode(
                image_file.read()
            ).decode("utf-8")

    except OSError as error:
        raise RuntimeError(
            f"Unable to read image: {image_path}"
        ) from error

    return (
        f"data:{mime_type};base64,"
        f"{encoded_image}"
    )


def analyze_food_image(
    image_path: Path | str,
) -> dict[str, Any]:
    """
    Send a bowl image to the cloud vision model and classify
    it into one of the four PawPlate classes.

    Returned analysis fields:

    - food_class
    - confidence
    - uncertain
    - notes
    - display_name
    - food_present
    - runtime_seconds
    - model_used
    - image_filename
    """

    image_path = Path(image_path)

    if not image_path.exists():
        raise FileNotFoundError(
            f"Image not found: {image_path}"
        )

    api_key = os.getenv("OPENAI_API_KEY")

    if not api_key:
        raise RuntimeError(
            "OPENAI_API_KEY is missing. "
            "Check ~/PawPlate/backend/.env."
        )

    client = OpenAI(
        api_key=api_key,
        timeout=90.0,
    )

    image_data_url = image_to_data_url(
        image_path
    )

    prompt = """
You are the image-classification component of PawPlate,
an automatic pet-feeding system.

Classify the visible bowl contents into exactly one of
these four classes:

1. empty_bowl

Use this class when the bowl has no meaningful amount of
food or liquid remaining. A few crumbs, stains, smears, or
small traces of residue may still count as an empty bowl.

2. pate_wet_food_bowl

Use this class when the bowl contains wet food that appears
mostly smooth, dense, mashed, uniform, or paste-like. Pâté
should not contain clearly separated chunks floating in
visible gravy or broth.

3. stew_wet_food_bowl

Use this class when the bowl contains wet food with visible
chunks, pieces, cubes, flakes, or shredded food, commonly
surrounded by gravy, broth, or sauce.

4. milk_bowl

Use this class when the bowl primarily contains a white or
off-white liquid resembling milk. It should appear mainly
liquid rather than solid wet food.

Classification rules:

- Select exactly one of the four classes.
- Base the classification only on visible evidence.
- Do not identify a food brand, flavour, ingredients,
  nutritional content, weight, or exact quantity.
- Do not classify the bowl's colour or material as food.
- Use visible texture to distinguish pâté from stew.
- If the image is unclear, blurry, blocked, dark, or does
  not clearly match one class, select the closest class,
  set uncertain to true, and use low confidence.
- Keep notes brief and describe only visible features.
- Return only the required structured result.
""".strip()

    start_time = time.perf_counter()

    try:
        response = client.responses.create(
            model=MODEL,
            input=[
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "input_text",
                            "text": prompt,
                        },
                        {
                            "type": "input_image",
                            "image_url": image_data_url,

                            # High detail helps distinguish
                            # smooth pâté from chunky stew.
                            "detail": "high",
                        },
                    ],
                }
            ],
            text={
                "format": {
                    "type": "json_schema",
                    "name": (
                        "pawplate_food_classification"
                    ),
                    "strict": True,
                    "schema": (
                        FOOD_CLASSIFICATION_SCHEMA
                    ),
                }
            },
        )

    except Exception as error:
        raise RuntimeError(
            f"Cloud food classification request failed: {error}"
        ) from error

    runtime_seconds = (
        time.perf_counter() - start_time
    )

    if not response.output_text:
        raise RuntimeError(
            "The cloud model returned an empty response."
        )

    try:
        result = json.loads(
            response.output_text
        )

    except json.JSONDecodeError as error:
        raise RuntimeError(
            "The cloud model did not return valid JSON."
        ) from error

    food_class = result.get("food_class")

    if food_class not in FOOD_CLASS_DISPLAY_NAMES:
        raise RuntimeError(
            "The cloud model returned an unsupported "
            f"food class: {food_class}"
        )

    confidence = result.get("confidence")

    if confidence not in {
        "low",
        "medium",
        "high",
    }:
        raise RuntimeError(
            "The cloud model returned an unsupported "
            f"confidence value: {confidence}"
        )

    if not isinstance(
        result.get("uncertain"),
        bool,
    ):
        raise RuntimeError(
            "The cloud model returned an invalid "
            "uncertain value."
        )

    if not isinstance(
        result.get("notes"),
        str,
    ):
        raise RuntimeError(
            "The cloud model returned invalid notes."
        )

    # These fields are generated by the backend so that
    # the values remain consistent.
    result["display_name"] = (
        FOOD_CLASS_DISPLAY_NAMES[food_class]
    )

    result["food_present"] = (
        food_class != "empty_bowl"
    )

    result["runtime_seconds"] = round(
        runtime_seconds,
        2,
    )

    result["model_used"] = MODEL

    result["image_filename"] = (
        image_path.name
    )

    return result


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print(
            "Usage: python analyze_food.py "
            "path_to_image.jpg"
        )
        raise SystemExit(1)

    try:
        analysis_result = analyze_food_image(
            sys.argv[1]
        )

        print(
            json.dumps(
                analysis_result,
                indent=2,
                ensure_ascii=False,
            )
        )

    except Exception as error:
        print(
            f"Food analysis failed: {error}"
        )
        raise SystemExit(1)