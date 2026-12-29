import json
import logging
import os
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from threading import Event, Lock
from time import monotonic
from typing import Any
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from bowl_positioning import BOWL_IDS, BowlPositionError, SimulatedBowlPositioner
from temperature_telemetry import Telemetry

# Capture process configuration before the classifier loads dotenv.
UART_PORT = os.getenv("PAWPLATE_UART_PORT")
PI_IP = os.getenv("PAWPLATE_PI_IP", "")
SIM_BOWL_POSITIONING = os.getenv("PAWPLATE_SIM_BOWL_POSITIONING") == "1"
SIM_MANUAL_FEEDING = os.getenv("PAWPLATE_SIM_MANUAL_FEEDING") == "1"
SIM_THERMAL = os.getenv("PAWPLATE_SIM_THERMAL") == "1"
SIM_POWER = os.getenv("PAWPLATE_SIM_POWER") == "1"
SIM_FAULTS = os.getenv("PAWPLATE_SIM_FAULTS") == "1"

if SIM_MANUAL_FEEDING:
    import simulated_detection
    from fault_status import recover_feeder, report_faults
    from feeding_schedules import FeedingSchedules, router as schedules_router
    from manual_feeding import ManualFeeding, router as feeding_router
    from simulator_cloud import SimulatorCloudSync
    from simulator_commands import SimulatorCommands
else:
    from analyze_food import analyze_food_image
    from ai_fallback import ANALYSIS, PURPOSE, authorized_policy
    from bowl_analysis import remember_capture, router as analysis_router
    from ai_history import router as history_router
    from feeder_assistant import router as assistant_router
    from ai_settings import router as settings_router
    from camera_capture import capture_food_image
    from image_processing import process_food_image


@asynccontextmanager
async def lifespan(application: FastAPI):
    if not SIM_MANUAL_FEEDING:
        application.state.ai_mode = os.getenv("PAWPLATE_AI_MODE", "legacy")
        application.state.ai_provider = None
        application.state.analysis_capture = None
        application.state.results_dir = RESULTS_DIR
        if application.state.ai_mode != "legacy":
            try:
                # Keep optional native dependencies out of legacy and simulator startup.
                from ai_detection import DetectionProvider
                application.state.ai_provider = DetectionProvider(application.state.ai_mode, RESULTS_DIR)
            except Exception as error:
                # Telemetry and saved records remain available when inference is offline.
                logging.getLogger("uvicorn.error.pawplate.ai").error("AI unavailable (%s)", type(error).__name__)
    cloud = SimulatorCloudSync.from_environment(RESULTS_DIR, get_status) if SIM_MANUAL_FEEDING else None
    remote_commands = SIM_MANUAL_FEEDING and os.getenv("PAWPLATE_SIM_REMOTE_COMMANDS") == "1"
    if remote_commands and cloud is None:
        raise ValueError("Simulator remote commands require the simulator Supabase settings")
    if SIM_BOWL_POSITIONING or SIM_MANUAL_FEEDING:
        positioner = SimulatedBowlPositioner(UART_PORT, simulated_thermal=SIM_THERMAL, simulated_power=SIM_POWER,
                                            simulated_faults=SIM_MANUAL_FEEDING and SIM_FAULTS)
        worker = positioner.uart
    else:
        positioner = None
        worker = Telemetry(UART_PORT) if UART_PORT else None
    application.state.telemetry = worker
    application.state.bowl_positioner = positioner
    schedules = None
    if SIM_MANUAL_FEEDING:
        application.state.manual_feeding = ManualFeeding(worker, detection_lock, check_food_before_feed)
        if remote_commands:
            cloud.commands = SimulatorCommands(cloud, application.state.manual_feeding)
        schedules = FeedingSchedules(
            os.getenv("PAWPLATE_SIM_SCHEDULE_DB") or RESULTS_DIR / "schedules.sqlite3",
            os.getenv("PAWPLATE_SIM_TIMEZONE", "UTC"), application.state.manual_feeding,
        )
        application.state.feeding_schedules = schedules
    if worker is not None:
        worker.start()
    try:
        if schedules is not None:
            schedules.start()
        if cloud is not None:
            cloud.start()
        yield
    finally:
        if cloud is not None and cloud.thread.is_alive():
            cloud.stop()
        if schedules is not None:
            schedules.stop()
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
if SIM_MANUAL_FEEDING:
    app.include_router(feeding_router)
    app.include_router(schedules_router)
else:
    app.include_router(analysis_router)
    app.include_router(history_router)
    app.include_router(assistant_router)
    app.include_router(settings_router)


RESULTS_DIR = (
    Path.home()
    / "PawPlate"
    / "backend"
    / ("results-simulator" if SIM_BOWL_POSITIONING or SIM_MANUAL_FEEDING else "results")
)

RESULTS_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


LATEST_RESULT_PATH = (
    RESULTS_DIR
    / "latest_detection.json"
)


# Serialize operations that move or use a bowl.
detection_lock = Lock()
scanning = Event()


