import json
from datetime import datetime, timezone
from pathlib import Path

from analyze_food import analyze_food_image
from camera_capture import capture_food_image
from image_processing import process_food_image


RESULTS_DIR = (
    Path.home()
    / "PawPlate"
    / "backend"
    / "results"
)

RESULTS_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


def main() -> None:
    """
    Manually test the full food-classification
    workflow without using FastAPI or the app.
    """

    print(
        "Starting PawPlate four-class "
        "food-detection test..."
    )

    print(
        "\nThe available classes are:"
    )

    print(
        "1. Empty bowl"
    )

    print(
        "2. Pate wet food bowl"
    )

    print(
        "3. Stew wet food bowl"
    )

    print(
        "4. Milk bowl"
    )

    print(
        "\nPlace the test bowl under the camera."
    )

    input(
        "Press Enter when the bowl is positioned..."
    )

    print(
        "\n1. Capturing image..."
    )

    captured_image_path = capture_food_image(
        label="manual_classification_test"
    )

    print(
        f"Captured image: "
        f"{captured_image_path}"
    )

    print(
        "\n2. Processing image..."
    )

    processed_image_path = process_food_image(
        captured_image_path
    )

    print(
        f"Processed image: "
        f"{processed_image_path}"
    )

    print(
        "\n3. Sending image to "
        "the cloud classifier..."
    )

    analysis = analyze_food_image(
        processed_image_path
    )

    completed_at = datetime.now(
        timezone.utc
    )

    result = {
        "success": True,
        "source": "manual_test",
        "bowl_id": 1,
        "completed_at": (
            completed_at.isoformat()
        ),
        "captured_image_filename": (
            captured_image_path.name
        ),
        "processed_image_filename": (
            processed_image_path.name
        ),
        "analysis": analysis,
    }

    file_timestamp = (
        completed_at.strftime(
            "%Y%m%d_%H%M%S_%f"
        )
    )

    result_path = (
        RESULTS_DIR
        / (
            "manual_classification_"
            f"{file_timestamp}.json"
        )
    )

    result_path.write_text(
        json.dumps(
            result,
            indent=2,
        ),
        encoding="utf-8",
    )

    print(
        "\n4. Classification complete."
    )

    print(
        json.dumps(
            result,
            indent=2,
        )
    )

    print(
        f"\nResult saved to: {result_path}"
    )


if __name__ == "__main__":
    main()