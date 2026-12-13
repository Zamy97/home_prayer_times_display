# Raspberry Pi 4 setup — Prayer display + Adhan clock

Step-by-step playbook for setting up a **home prayer times display** on a **Raspberry Pi 4**, plus the **adhan audio clock**.

Use this every time you set up a new house so you do not have to dig up commands again.

| Piece | What it does |
| --- | --- |
| Prayer display | Full-screen Chromium kiosk opening the hosted site |
| Adhan clock | Plays adhan at each prayer via cron ([Zamy97/adhan](https://github.com/Zamy97/adhan)) |

**Official references**

- Raspberry Pi kiosk mode tutorial: [How to use a Raspberry Pi in kiosk mode](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/)
- Adhan repo: [github.com/Zamy97/adhan](https://github.com/Zamy97/adhan)
- Live display (kiosk URL): [home-prayer-times-display.vercel.app](https://home-prayer-times-display.vercel.app)
- This app’s source: [github.com/Zamy97/home_prayer_times_display](https://github.com/Zamy97/home_prayer_times_display)

---

## What you need

- Raspberry Pi 4 (2GB+; **4GB recommended**)
- Official USB-C power supply
- MicroSD card (16GB+, 32GB fine)
- HDMI display / TV / monitor
- Speakers (for adhan) + 3.5mm aux or USB audio
- Keyboard + mouse for the first setup (can remove later)
- Wi‑Fi (kiosk loads the hosted site)

**Note on username:** Commands use `/home/pi`. If your user is different, replace `/home/pi` with your home path (`echo $HOME`).

---

## Part A — Prepare the Pi

### A1. Flash the OS

1. On your laptop, install [Raspberry Pi Imager](https://www.raspberrypi.com/software/).
2. Choose **Raspberry Pi OS (64-bit) with Desktop**.
3. Open **OS Customisation** (gear icon) and set:
   - Hostname (e.g. `prayer-display`)
   - Username + password
   - Wi‑Fi SSID / password
   - Locale / timezone for that house
   - Enable **SSH** if you want remote setup
4. Write the image to the SD card.

### A2. First boot

1. Insert the SD card, connect HDMI + keyboard/mouse + power.
2. Finish the first-boot wizard if it appears.
3. Update packages:

```bash
sudo apt update
sudo apt full-upgrade -y
sudo reboot
```

### A3. Save Wi‑Fi (setup network + house network)

Bookworm / Trixie uses NetworkManager (`nmcli`). Save **both** networks so the Pi can come online while you set it up at home, then auto-join the house Wi‑Fi when it boots there.

Replace the house placeholders with that family’s SSID and password. Your setup Wi‑Fi is already filled in.

```bash
# See what’s nearby (optional)
nmcli device wifi list

# Setup Wi‑Fi (your place — for configuring the Pi)
sudo nmcli connection delete 'Free_Palestine_2G' 2>/dev/null || true
sudo nmcli connection add type wifi con-name 'Free_Palestine_2G' ifname wlan0 ssid 'Free_Palestine_2G'
sudo nmcli connection modify 'Free_Palestine_2G' \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk 'Allahistheonly1' \
  connection.autoconnect yes \
  connection.autoconnect-priority 10
sudo nmcli connection up 'Free_Palestine_2G'

# House Wi‑Fi — replace HOUSE_WIFI_NAME and HOUSE_WIFI_PASSWORD
# (OK to save even if that network is not in range yet)
sudo nmcli connection delete 'HOUSE_WIFI_NAME' 2>/dev/null || true
sudo nmcli connection add type wifi con-name 'HOUSE_WIFI_NAME' ifname wlan0 ssid 'HOUSE_WIFI_NAME'
sudo nmcli connection modify 'HOUSE_WIFI_NAME' \
  wifi-sec.key-mgmt wpa-psk \
  wifi-sec.psk 'HOUSE_WIFI_PASSWORD' \
  connection.autoconnect yes \
  connection.autoconnect-priority 20
```

House network gets **priority 20** so it wins when both are visible. After reboot at their house it should join automatically.

Check:

```bash
nmcli device status
nmcli connection show
```

**Example** (their house was `HOME-2065` / `chase1608finish`): use those strings in place of `HOUSE_WIFI_NAME` / `HOUSE_WIFI_PASSWORD`.

You can still set Wi‑Fi in Raspberry Pi Imager (A1) for first boot; this step is for saving both networks on a running Pi.

### A4. Auto-login + no screen blanking

```bash
sudo raspi-config
```

Then:

1. **System Options → Boot / Auto Login → Desktop Autologin**
2. **Display Options → Screen Blanking → No**
3. Finish and reboot if asked.

These match the usual kiosk prep from the [Raspberry Pi kiosk tutorial](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/).

### A5. Install base tools

```bash
sudo apt install -y git chromium mpv
```

On some images the browser package is `chromium-browser` instead of `chromium`:

```bash
sudo apt install -y chromium-browser
```

Confirm:

```bash
git --version
chromium --version || chromium-browser --version
mpv --version
```

---

## Part B — Online kiosk (hosted Vercel URL)

Chromium opens **https://home-prayer-times-display.vercel.app** full-screen on desktop login. Keep Wi‑Fi on.

Paths below use `/home/pi`. If your username is different, replace `/home/pi` everywhere with the path from B1.

### B1. Confirm user and home path

Run these and check the output matches what you’ll type next:

```bash
whoami
echo $HOME
```

Example for user `pi`:

```text
pi
/home/pi
```

If you see something else (e.g. `akhtar` / `/home/akhtar`), use that path instead of `/home/pi` in every command and in the script below.

### B2. Create a start script

```bash
mkdir -p /home/pi/bin
nano /home/pi/bin/prayer-kiosk.sh
```

Paste **exactly** (do not change the Chromium flags):

```bash
#!/usr/bin/env bash
set -euo pipefail

URL="https://home-prayer-times-display.vercel.app/"
CONFIG_DIR="/home/pi/.config/prayer-times-kiosk-online"
PROFILE_DIR="$CONFIG_DIR/chromium"
LOCK_FILE="$CONFIG_DIR/kiosk.lock"
LOG_FILE="/home/pi/prayer-times-kiosk.log"
mkdir -p "$CONFIG_DIR" "$PROFILE_DIR"

# Only one kiosk loop (.desktop + labwc can both fire — without this, Chromium fights itself and the site “flashes”).
exec 9>"$LOCK_FILE"
if ! flock -n 9; then
  echo "Kiosk already running." | tee -a "$LOG_FILE"
  exit 0
fi

# Drop stale locks after a crash / hard power-off
rm -f "$PROFILE_DIR/Singleton"* 2>/dev/null || true

if command -v chromium >/dev/null 2>&1; then
  CHROMIUM=chromium
else
  CHROMIUM=chromium-browser
fi

# IMPORTANT Chromium flags (Pi Bookworm / Trixie):
# - --kiosk as its own flag, then "$URL" separately — never --kiosk="$URL"
#   (that opens Google New Tab instead of the prayer board).
# - --disable-gpu — stops white / blank GPU crash loops.
# - --disable-dev-shm-usage — stops crash loops when /dev/shm is too small
#   (site loads, browser dies, while-loop restarts → looks like the page flashing).
while true; do
  echo "$(date -Iseconds) starting Chromium" >>"$LOG_FILE"
  "$CHROMIUM" \
    --kiosk \
    --app="$URL" \
    --user-data-dir="$PROFILE_DIR" \
    --no-first-run \
    --no-default-browser-check \
    --disable-session-crashed-bubble \
    --disable-infobars \
    --disable-translate \
    --disable-gpu \
    --disable-dev-shm-usage \
    --ozone-platform-hint=auto \
    --autoplay-policy=no-user-gesture-required \
    "$URL" || true
  echo "$(date -Iseconds) Chromium exited; restarting in 3s" >>"$LOG_FILE"
  sleep 3
done
```

```bash
chmod +x /home/pi/bin/prayer-kiosk.sh
```

**Smoke-test before autostart** (from a desktop terminal, or RPi Connect / SSH with display set):

```bash
export DISPLAY=:0
export XDG_RUNTIME_DIR=/run/user/$(id -u)
pkill -f prayer-kiosk || true
pkill -f chromium || true
# One-shot (no restart loop) — if THIS stays up, the site is fine and the old script was crash-looping
chromium --disable-gpu --disable-dev-shm-usage --user-data-dir=/tmp/prayer-test --no-first-run --kiosk https://home-prayer-times-display.vercel.app/
# Ctrl+C when stable, then:
/home/pi/bin/prayer-kiosk.sh
```

You should see the prayer board full-screen and **stay** there (not Google New Tab, not flashing). Ctrl+C when confirmed, then continue.

### B3. Autostart on desktop login

```bash
mkdir -p /home/pi/.config/autostart
nano /home/pi/.config/autostart/prayer-times-kiosk.desktop
```

Paste:

```ini
[Desktop Entry]
Type=Application
Name=Prayer Times Kiosk
Comment=Full-screen prayer times display
Exec=/home/pi/bin/prayer-kiosk.sh
Terminal=false
X-GNOME-Autostart-enabled=true
```

### B4. labwc autostart (Bookworm / Trixie)

Do this if after a reboot the desktop comes up but Chromium does **not** open by itself. On Bookworm/Trixie that is common — adding this line is safe even if B3 already works.

```bash
mkdir -p /home/pi/.config/labwc
nano /home/pi/.config/labwc/autostart
```

Add (one line):

```bash
/home/pi/bin/prayer-kiosk.sh &
```

Then reboot:

```bash
sudo reboot
```

After reboot, the prayer board should appear on the TV without any keyboard.

### B5. Configure Settings once

Open the kiosk, hold top-left → Settings → set that house’s location → Save. Settings are stored in `/home/pi/.config/prayer-times-kiosk-online/chromium`.

---

## Part C — Adhan audio clock

Based on [Zamy97/adhan](https://github.com/Zamy97/adhan) (Raspberry Pi Adhan Clock). It calculates daily prayer times and schedules five cron jobs that play MP3 adhans, plus a 1am job that refreshes timers for the next day.

### C1. Speakers

1. Plug speakers into the Pi (3.5mm or USB).
2. In the desktop: right-click the speaker icon → choose the correct output.
3. Test volume:

```bash
mpv --volume=80 /usr/share/sounds/alsa/Front_Center.wav
```

(If that sample file is missing, any short MP3/WAV is fine.)

### C2. Install / clone adhan

```bash
cd ~
sudo apt-get install -y git mpv
git clone https://github.com/Zamy97/adhan.git
cd ~/adhan
```

You should see files like `updateAzaanTimers.py`, `playAzaan.sh`, and the Azan MP3s.

### C3. Make scripts executable

```bash
cd ~/adhan
chmod +x updateAzaanTimers.py playAzaan.sh
```

If Python cannot run the updater directly:

```bash
python3 updateAzaanTimers.py -h
```

### C4. First run — set house location + method

Use the **same lat/lng and method** you use in the prayer display Settings for that house.

```bash
cd ~/adhan
./updateAzaanTimers.py --lat YOUR_LAT --lng YOUR_LNG --method ISNA
```

Examples of methods (see [praytimes.org manual](http://praytimes.org/manual#Set_Calculation_Method)): `ISNA`, `MWL`, `Egypt`, `Makkah`, `Karachi`, …

Example (Detroit-area placeholder — replace with the house):

```bash
./updateAzaanTimers.py --lat 42.3314 --lng -83.0458 --method ISNA
```

Optional volume flags (millibels — see `-h` for details):

```bash
./updateAzaanTimers.py --lat YOUR_LAT --lng YOUR_LNG --method ISNA \
  --fajr-azaan-volume 0 --azaan-volume 0
```

**Success looks like:** printed Fajr/Dhuhr/Asr/Maghrib/Isha times, then five `cron` lines ending in `# rpiAdhanClockJob`, plus a `0 1 * * *` nightly refresh and a monthly log truncate.

Settings are saved in `~/adhan/.settings`. Later you can refresh without args:

```bash
cd ~/adhan
./updateAzaanTimers.py
```

### C5. Confirm cron jobs

```bash
crontab -l
```

You should see five adhan play lines for today and:

```text
0 1 * * * /home/pi/adhan/updateAzaanTimers.py >> /home/pi/adhan/adhan.log 2>&1 # rpiAdhanClockJob
```

(Path may show your username instead of `pi`.)

### C6. Test play manually

```bash
cd ~/adhan
./playAzaan.sh ./Azan.mp3 0
```

Or whichever MP3 files exist in the repo (`Azan1.mp3`, `Fozor_Azan.mp3`, etc.).

### C7. Logs

```bash
tail -f ~/adhan/adhan.log
```

Monthly truncate is scheduled by the updater so the log does not grow forever.

### C8. Optional before/after hooks

If you need to pause something else while adhan plays (e.g. Quran speaker), add scripts under:

- `~/adhan/before-hooks.d/`
- `~/adhan/after-hooks.d/`

Make them executable (`chmod u+x …`). See the [adhan README](https://github.com/Zamy97/adhan) for examples.

---

## Part D — Per-house checklist (print / copy)

Copy this for each install:

```text
House name: ____________________
Date installed: ________________

Pi username: ___________________
Hostname: ______________________

Display URL: https://home-prayer-times-display.vercel.app

Lat: ____________   Lng: ____________
Timezone: __________________________
Calc method: ________  Asr: ________

Adhan installed: [ ] yes
Adhan method matches display: [ ] yes
Speakers tested: [ ] yes
Auto-login: [ ] yes
Screen blanking off: [ ] yes
Reboot test OK: [ ] yes
Night / sleep mode configured: [ ] yes
```

**Keep display Settings and adhan `--lat/--lng/--method` in sync** for that house.

---

## Useful commands (cheat sheet)

```bash
# Who am I / home path
whoami
echo $HOME

# See desktop autostart entry
cat /home/pi/.config/autostart/prayer-times-kiosk.desktop

# Restart kiosk by hand
# From the Pi desktop terminal, OR from RPi Connect / SSH with:
export DISPLAY=:0
export XDG_RUNTIME_DIR=/run/user/$(id -u)
pkill -f prayer-kiosk || true
pkill -f chromium || true
/home/pi/bin/prayer-kiosk.sh

# Crash-loop log (many “exited; restarting” = Chromium dying)
tail -n 40 /home/pi/prayer-times-kiosk.log

# Inspect kiosk script / labwc autostart
cat /home/pi/bin/prayer-kiosk.sh
cat /home/pi/.config/labwc/autostart

# Adhan schedule
crontab -l
cd ~/adhan && ./updateAzaanTimers.py
tail -n 50 ~/adhan/adhan.log

# Audio devices
wpctl status
# or older:
amixer scontrols
```

---

## Troubleshooting

| Problem | What to try |
| --- | --- |
| Black screen / no kiosk after reboot | Confirm **Desktop Autologin**; check `.desktop` autostart **and** `~/.config/labwc/autostart` (B4) |
| White / flashing blank Chromium | Script must include `--disable-gpu` and `--disable-dev-shm-usage`. Stop loops: `pkill -f prayer-kiosk; pkill -f chromium`, then re-run. One-shot test: `chromium --disable-gpu --disable-dev-shm-usage --user-data-dir=/tmp/t --no-first-run --kiosk https://home-prayer-times-display.vercel.app/` |
| Prayer board loads but **keeps flashing / reloading** | Chromium is crashing; the `while` loop restarts it. Re-paste the B2 script (needs `--disable-dev-shm-usage` + flock). Then: `pkill -f prayer-kiosk; pkill -f chromium` and run the one-shot test above. If that stays solid, start `/home/pi/bin/prayer-kiosk.sh` once. Check `tail -n 30 /home/pi/prayer-times-kiosk.log` — many “exited; restarting” lines = crash loop. Also ensure only **one** autostart (B3 *or* B4 is enough; both is OK only with the flock in B2) |
| Google New Tab instead of prayer board | Do **not** use `--kiosk="$URL"`. Use `--kiosk` then `"$URL"` as its own argument (and `--app="$URL"`). Re-paste the B2 script |
| `Missing X server or $DISPLAY` | You started Chromium from SSH/Connect without a display. Use `export DISPLAY=:0` and `export XDG_RUNTIME_DIR=/run/user/$(id -u)`, or run from a desktop terminal |
| Browser opens then closes | Run the script on the desktop/`DISPLAY=:0`; ensure `chromium` is installed (`chromium --version`) |
| Ctrl+W / Alt+F4 reopens the browser | Expected — the kiosk auto-restarts |
| `Kiosk already running.` then nothing | Old loop still alive: `pkill -f prayer-kiosk; pkill -f chromium`, wait 2s, start again |
| Screen goes dark | `raspi-config` → Screen Blanking → No |
| Wrong prayer times | Match lat/lng/method/Asr in display Settings; for adhan re-run `updateAzaanTimers.py` with the same values |
| No adhan sound | Check speaker output device; `mpv` a test file; run `./playAzaan.sh` manually; confirm `crontab -l` |
| Cron times wrong after move | Re-run `./updateAzaanTimers.py --lat … --lng … --method …` |
| Online kiosk blank / no network | `ping` / `curl -I` the Vercel URL; fix Wi‑Fi (A3) |
| No Wi‑Fi after move | Confirm house SSID/password in `nmcli connection show`; re-run A3 with the correct `HOUSE_WIFI_*` values |
| Username / paths wrong | Replace `/home/pi` with your real home (`echo $HOME`) |

---

## Suggested order for a new house

1. Part A — flash, update, **Wi‑Fi (setup + house)**, auto-login, blanking off, packages  
2. Part B — Chromium kiosk to the Vercel URL + Settings for that house  
3. Part C — adhan with the **same** lat/lng/method  
4. Part D — fill the checklist, reboot twice, test one manual adhan play  

That is the full repeatable setup for Pi 4 display mode + adhan.
