#!/bin/bash
# Runs the sync Shortcut in an iOS Simulator against a mock server. CI (macOS) only.
set -u
ID=$(xcrun simctl list devices available | grep -m1 'iPhone' | grep -oE '[0-9A-F-]{36}')
xcrun simctl boot "$ID"; xcrun simctl bootstatus "$ID" -b >/dev/null
xcrun simctl launch "$ID" com.apple.shortcuts >/dev/null; sleep 30
xcrun simctl terminate "$ID" com.apple.shortcuts
DB=$HOME/Library/Developer/CoreSimulator/Devices/$ID/data/Library/Shortcuts/Shortcuts.sqlite
python3 shortcut/generate.py /tmp/sync.plist --server http://127.0.0.1:8000 --key sim-key
python3 shortcut/sim/inject.py "$DB" /tmp/sync.plist || exit 1
echo injected
python3 shortcut/sim/mock.py > /tmp/mock.log 2>&1 &
curl -fsSL https://get.maestro.mobile.dev | bash >/dev/null 2>&1; export PATH="$PATH:$HOME/.maestro/bin" MAESTRO_CLI_NO_ANALYTICS=1
shot() { xcrun simctl io "$ID" screenshot /tmp/s.png >/dev/null 2>&1; sips -Z 700 -s format jpeg -s formatOptions 45 /tmp/s.png --out /tmp/s.jpg >/dev/null; echo "IMG $1"; base64 -i /tmp/s.jpg; echo ENDIMG; }
for name in Seed Sync; do
  { echo "appId: com.apple.shortcuts"; echo "---"; echo "- openLink: shortcuts://run-shortcut?name=$name"; echo "- waitForAnimationToEnd"
    for round in 1 2; do for t in "Continue" "Open" "Turn On All" "Allow" "Always Allow" "OK"; do printf -- '- tapOn: {text: "%s", optional: true}\n' "$t"; done; done; } > /tmp/$name.yaml
  maestro --device "$ID" test /tmp/$name.yaml 2>&1 | grep -E 'COMPLETED|FAILED|rror' | grep -v WARNED | head -20
  sleep 15; shot $name
done
echo MOCK:; cat /tmp/mock.log
