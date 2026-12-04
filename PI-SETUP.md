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
- **Wi‑Fi / ethernet** — the kiosk needs internet to load the hosted site

**Note on username:** Newer Raspberry Pi OS images often use a custom user, not `pi`. In the commands below, if your home is `/home/yourname`, replace `/home/pi` with that path. `~` always means “current user’s home.”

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

### A3. Auto-login + no screen blanking

```bash
sudo raspi-config
```

Then:

1. **System Options → Boot / Auto Login → Desktop Autologin**
2. **Display Options → Screen Blanking → No**
3. Finish and reboot if asked.

These match the usual kiosk prep from the [Raspberry Pi kiosk tutorial](https://www.raspberrypi.com/tutorials/how-to-use-a-raspberry-pi-in-kiosk-mode/).

### A4. Install base tools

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

## Part B — Online prayer display (Vercel kiosk)

Chromium opens **https://home-prayer-times-display.vercel.app** full-screen on desktop login. Keep Wi‑Fi on.

**Important:** `.desktop` and labwc autostart do **not** expand `$HOME`. Always write **absolute** paths (`/home/pi/...`). The installer and commands below bake that in for you.

### B1 — Recommended: one-command installer

```bash
cd ~
git clone https://github.com/Zamy97/home_prayer_times_display.git
# or: cd ~/home_prayer_times_display && git pull

cd ~/home_prayer_times_display
chmod +x scripts/pi-kiosk/*.sh
./scripts/pi-kiosk/install-online.sh
sudo reboot
```

This will:

- Stop any leftover old kiosk processes
- Write `~/.config/autostart/prayer-times-kiosk.desktop` with an absolute `Exec=` path
- Append `~/.config/labwc/autostart` (Bookworm/Trixie Wayland — usually what actually starts the kiosk)
- Start Chromium to the Vercel URL if a desktop session is already up

If you ran it over **SSH**, Chromium cannot open yet (no display). That is expected — reboot with Desktop Autologin and it starts on the attached screen.

Confirm absolute paths (no literal `$HOME`):

```bash
grep '^Exec=' ~/.config/autostart/prayer-times-kiosk.desktop
grep -E 'prayer-kiosk|start-online' ~/.config/labwc/autostart
tail -n 40 ~/prayer-times-kiosk.log
```

Log while running:

```bash
tail -f ~/prayer-times-kiosk.log
```

Stop the kiosk (Wi‑Fi / desktop):

```bash
~/home_prayer_times_display/scripts/pi-kiosk/stop-kiosk.sh
```

Or in the app: hold top-left → Settings → **Exit to desktop**.

### B2 — Configure the house in Settings

1. Hold the **top-left corner** of the screen for ~1.8 seconds → Settings.
2. Set city / lat / lng, calculation method, Asr, language, night mode, sleep mode, etc.
3. Save (returns to the display).
4. Reboot once and confirm it comes back full-screen by itself:

```bash
sudo reboot
```

Settings live in `~/.config/prayer-times-kiosk-online/chromium`.

### B3 — Manual install (only if you are not cloning this repo)

```bash
mkdir -p "$HOME/bin"
cat > "$HOME/bin/prayer-kiosk.sh" <<EOF
#!/usr/bin/env bash
set -euo pipefail

URL="https://home-prayer-times-display.vercel.app/"
PROFILE_DIR="$HOME/.config/prayer-times-kiosk-online/chromium"
mkdir -p "\$PROFILE_DIR"

if command -v chromium >/dev/null 2>&1; then
  CHROMIUM=chromium
else
  CHROMIUM=chromium-browser
fi

while true; do
  "\$CHROMIUM" \\
    --kiosk "\$URL" \\
    --app="\$URL" \\
    --user-data-dir="\$PROFILE_DIR" \\
    --no-first-run \\
    --no-default-browser-check \\
    --disable-session-crashed-bubble \\
    --disable-infobars \\
    --disable-translate \\
    --ozone-platform-hint=auto \\
    --autoplay-policy=no-user-gesture-required || true
  sleep 3
done
EOF
chmod +x "$HOME/bin/prayer-kiosk.sh"

mkdir -p "$HOME/.config/autostart"
cat > "$HOME/.config/autostart/prayer-times-kiosk.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=Prayer Times Kiosk
Comment=Full-screen prayer times display
Exec=$HOME/bin/prayer-kiosk.sh
Terminal=false
X-GNOME-Autostart-enabled=true
EOF

mkdir -p "$HOME/.config/labwc"
if [[ -f "$HOME/.config/labwc/autostart" ]]; then
  grep -vE 'prayer-kiosk\.sh|start-online-kiosk\.sh|# prayer-times-kiosk' \
    "$HOME/.config/labwc/autostart" > /tmp/labwc-autostart.clean || true
  mv /tmp/labwc-autostart.clean "$HOME/.config/labwc/autostart"
fi
{
  echo ""
  echo "# prayer-times-kiosk — online hosted display"
  echo "sleep 3"
  echo "$HOME/bin/prayer-kiosk.sh >>$HOME/prayer-times-kiosk.log 2>&1 &"
} >> "$HOME/.config/labwc/autostart"
chmod +x "$HOME/.config/labwc/autostart"

grep '^Exec=' "$HOME/.config/autostart/prayer-times-kiosk.desktop"
grep prayer-kiosk "$HOME/.config/labwc/autostart"
sudo reboot
```

### B4 — Uninstall / stop autostart

```bash
cd ~/home_prayer_times_display
./scripts/pi-kiosk/uninstall.sh
```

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
Language: ________

Adhan installed: [ ] yes
Adhan method matches display: [ ] yes
Speakers tested: [ ] yes
Auto-login: [ ] yes
Screen blanking off: [ ] yes
Wi‑Fi stays on: [ ] yes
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

# See desktop + labwc autostart
cat ~/.config/autostart/prayer-times-kiosk.desktop
grep -E 'prayer-kiosk|start-online' ~/.config/labwc/autostart

# Restart online kiosk by hand (from the Pi desktop, not plain SSH)
~/home_prayer_times_display/scripts/pi-kiosk/start-online-kiosk.sh
# or:
$HOME/bin/prayer-kiosk.sh

# Stop kiosk
~/home_prayer_times_display/scripts/pi-kiosk/stop-kiosk.sh

# Log
tail -n 50 ~/prayer-times-kiosk.log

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
| `Missing X server or $DISPLAY` in the log | Installer was run over SSH with no desktop. Enable **Desktop Autologin**, `sudo reboot`. Stop the loop: `scripts/pi-kiosk/stop-kiosk.sh` |
| Black screen / no kiosk after reboot | Confirm **Desktop Autologin**; check `~/.config/autostart/…desktop` and `~/.config/labwc/autostart`; `tail ~/prayer-times-kiosk.log` |
| Browser opens then closes | Run `start-online-kiosk.sh` **from the Pi desktop** (not plain SSH); ensure Chromium is installed |
| Ctrl+W / Alt+F4 reopens the browser | Expected — the kiosk auto-restarts. Use Settings → **Exit to desktop** or `scripts/pi-kiosk/stop-kiosk.sh` |
| Need Wi‑Fi / desktop while kiosk is open | Settings → **Exit to desktop**, then use the Wi‑Fi icon; reboot or run `start-online-kiosk.sh` to return |
| Screen goes dark | `raspi-config` → Screen Blanking → No |
| Wrong prayer times | Match lat/lng/method/Asr in display Settings; for adhan re-run `updateAzaanTimers.py` with the same values |
| No adhan sound | Check speaker output device; `mpv` a test file; run `./playAzaan.sh` manually; confirm `crontab -l` |
| Cron times wrong after move | Re-run `./updateAzaanTimers.py --lat … --lng … --method …` |
| Online kiosk blank | Pi needs internet; open the Vercel URL in a normal browser first |
| Username / paths wrong | Replace `/home/pi` with `echo $HOME` |
| Reboot never opens Vercel | `.desktop` / labwc still have literal `$HOME` (does not expand). Re-run `./scripts/pi-kiosk/install-online.sh`, then `grep '^Exec='` / `grep prayer-kiosk` — paths must be `/home/USER/...` |

---

## Suggested order for a new house

1. Part A — flash, update, auto-login, blanking off, packages  
2. Part B — online Vercel kiosk + Settings for that house  
3. Part C — adhan with the **same** lat/lng/method  
4. Part D — fill the checklist, reboot twice, test one manual adhan play  

That is the full repeatable setup for Pi 4 display mode + adhan.
