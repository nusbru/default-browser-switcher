#!/bin/sh
# Shows GNOME Shell with the extension at http://localhost:6080/vnc.html
# Rerun it after changing the code; Ctrl+C stops it.
set -eu
repo=$(cd "$(dirname "$0")/.." && pwd)
if [ -z "${ALR_INNER:-}" ]; then
    exec "$repo/tests/shell/with-buses.sh" "$0"
fi

pids=
cleanup() {
    trap - EXIT INT TERM
    # shellcheck disable=SC2086
    kill $pids 2>/dev/null || true
}
trap cleanup EXIT
trap 'exit 130' INT TERM

export DISPLAY=:1 XDG_CURRENT_DESKTOP=GNOME
# Reachable only from inside the container; the editor forwards port 6080.
Xvnc $DISPLAY -geometry 1440x900 -depth 24 -SecurityTypes None -localhost \
    -AlwaysShared > /tmp/xvnc.log 2>&1 &
pids="$pids $!"
websockify --web /usr/share/novnc 127.0.0.1:6080 127.0.0.1:5901 > /tmp/novnc.log 2>&1 &
pids="$pids $!"
i=0
until [ -S /tmp/.X11-unix/X1 ]; do
    i=$((i + 1))
    [ $i -lt 50 ] || { cat /tmp/xvnc.log; exit 1; }
    sleep 0.1
done
cat > /tmp/openbox.xml <<'EOF'
<openbox_config xmlns="http://openbox.org/3.4/rc">
  <applications>
    <application class="*"><maximized>yes</maximized><decor>no</decor></application>
  </applications>
</openbox_config>
EOF
openbox --config-file /tmp/openbox.xml > /tmp/openbox.log 2>&1 &
pids="$pids $!"
pipewire > /tmp/pipewire.log 2>&1 &
pids="$pids $!"
wireplumber > /tmp/wireplumber.log 2>&1 &
pids="$pids $!"

"$repo/tests/shell/prepare.sh"
echo "Open http://localhost:6080/vnc.html?autoconnect=1&resize=scale"
gnome-shell --devkit --wayland-display=alr-devkit
