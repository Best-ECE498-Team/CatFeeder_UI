from pathlib import Path

from PIL import (
    Image,
    ImageOps,
    UnidentifiedImageError,
)


PROCESSED_IMAGE_DIR = (
    Path.home()
    / "PawPlate"
    / "backend"
    / "processed_images"
)

PROCESSED_IMAGE_DIR.mkdir(
    parents=True,
    exist_ok=True,
)


def process_food_image(
    image_path: Path | str,
) -> Path:
    """
    Prepare the captured image for cloud analysis.

    Processing includes:
    - correcting orientation;
    - converting to RGB;
    - preserving the aspect ratio;
    - limiting the image size;
    - compressing the image as JPEG.
    """

    source_path = Path(image_path)

    if not source_path.exists():
        raise FileNotFoundError(
            f"Image not found: {source_path}"
        )

    output_path = (
        PROCESSED_IMAGE_DIR
        / f"processed_{source_path.name}"
    )

    try:
        with Image.open(source_path) as image:
            processed_image = (
                ImageOps.exif_transpose(image)
            )

            processed_image = (
                processed_image.convert("RGB")
            )

            # Preserves the image aspect ratio.
            processed_image.thumbnail(
                (1280, 1280)
            )

            processed_image.save(
                output_path,
                format="JPEG",
                quality=88,
                optimize=True,
            )

    except UnidentifiedImageError as error:
        raise RuntimeError(
            f"The file is not a valid image: "
            f"{source_path}"
        ) from error

    except OSError as error:
        raise RuntimeError(
            f"The image could not be processed: "
            f"{source_path}"
        ) from error

    if not output_path.exists():
        raise RuntimeError(
            "Image processing did not produce "
            "an output image."
        )

    return output_path


if __name__ == "__main__":
    import sys

    if len(sys.argv) < 2:
        print(
            "Usage: python3 image_processing.py "
            "path_to_image.jpg"
        )

        raise SystemExit(1)

    processed_path = process_food_image(
        sys.argv[1]
    )

    print(
        f"Processed image: {processed_path}"
    )