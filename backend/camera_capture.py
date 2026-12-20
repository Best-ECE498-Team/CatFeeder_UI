from datetime import datetime
from pathlib import Path
import shutil
import subprocess


IMAGE_DIR = (
    Path.home()
    / "PawPlate"
    / "backend"
    / "images"
)

IMAGE_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


def capture_food_image(
    label: str = "food_detection",
) -> Path:
    """
    Capture one image using the Raspberry Pi camera.

    The timestamped image is saved inside backend/images.
    A second copy is saved as images/latest.jpg.
    """

    camera_command = shutil.which("rpicam-still")

    if camera_command is None:
        raise RuntimeError(
            "rpicam-still was not found. "
            "Check the Raspberry Pi camera installation."
        )

    timestamp = datetime.now().strftime(
        "%Y%m%d_%H%M%S_%f"
    )

    image_path = (
        IMAGE_DIR
        / f"{label}_{timestamp}.jpg"
    )

    command = [
        camera_command,
        "-n",
        "-t",
        "2000",
        "--width",
        "1280",
        "--height",
        "720",
        "--quality",
        "90",
        "-o",
        str(image_path),
    ]

    try:
        subprocess.run(
            command,
            check=True,
            timeout=20,
        )

    except subprocess.TimeoutExpired as error:
        raise RuntimeError(
            "The camera capture timed out."
        ) from error

    except subprocess.CalledProcessError as error:
        raise RuntimeError(
            "The Raspberry Pi camera failed "
            "to capture the image."
        ) from error

    if not image_path.exists():
        raise RuntimeError(
            "The camera command completed, but "
            f"the image was not created: {image_path}"
        )

    latest_path = IMAGE_DIR / "latest.jpg"

    shutil.copyfile(
        image_path,
        latest_path,
    )

    return image_path


if __name__ == "__main__":
    saved_path = capture_food_image(
        label="manual_camera_test"
    )

    print(
        f"Captured image: {saved_path}"
    )