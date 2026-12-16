# Glossary

Add terms whose meaning matters in this project, along with a brief definition and an example when it helps. Use the same terms in documentation, code, and tests.

These terms are proposed in the [subsystem communication design](docs/adr/0001-pawplate-subsystem-communication.md).

- **Temperature snapshot** — The latest completed STM32 reading for the heater NTC, cooler 1 NTC, and cooler 2 NTC, with the sample age and validity of each channel.
- **Board link** — The Raspberry Pi’s request and response connection to the STM32 over UART4. The app tracks Pi reachability separately.
- **Stale reading** — A last-known valid temperature older than the freshness limit. A channel without a valid reading is unavailable.
