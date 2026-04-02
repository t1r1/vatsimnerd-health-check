# Website Monitor Service

Standalone monitoring service for `https://tracks.vatsimnerd.com/`.

It:

- opens the target site with HTTP Basic Auth
- waits for page load
- clicks the `#happy` button
- sends `UP` or `DOWN` notifications to Telegram

## Setup

```bash
cd monitor-service
npm install
npx playwright install chromium
cp .env.example .env
```

Set values in `.env` (especially `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID`).

## Run one check

```bash
set -a && source .env && set +a
npm run check
```

## Schedule with cron (every 6 hours)

```cron
0 */6 * * * cd /path/to/music-react/monitor-service && /bin/zsh -lc 'set -a && source .env && set +a && npm run check >> monitor.log 2>&1'
```

## Secure token storage on VM

Prefer a root-owned environment file over committing secrets:

1. Create secret file:
   - `/etc/website-monitor/monitor.env`
2. Protect it:
   - `sudo chown root:root /etc/website-monitor/monitor.env`
   - `sudo chmod 600 /etc/website-monitor/monitor.env`
3. Load it from a `systemd` service using:
   - `EnvironmentFile=/etc/website-monitor/monitor.env`

This keeps the Telegram token out of git and user-readable files.

## systemd timer deployment (recommended)

Use the templates in `deploy/systemd` for a safer always-on setup.

```bash
# App install location example
sudo mkdir -p /opt/website-monitor
sudo cp -R . /opt/website-monitor
cd /opt/website-monitor && npm install && npx playwright install chromium

# Secret file location
sudo mkdir -p /etc/website-monitor
sudo cp .env.example /etc/website-monitor/monitor.env
sudo chown root:root /etc/website-monitor/monitor.env
sudo chmod 600 /etc/website-monitor/monitor.env

# Install units
sudo cp deploy/systemd/website-monitor.service /etc/systemd/system/
sudo cp deploy/systemd/website-monitor.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now website-monitor.timer
```
