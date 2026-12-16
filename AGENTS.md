# Project instructions

## Project conventions

Record the project's purpose, key directories, and commands for building, testing, and linting here as you verify them. Use existing project documentation and follow any more specific instructions in the directories you change.

Make the smallest change that meets the request. Verify observable behavior using the project's existing checks. Report what ran and any checks you could not run.

## Project context

- Use the [glossary](GLOSSARY.md) for terms with a specific meaning in this project.
- Record consequential architecture decisions in [decision records](docs/adr/README.md).
- Treat [CatFeeder_Firmware](../CatFeeder_Firmware) as a read-only hardware dependency. Consult it for STM32 behavior and hardware interfaces.

## Raspberry Pi delegation

Use the [Pi delegation script](scripts/delegate-pi.py) from the repository root for read-only inspection of `~/PawPlate`. It uses Windows OpenSSH, the configured `PawPlate.local` host, and the `pawplate_ed25519` identity in the Windows SSH agent. The Pi uses its existing `~/.local/bin/codex` CLI with a read-only sandbox and ephemeral sessions. Results come back as JSON lines.

```powershell
python -B scripts/delegate-pi.py 'Read backend/app.py and report the HTTP method and path for get_status.'
```

Get explicit user approval for the intended change and affected paths before any remote code edit on the Pi, including work delegated to Codex. Use a separate approved operation for those edits.
