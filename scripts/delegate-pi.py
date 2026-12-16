import argparse
import os
from pathlib import Path
import shlex
import subprocess


def main():
    parser = argparse.ArgumentParser(description="Delegate a read-only Codex task to PawPlate over SSH.")
    parser.add_argument("prompt", help="Read-only inspection brief for the Pi")
    args = parser.parse_args()
    if not args.prompt.strip():
        parser.error("provide a nonempty inspection prompt")

    ssh = Path(os.environ["WINDIR"]) / "System32/OpenSSH/ssh.exe"
    key = Path.home() / ".ssh/pawplate_ed25519"
    prompt = "Read-only investigation. Do not modify files or services.\n\n" + args.prompt
    command = (
        "cd ~/PawPlate && timeout 90s ~/.local/bin/codex -a never exec "
        "--sandbox read-only --ephemeral --ignore-user-config --skip-git-repo-check --json -- "
        + shlex.quote(prompt)
        + " < /dev/null"
    )
    return subprocess.run([
        str(ssh), "-T", "-o", "BatchMode=yes", "-o", "IdentitiesOnly=yes",
        "-o", "StrictHostKeyChecking=yes", "-o", "ConnectTimeout=6",
        "-i", str(key), "PawPlate.local", command,
    ], stdin=subprocess.DEVNULL).returncode


if __name__ == "__main__":
    raise SystemExit(main())
