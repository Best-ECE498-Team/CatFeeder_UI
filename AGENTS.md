# Project instructions

## Project conventions

Record the project's purpose, key directories, and commands for building, testing, and linting here as you verify them. Use existing project documentation and follow any more specific instructions in the directories you change.

Make the smallest change that meets the request. Verify observable behavior using the project's existing checks. Report what ran and any checks you could not run.

## Project context

- PawPlate is an Expo app for an automatic wet-food feeder. `UI/` contains the mobile app, `backend/` contains Pi gateway and simulator sources, and `docs/` contains design and verification notes.
- In `UI/`, run `npm test`, `npx tsc --noEmit`, and `npx expo export --platform android --platform ios`. The package has no dedicated lint script.
- In `backend/` on Linux with FastAPI, Uvicorn, and HTTPX available, run `python -B -m unittest -v test_fault_recovery test_power_monitoring test_thermal_monitoring test_integrated_detection test_feeding_schedules test_manual_feeding test_bowl_positioning test_simulate_telemetry test_temperature_telemetry`.
- In `backend/`, run `python -B -m unittest -v test_simulator_cloud test_simulator_commands test_push_notifications` for simulator cloud sync, remote commands, and push dispatch checks.
- On Linux, include `test_simulator_offline` for the pseudo-terminal simulator’s outage and restart coverage.
- Use the [glossary](GLOSSARY.md) for terms with a specific meaning in this project.
- Use the [PawPlate milestone roadmap](docs/plans/PawPlate_Milestone_Roadmap.md) as the authority for milestone numbering, sequence, and progress. Use the [technical task and acceptance criteria plan](docs/plans/pawplate-milestones.md) for implementation tasks and verification criteria.
- For every milestone, start with [How to use the design spec](docs/DESIGN_SPEC.md#how-to-use-this-file), then read only the sections and [linked figures](docs/design-assets/) relevant to the work. Use the original design document and group-approved amendments as the governing design, and verify live interface details against the implementation.
- Record consequential architecture decisions in [decision records](docs/adr/README.md).
- Treat [CatFeeder_Firmware](../CatFeeder_Firmware) as a read-only hardware dependency. Consult it for STM32 behavior and hardware interfaces.

## Raspberry Pi delegation

Use the [Pi delegation script](scripts/delegate-pi.py) from the repository root for read-only inspection of `~/PawPlate`. It uses Windows OpenSSH, the configured `PawPlate.local` host, and the `pawplate_ed25519` identity in the Windows SSH agent. The Pi uses its existing `~/.local/bin/codex` CLI with a read-only sandbox and ephemeral sessions. Results come back as JSON lines.

```powershell
python -B scripts/delegate-pi.py 'Read backend/app.py and report the HTTP method and path for get_status.'
```

Get explicit user approval for the intended change and affected paths before any remote code edit on the Pi, including work delegated to Codex. Use a separate approved operation for those edits.