class DetectionRequest(BaseModel, extra="forbid"):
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
        "raspberry_pi_ip": PI_IP,
        "classification_classes": [
            "empty_bowl",
            "pate_wet_food_bowl",
            "stew_wet_food_bowl",
            "milk_bowl",
        ],
        "detection_in_progress": scanning.is_set(),
        "latest_detection_available": (
            (RESULTS_DIR / "detections.json").exists() if SIM_MANUAL_FEEDING else LATEST_RESULT_PATH.exists()
        ),
        "timestamp": datetime.now(
            timezone.utc
        ).isoformat(),
    }
    worker = getattr(app.state, "telemetry", None)
    if SIM_MANUAL_FEEDING:
        status["manual_feeding"] = "simulator"
        status["scheduled_feeding"] = "simulator"
        status["food_detection"] = "simulator"
    else:
        mode = getattr(app.state, "ai_mode", "legacy")
        ready = os.getenv("OPENAI_API_KEY", "").strip() if mode == "legacy" else app.state.ai_provider
        status["food_detection"] = mode if ready else "unavailable"
        if not ready and mode in ("legacy", "shadow", "local_only", "hybrid"):
            status["requested_food_detection"] = mode
    if worker is not None:
        status["hardware"] = worker.status()
        if SIM_MANUAL_FEEDING and SIM_FAULTS:
            status["fault_monitor"] = report_faults(status["hardware"])
    return status


@app.get("/latest-detection")
def get_latest_detection() -> dict[str, Any]:
    """
    Return the latest completed classification
    without taking another picture.
    """

    if SIM_MANUAL_FEEDING:
        results = read_simulator_detections()
        if results:
            return results[-1]

    if SIM_MANUAL_FEEDING or not LATEST_RESULT_PATH.exists():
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
    with scan_operation():
        return classify_bowl(request.bowl_id)


@contextmanager
def scan_operation():
    if not detection_lock.acquire(blocking=False):
        raise HTTPException(409, "A scan or feeding operation is already in progress.")
    try:
        yield
    finally:
        detection_lock.release()


if SIM_MANUAL_FEEDING:
    if SIM_FAULTS:
        @app.post("/simulator/recover")
        def recover_simulator():
            with scan_operation():
                return recover_feeder(app.state.telemetry)

    @app.get("/simulator/detections")
    def latest_bowl_detections():
        return sorted(read_simulator_detections(), key=lambda result: result["bowl_id"])

    @app.post("/simulator/detect-all")
    def detect_all():
        results, errors = [], {}
        with scan_operation():
            for bowl in BOWL_IDS:
                try:
                    results.append(classify_bowl(bowl))
                except HTTPException as error:
                    errors[bowl] = error.detail
        return {"detections": results, "errors": errors}


def read_simulator_detections():
    try:
        return json.loads((RESULTS_DIR / "detections.json").read_text(encoding="utf-8"))
    except FileNotFoundError:
        return []
    except (OSError, ValueError) as error:
        raise HTTPException(500, "The saved simulator detections could not be read.") from error


def check_food_before_feed(bowl):
    # Caller holds the same operation lock through the serving cycle.
    try:
        analysis = classify_bowl(bowl)["analysis"]
    except HTTPException as error:
        return "unconfirmed", f"Feeding stopped before serving: {error.detail}"
    if analysis["uncertain"]:
        return "skipped", f"Bowl {bowl} contents could not be confirmed."
    if not analysis["food_present"]:
        return "skipped", f"Bowl {bowl} is empty."


def write_detection(path, data):
    temp = path.with_suffix(".tmp")
    try:
        with temp.open("w", encoding="utf-8") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        temp.replace(path)
    finally:
        temp.unlink(missing_ok=True)


def classify_bowl(bowl_id):
    deadline = monotonic() + 90  # Includes positioning and capture in the app's scan budget.
    scanning.set()

    try:
        if not SIM_MANUAL_FEEDING and app.state.ai_mode != "legacy" and app.state.ai_provider is None:
            raise HTTPException(503, "Local classification unavailable.")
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

        # A policy enabled or reassigned during processing cannot claim this image.
        analysis_policy = fallback_policy = None
        if not SIM_MANUAL_FEEDING and app.state.ai_mode == "hybrid":
            analysis_policy = authorized_policy(ANALYSIS)
            fallback_policy = authorized_policy(PURPOSE)

        if SIM_MANUAL_FEEDING:
            captured_image_path = simulated_detection.capture(
                RESULTS_DIR / "images", detection_id, bowl_id, os.getenv("PAWPLATE_SIM_DETECTION_SCENARIO", "healthy")
            )
        else:
            captured_image_path = capture_food_image(label=f"bowl_{bowl_id}")
        captured_at = datetime.now(timezone.utc)

        print(
            f"Captured: {captured_image_path}"
        )

        # Step 2: Process the image.
        print(
            "2. Processing image..."
        )

        processed_image_path = (simulated_detection.preprocess(captured_image_path) if SIM_MANUAL_FEEDING
                                else process_food_image(captured_image_path))

        print(
            f"Processed: {processed_image_path}"
        )

        # Step 3: Classify under the same lock as capture and persistence.
        print(
            "3. Classifying the processed image..."
        )

        if SIM_MANUAL_FEEDING:
            source = "simulator"
            analysis = simulated_detection.validate(simulated_detection.classify(processed_image_path))
        elif app.state.ai_mode == "legacy":
            source = "legacy"
            analysis = analyze_food_image(processed_image_path)
        else:
            source, analysis = app.state.ai_provider.analyze(processed_image_path, detection_id, deadline, fallback_policy)

        print(
            "Classification completed."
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
                captured_at.isoformat()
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
            "detection_source": source,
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

        write_detection(result_path, formatted_result)

        # Both simulator read routes share a single atomic snapshot.
        if SIM_MANUAL_FEEDING:
            saved = [item for item in read_simulator_detections() if item["bowl_id"] != bowl_id]
            write_detection(RESULTS_DIR / "detections.json", json.dumps([*saved, result]))
        else:
            write_detection(LATEST_RESULT_PATH, formatted_result)
            if app.state.ai_mode == "hybrid":
                app.state.analysis_capture = remember_capture(result, processed_image_path, analysis_policy)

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
        scanning.clear()
