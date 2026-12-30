#!/bin/sh
# Runs all tests without touching the user's settings or default browser.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
uuid=app-link-router@nusbru.github.io

status=0
gjs -m "$here/unit.js" || status=1

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export HOME="$tmp/home" ALR_TEST_SANDBOX=1 GSETTINGS_BACKEND=keyfile
export XDG_CONFIG_HOME="$HOME/.config" XDG_DATA_HOME="$HOME/.local/share"
export XDG_CACHE_HOME="$HOME/.cache" XDG_DATA_DIRS="$tmp/data:/usr/share"
export XDG_CONFIG_DIRS="$tmp/xdg" XDG_CURRENT_DESKTOP=ALRTest
# No session bus, which is also how the router behaves without the extension.
export DBUS_SESSION_BUS_ADDRESS="unix:path=$tmp/no-bus"
export ALR_LOG="$tmp/log" ALR_FAKE_BROWSER="$tmp/fake browser"
mkdir -p "$XDG_CONFIG_HOME" "$XDG_DATA_HOME/applications" "$tmp/data"
cp -r "$here/../$uuid" "$tmp/$uuid"
glib-compile-schemas --strict "$tmp/$uuid/schemas"

cat > "$ALR_FAKE_BROWSER" <<'EOF'
#!/bin/sh
printf '%s\n' "$@" > "$ALR_LOG"
EOF
chmod +x "$ALR_FAKE_BROWSER"
for name in fake-a fake-b; do
    cat > "$XDG_DATA_HOME/applications/$name.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=$name
Exec="$ALR_FAKE_BROWSER" $name %u
MimeType=x-scheme-handler/http;x-scheme-handler/https;
EOF
done
gjs -m "$here/integration.js" "$tmp/$uuid" "$ALR_LOG" || status=1
exit $status
