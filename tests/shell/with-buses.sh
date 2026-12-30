#!/bin/sh
# Runs a command with a private session bus and a private, empty system bus.
# GNOME Shell refuses to start without a system bus, and containers have none.
set -eu
dir=$(mktemp -d)
dbus-daemon --session --fork --address="unix:path=$dir/system" --print-pid > "$dir/pid"
trap 'kill "$(cat "$dir/pid")" 2>/dev/null; rm -rf "$dir"' EXIT
export DBUS_SYSTEM_BUS_ADDRESS="unix:path=$dir/system" ALR_INNER=1
dbus-run-session -- "$@"
