# Milestone 2.8 · Expo Go hands-on testing

## Connect the phone

Start the simulator and Metro using the commands below. Replace `WINDOWS_LAN_IPV4` with the Windows PC's IPv4 address on the phone's network. The isolated Pi simulator listens on loopback and forwards through that PC. Its baseline schedules use `America/Toronto` and a dedicated SQLite file. The existing service on port 8000 is outside this session.

1. Connect the phone to the same private LAN as the Windows PC. In the phone's browser, open `http://WINDOWS_LAN_IPV4:8001/status`. Expect JSON containing `"manual_feeding":"simulator"`, `"scheduled_feeding":"simulator"`, `"food_detection":"simulator"`, and `fault_monitor`.
2. Install [Expo Go for SDK 58](https://expo.dev/go). Open `exp://WINDOWS_LAN_IPV4:8081` in Expo Go or scan the Metro QR code. On a physical iPhone, sign in to Expo Go and Expo CLI with the same account if the app asks. [Expo device instructions](https://docs.expo.dev/get-started/start-developing/)
3. Open **Settings → Test Connection** or **Home → Refresh Connection**. Check that the API URL ends in `:8001` and that Home shows the simulator thermal, power, and fault sections. If the browser cannot reach the API, check the phone's LAN, guest network isolation, and Windows firewall access on the private network. If the browser can reach the API but Expo Go cannot open the app, also try `http://WINDOWS_LAN_IPV4:8081/status` from the phone. It should show `packager-status:running`. Allow local-network access if the phone prompts.

## Restart Metro on Windows

Use the current LAN IPv4 address if it changes. Keep Metro running while switching simulator profiles. For a new checkout with no installed dependencies, run `npm.cmd ci` from `UI/` once.

```powershell
Set-Location UI
$LanIp = 'WINDOWS_LAN_IPV4'
$env:EXPO_PUBLIC_PI_API_URL = "http://${LanIp}:8001"
$env:REACT_NATIVE_PACKAGER_HOSTNAME = $LanIp
npm.cmd run start -- --go --lan --port 8081
```

If Expo Go requests CLI sign-in, run `npx.cmd expo login` in `UI/` with the same account as the phone, then restart Metro. A Metro tunnel alone cannot carry the simulator API. These commands keep both endpoints on the PC's LAN address.

## Restart the simulator or switch profiles

Run this setup in a separate Windows PowerShell window. `Stop-PhoneSimulator` verifies that the recorded Linux process belongs to the staged directory before signaling it. Stopping the process closes its SSH forward. The next **Start** command remains in the foreground, so use Ctrl+C from that terminal or run **Stop** from a second terminal with the same definitions. One simulator can use port 8001 at a time.

```powershell
$LanIp = 'WINDOWS_LAN_IPV4'
$Stage = '' # Set by staging below. Reuse that value when switching profiles.
$Ssh = Join-Path $env:WINDIR 'System32/OpenSSH/ssh.exe'
$Scp = Join-Path $env:WINDIR 'System32/OpenSSH/scp.exe'
$Key = Join-Path $env:USERPROFILE '.ssh/pawplate_ed25519'
$SshOptions = @('-o','BatchMode=yes','-o','IdentitiesOnly=yes','-o','StrictHostKeyChecking=yes','-i',$Key)

function Stop-PhoneSimulator {
    if ($Stage -notmatch '^/tmp/pawplate-milestone-2-8\.[A-Za-z0-9]+$') { throw 'Invalid simulator directory' }
    $stop = 'cd {0} && pid=$(cat session.pid) && test $(readlink /proc/$pid/cwd) = $PWD && kill -TERM $pid' -f $Stage
    & $Ssh -T @SshOptions PawPlate.local $stop
}

function Start-PhoneSimulator {
    param([ValidateSet('normal','empty','unclear','communication','actuator','sensor','thermal','power','bms-fault')]
          [string]$Profile = 'normal')
    if ($Stage -notmatch '^/tmp/pawplate-milestone-2-8\.[A-Za-z0-9]+$') { throw 'Invalid simulator directory' }
    $extra = ''
    $db = 'schedules.sqlite3'
    if ($Profile -ne 'normal') {
        $db = "schedules-$Profile.sqlite3"
        if ($Profile -in 'empty','unclear') { $extra = "--detection-scenario $Profile" }
        elseif ($Profile -eq 'bms-fault') { $extra = '--power bms-fault' }
        else { $extra = "--fault $Profile" }
    }
    $run = 'cd {0} && echo $$ > session.pid && TMPDIR={0} exec /home/pawplate/PawPlate/backend/venv/bin/python -B serve_simulator.py --host 127.0.0.1 --port 8001 --timezone America/Toronto --schedule-db {1} {2}' -f $Stage,$db,$extra
    & $Ssh -T @SshOptions -o ExitOnForwardFailure=yes -L "${LanIp}:8001:127.0.0.1:8001" PawPlate.local $run
}
```

Switch profiles with these commands, replacing `actuator` with another profile below. Keep the app open on Home before restarting a time-based fault profile.

```powershell
Stop-PhoneSimulator
Start-PhoneSimulator -Profile actuator
```

For the first run or after the stage has been removed, obtain approval to stage a new Pi directory. From the repository root, run the commands below. Keep `$Stage` in that PowerShell session for the functions above.

```powershell
Set-Location backend
$Stage = & $Ssh -T @SshOptions PawPlate.local 'mktemp -d /tmp/pawplate-milestone-2-8.XXXXXX'
if ($LASTEXITCODE -ne 0 -or $Stage -notmatch '^/tmp/pawplate-milestone-2-8\.[A-Za-z0-9]+$') { throw 'Could not create simulator directory' }
$Files = @(Get-ChildItem -Filter '*.py' -File | Where-Object Name -NotLike 'test_*' | Select-Object -ExpandProperty Name)
& $Scp @SshOptions @Files "PawPlate.local:${Stage}/"
if ($LASTEXITCODE -ne 0) { throw 'Could not stage simulator files' }
Start-PhoneSimulator -Profile normal
```

## Phone acceptance checklist

- [ ] **Normal scan.** In **Bowls**, tap **Scan all bowls**. Expect pâté in Bowl 1, stew in Bowl 2, and milk in Bowl 3. Tap **Refresh saved results** and check that the saved scans appear without creating another scan event. Scan a single bowl and confirm the result appears under that bowl only.
- [ ] **Manual feeding.** Tap **Feed Bowl 1** once, open Home during the cycle to look for a rising serving IR value, then look in **History** for the simulated feed outcome. The cycle takes several seconds. If the response is lost, use **Check feed result** and confirm the lookup does not start another cycle.
- [ ] **Schedules.** In **Schedule**, create a daily Bowl 2 slot two or three minutes ahead in the displayed `America/Toronto` time zone. Edit the slot or bowl, then leave the final schedule enabled and background Expo Go before the slot. After the slot, reopen **History** and expect one completed scheduled feed with the final bowl. Disable the row and delete it. Confirm that deletion does not remove the recorded run. The scheduler does not execute a slot created after its minute has already started.
- [ ] **Empty and unclear scans.** Restart with `empty`, then `unclear`. Scan or feed a bowl. Expect an empty or unclear saved result and a skipped feed in History. Restart `normal` before checking successful serving again.

| Profile | Phone steps and expected result |
| --- | --- |
| `communication` | Keep Home open while restarting. The simulated UART drops responses about 3–10 seconds after startup. Expect a brief controller connection alert and stale cached readings while Pi HTTP remains reachable. Valid reports return automatically. Repeat the profile if you miss the short alert window. |
| `actuator` | Feed a bowl and wait for the simulated lift jam. Check **Home → Simulator faults**. A scan is blocked while jammed. Tap **Recover simulated feeder**, wait for the alert to clear, then start a new feed. The old failed feed remains in History. |
| `sensor` | Keep Home open before restarting. Expect an unavailable serving IR reading for roughly the first seven seconds. Valid readings return automatically. A feed attempted while that sensor is unavailable is skipped. |
| `thermal` | Feed a bowl and open Home. Expect a simulated overheat alert, a heater cutoff, and a failed feed. Tap **Recover simulated feeder** after cooldown. A recovery attempt while the simulated heater is still cooling should be rejected. The old feed stays failed. |
| `power` | Stay on Home while restarting. Watch wall charging/full, battery discharge and low charge, depletion with the board unreachable, then wall charging and a return to full. The full sequence takes about 30 seconds. The Pi API stays reachable. |
| `bms-fault` | Expect **Wall adapter** with battery level **Not available** and a battery monitor alert. Restart `normal` to restore the battery reading. |

- [ ] **Finish.** Record phone OS, Expo Go version, pass/fail for each row, and the first unexpected result or screenshot. Return to the `normal` profile or stop the simulator and Metro when finished.

## Verification recorded on December 20, 2026

| Check | Result |
| --- | --- |
| Simulator API on the Windows LAN address | Passed. Status advertised all simulator features. Schedule and detection stores initially returned no demo records. |
| Metro on the Windows LAN address | Passed. Both SDK 58 platform manifests pointed to the configured LAN address on port 8081 and both launch bundles returned HTTP 200. |
| Local regression checks | Passed. 26 UI tests and TypeScript. The same candidate's prior isolated Pi regression run passed 43 backend tests. |
| Phone LAN reachability and hands-on acceptance | Pending. The checks above were run from Windows. |
