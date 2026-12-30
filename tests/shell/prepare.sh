#!/bin/sh
# Installs the extension, fake apps and sample rules. Dev container only: it
# replaces the default browser and the extension's settings.
set -eu
if [ ! -f /.dockerenv ] && [ -z "${REMOTE_CONTAINERS:-}${CODESPACES:-}" ]; then
    echo "Refusing to run outside a container" >&2
    exit 1
fi
repo=$(cd "$(dirname "$0")/../.." && pwd)
uuid=app-link-router@nusbru.github.io
apps="$HOME/.local/share/applications"
mkdir -p "$apps"

make -C "$repo" -s install

entry() { # id, name, extra Exec arguments, extra keys
    cat > "$apps/$1.desktop" <<EOF
[Desktop Entry]
Type=Application
Name=$2
Icon=$5
Exec="$repo/tests/shell/fake-app.js" $1 "$2" $3
$4
EOF
}
web='MimeType=x-scheme-handler/http;x-scheme-handler/https;'
entry test.alr.Chat "Fake Chat" "" "" user-available
entry test.alr.Mail "Fake Mail" "" "" mail-unread
entry test.alr.Other "Fake Other (no rule)" "" "" user-away
entry test.alr.BrowserA "Fake Browser A" "--browser %u" "$web" web-browser
entry test.alr.BrowserB "Fake Browser B" "--browser %u" "$web" web-browser
entry test.alr.BrowserC "Fake Browser C" "--browser %u" "$web" web-browser

gjs -m "$repo/tests/shell/configure.js" "$HOME/.local/share/gnome-shell/extensions/$uuid"
# On its first start for a release, the Shell contacts extensions.gnome.org
# before loading any extension, which stalls for 30 s without network access.
version=$(gnome-shell --version | sed 's/[^0-9]*\([0-9]*\).*/\1/')
touch "$HOME/.local/share/gnome-shell/update-check-$version"
gsettings set org.gnome.shell disable-user-extensions false
gsettings set org.gnome.shell enabled-extensions "['$uuid']"
gsettings set org.gnome.shell welcome-dialog-last-shown-version 999
gsettings set org.gnome.shell favorite-apps \
    "['test.alr.Chat.desktop', 'test.alr.Mail.desktop', 'test.alr.Other.desktop', 'org.gnome.Extensions.desktop']"
