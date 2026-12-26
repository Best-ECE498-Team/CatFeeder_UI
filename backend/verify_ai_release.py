"""Offline integrity check for the private research release. Never extract arbitrary members."""
from hashlib import file_digest, sha256
from pathlib import Path
from zipfile import ZipFile

ARCHIVE = "3ea90455d9b59aa5a81003113a0166aca1bc1bf87160c659f6133dcdbc3c2c7e"
BUNDLE = {
    "fp32.onnx": "e88ca7644938e73818b360c0a5594528cc1c9e953a92e2f26a5d8866d28d1fa7",
    "heads.npz": "5619146a0140dab6c4a67212a62c32278f790239ab59ca59715e035ffb7840f7",
    "LICENSE_MODELS": "cea52d637cf085b17b5bd39ff6c8b20f44072212306a58bc655ed1ca9bbf4dea",
    "SHA256SUMS": "34d7d4cf6f2f7ecb520ebfd9370e000b8596d1308bbe559ef70f91d30b6702c5",
}


def verify_bundle(directory, *, metadata_only=False):
    # LocalClassifier independently pins and checks the two large files on startup.
    for name, digest in BUNDLE.items():
        if metadata_only and name in ("fp32.onnx", "heads.npz"):
            continue
        with (directory / name).open("rb") as stream:
            if file_digest(stream, "sha256").hexdigest() != digest:
                raise ValueError(f"Unrecognized bundle file: {name}")


def verify_release(archive, directory):
    with archive.open("rb") as stream:
        if file_digest(stream, "sha256").hexdigest() != ARCHIVE:
            raise ValueError("Unrecognized private ZIP")
        with ZipFile(stream) as release:
            # The pinned Windows ZIP uses backslashes, which Linux preserves in member names.
            members = {entry.filename.replace("\\", "/"): entry for entry in release.infolist()}
            for name, digest in BUNDLE.items():
                if sha256(release.read(members["bundle/" + name])).hexdigest() != digest:
                    raise ValueError(f"Unrecognized archive member: {name}")
            for name in ("pawplate_inference/__init__.py", "pawplate_inference/requirements.txt",
                         "tests/test_pawplate_inference.py"):
                source = Path(__file__).parent / name.removeprefix("tests/")
                if release.read(members[name]).decode().replace("\r\n", "\n") != source.read_text(encoding="utf-8"):
                    raise ValueError(f"Source drift: {name}")
    verify_bundle(directory)


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("zip", type=Path)
    parser.add_argument("bundle", type=Path)
    args = parser.parse_args()
    verify_release(args.zip, args.bundle)
    print("pawplate-m3-s0 verified. Research only. Deployment requires separate approval.")
