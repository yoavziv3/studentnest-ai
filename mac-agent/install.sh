#!/usr/bin/env bash
# Installs the agent as a macOS LaunchAgent (runs at login, restarts on failure).
set -euo pipefail
HERE="$(cd "$(dirname "$0")" && pwd)"
NODE="$(command -v node)"
PLIST="$HOME/Library/LaunchAgents/ai.studentnest.mac-agent.plist"
[ -f "$HERE/config.json" ] || { echo "Create $HERE/config.json first (see config.example.json)"; exit 1; }
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>ai.studentnest.mac-agent</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$HERE/agent.mjs</string><string>run</string></array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$HERE/agent.log</string>
  <key>StandardErrorPath</key><string>$HERE/agent.log</string>
</dict></plist>
PL
launchctl unload "$PLIST" 2>/dev/null || true
launchctl load "$PLIST"
echo "Installed and started. Log: $HERE/agent.log  |  Stop: launchctl unload $PLIST"
