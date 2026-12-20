import json
import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from threading import Lock
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from bowl_positioning import BOWL_IDS, BowlPositionError, SimulatedBowlPositioner
from temperature_telemetry import Telemetry

# Capture process configuration before the classifier loads dotenv.
UART_PORT = os.getenv("PAWPLATE_UART_PORT")
SIM_BOWL_POSITIONING = os.getenv("PAWPLATE_SIM_BOWL_POSITIONING") == "1"

from analyze_food import analyze_food_image
from camera_capture import capture_food_image
from image_processing import process_food_image


@asynccontextmanager
async def lifespan(application: FastAPI):
    if SIM_BOWL_POSITIONING:
        positioner = SimulatedBowlPositioner(UART_PORT)
        worker = positioner.uart
    else:
        positioner = None
        worker = Telemetry(UART_PORT) if UART_PORT else None
    application.state.telemetry = worker
    application.state.bowl_positioner = positioner
    if worker is not None:
        worker.start()
    try:
        yield
    finally:
        application.state.bowl_positioner = None
        application.state.telemetry = None
        if worker is not None:
            worker.stop()


app = FastAPI(
    lifespan=lifespan,
    title="PawPlate Raspberry Pi API",
    description=(
        "Captures a bowl image and classifies it "
        "into one of four PawPlate food classes."
    ),
    version="1.0.0",
)


RESULTS_DIR = (
    Path.home()
    / "PawPlate"
    / "backend"
    / ("results-simulator" if SIM_BOWL_POSITIONING else "results")
)

RESULTS_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


LATEST_RESULT_PATH = (
    RESULTS_DIR
    / "latest_detection.json"
)


# Prevent two requests from using the camera
# at the same time.
detection_lock = Lock()


class DetectionRequest(BaseModel):
    bowl_id: int = Field(
        default=1,
        ge=1,
        description=(
            "Identifier of the bowl being analyzed."
        ),
    )


@app.get("/")
def home() -> dict[str, str]:
    return {
        "message": (
            "PawPlate Raspberry Pi API is running"
        )
    }


@app.get("/status")
def get_status() -> dict[str, Any]:
    """
    Return the current Raspberry Pi backend status.
    """

    status = {
        "device": "PawPlate",
        "connected": True,
        "raspberry_pi_ip": "10.0.0.207",
        "classification_classes": [
            "empty_bowl",
            "pate_wet_food_bowl",
            "stew_wet_food_bowl",
            "milk_bowl",
        ],
        "detection_in_progress": (
            detection_lock.locked()
        ),
        "latest_detection_available": (
            LATEST_RESULT_PATH.exists()
        ),
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
    }
    worker = getattr(app.state, "telemetry", None)
    if worker is not None:
        status["hardware"] = worker.status()
    return status


@app.get("/latest-detection")
def get_latest_detection() -> dict[str, Any]:
    """
    Return the latest completed classification
    without taking another picture.
    """

    if not LATEST_RESULT_PATH.exists():
        raise HTTPException(
            status_code=404,
            detail=(
                "No food classification "
                "has been completed yet."
            ),
        )

    try:
        saved_result = (
            LATEST_RESULT_PATH.read_text(
                encoding="utf-8"
            )
        )

        return json.loads(
            saved_result
        )

    except OSError as error:
        raise HTTPException(
            status_code=500,
            detail=(
                "The latest classification "
                "could not be read."
            ),
        ) from error

    except json.JSONDecodeError as error:
        raise HTTPException(
            status_code=500,
            detail=(
                "The latest classification "
                "contains invalid JSON."
            ),
        ) from error


@app.post("/detect-food")
def detect_food(
    request: DetectionRequest,
) -> dict[str, Any]:
    """
    Capture a bowl image, process it, classify it,
    save the result and return JSON to the app.
    """

    lock_acquired = detection_lock.acquire(
        blocking=False
    )

    if not lock_acquired:
        raise HTTPException(
            status_code=409,
            detail=(
                "A food classification "
                "is already in progress."
            ),
        )

    try:
        bowl_id = request.bowl_id
        positioner = getattr(app.state, "bowl_positioner", None)
        if positioner is not None:
            if bowl_id not in BOWL_IDS:
                raise HTTPException(status_code=422, detail="Simulated bowl ID must be 1, 2, or 3")
            bowl_id = positioner.position(bowl_id)

        detection_id = str(
            uuid4()
        )

        started_at = datetime.now(
            timezone.utc
        )

        file_timestamp = (
            started_at.strftime(
                "%Y%m%d_%H%M%S_%f"
            )
        )

        print(
            "\nStarting PawPlate classification"
        )

        print(
            f"Detection ID: {detection_id}"
        )

        print(
            f"Bowl ID: {bowl_id}"
        )

        # Step 1: Capture the bowl.
        print(
            "1. Capturing bowl image..."
        )

        captured_image_path = (
            capture_food_image(
                label=(
                    f"bowl_{bowl_id}"
                )
            )
        )

        print(
            f"Captured: {captured_image_path}"
        )

        # Step 2: Process the image.
        print(
            "2. Processing image..."
        )

        processed_image_path = (
            process_food_image(
                captured_image_path
            )
        )

        print(
            f"Processed: {processed_image_path}"
        )

        # Step 3: Cloud classification.
        print(
            "3. Sending image to "
            "the cloud classifier..."
        )

        analysis = analyze_food_image(
            processed_image_path
        )

        print(
            "Cloud classification completed."
        )

        completed_at = datetime.now(
            timezone.utc
        )

        total_runtime_seconds = (
            completed_at - started_at
        ).total_seconds()

        # Step 4: Create the app response.
        result = {
            "success": True,
            "detection_id": detection_id,
            "bowl_id": bowl_id,
            "captured_at": (
                started_at.isoformat()
            ),
            "completed_at": (
                completed_at.isoformat()
            ),
            "total_runtime_seconds": round(
                total_runtime_seconds,
                2,
            ),
            "captured_image_filename": (
                captured_image_path.name
            ),
            "processed_image_filename": (
                processed_image_path.name
            ),
            "analysis": analysis,
        }
        if positioner is not None:
            result["bowl_position_source"] = positioner.source

        formatted_result = json.dumps(
            result,
            indent=2,
        )

        # Step 5: Save timestamped result.
        result_path = (
            RESULTS_DIR
            / (
                f"classification_"
                f"{file_timestamp}.json"
            )
        )

        result_path.write_text(
            formatted_result,
            encoding="utf-8",
        )

        # Step 6: Update latest result.
        LATEST_RESULT_PATH.write_text(
            formatted_result,
            encoding="utf-8",
        )

        print(
            f"Result saved to: {result_path}"
        )

        # Step 7: Return the result to the app.
        return result

    except HTTPException:
        raise

    except BowlPositionError as error:
        raise HTTPException(status_code=503, detail=str(error)) from error

    except FileNotFoundError as error:
        print(
            f"File error: {error}"
        )

        raise HTTPException(
            status_code=404,
            detail=str(error),
        ) from error

    except RuntimeError as error:
        print(
            f"Runtime error: {error}"
        )

        raise HTTPException(
            status_code=500,
            detail=str(error),
        ) from error

    except Exception as error:
        print(
            f"Unexpected classification error: "
            f"{error}"
        )

        raise HTTPException(
            status_code=500,
            detail=(
                "Food classification failed because "
                "of an unexpected backend error."
            ),
        ) from error

    finally:
        detection_lock.release()
