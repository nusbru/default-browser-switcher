#!/bin/bash
# Runs every test in a real headless GNOME Shell and saves one screenshot per
# test, passed or failed, in test-results/. Dev container only (see prepare.sh).
set -u
here=$(cd "$(dirname "$0")" && pwd)
repo=$(cd "$here/../.." && pwd)
if [ -z "${ALR_INNER:-}" ]; then
    exec "$here/with-buses.sh" "$0"
fi

uuid=app-link-router@nusbru.github.io
bus=org.gnome.Shell.Extensions.AppLinkRouter
out="$repo/test-results"
tmp=$(mktemp -d)
export ALR_TEST_LOG="$tmp/opened" XDG_CURRENT_DESKTOP=GNOME
export WAYLAND_DISPLAY=alr-headless GDK_BACKEND=wayland
export GTK_A11Y=none GSK_RENDERER=cairo # no accessibility bus or GPU here
unset DISPLAY
shell_pid=
number=0
failed=0

cleanup() {
    [ -z "$shell_pid" ] || kill "$shell_pid" 2>/dev/null
    rm -rf "$tmp"
}
trap cleanup EXIT

"$here/prepare.sh" || exit 1
mkdir -p "$out"
rm -f "$out"/[0-9][0-9]-{pass,FAIL}-*.png "$out/shell.log" "$out/results.txt"
gsettings set org.gnome.desktop.interface enable-animations false
: > "$ALR_TEST_LOG"

gnome-shell --headless --wayland-display="$WAYLAND_DISPLAY" --virtual-monitor 1280x800 \
    > "$out/shell.log" 2>&1 &
shell_pid=$!
# The logic tests are isolated from this session, so they run while it starts.
"$repo/tests/run.sh" > "$tmp/logic.txt" 2>&1 &
logic_pid=$!

wait_until() { # command...; up to 10 s, less if the Shell died
    local i
    for ((i = 0; i < 50; i++)); do
        "$@" > /dev/null 2>&1 && return 0
        kill -0 "$shell_pid" 2>/dev/null || return 1
        sleep 0.2
    done
    return 1
}

report() { # status, name, [evidence]: prints the result, always takes a screenshot
    local result=pass slug path
    number=$((number + 1))
    if [ "$1" -ne 0 ]; then
        result=FAIL
        failed=$((failed + 1))
    fi
    slug=$(printf '%s' "$2" | tr '[:upper:]' '[:lower:]' | tr -cs 'a-z0-9' '-')
    path="$out/$(printf %02d $number)-$result-${slug%-}.png"
    if [ -n "${3:-}" ]; then
        "$here/screenshot.js" --card $result "$2" "$3" "$path"
    else
        sleep 0.4 # let the last window paint
        "$here/screenshot.js" "$path"
    fi
    if [ $? -ne 0 ]; then
        [ $result = FAIL ] || failed=$((failed + 1))
        result="FAIL (no screenshot)"
    fi
    echo "$result - $2" | tee -a "$out/results.txt"
}

call() { # method
    gdbus call --session -d $bus -o /org/gnome/Shell/Extensions/AppLinkRouter -m "$bus.$1"
}
owned() {
    gdbus call --session -d org.freedesktop.DBus -o /org/freedesktop/DBus \
        -m org.freedesktop.DBus.NameHasOwner $bus | grep -q true
}
not_owned() { ! owned; }
extension_state() { # what the Shell and the bus say, as evidence
    gnome-extensions info $uuid 2>/dev/null | grep -E 'Enabled|State' | sed 's/^ *//'
    if owned; then echo "On the bus: $bus"; else echo "Not on the bus: $bus"; fi
}
overview() { # method, arguments...
    gdbus call --session -d org.gnome.Shell -o /org/gnome/Shell \
        -m "org.freedesktop.DBus.Properties.$1" org.gnome.Shell OverviewActive "${@:2}"
}
desktop_ready() {
    overview Set '<false>' && overview Get | grep -q false
}
has_window() { call ListWindows | grep -Fq "$1"; }

check_route() { # app, expected browser, test name
    local url="https://example.com/?a=1&from=$1" status app_pid
    : > "$ALR_TEST_LOG"
    ALR_AUTO_OPEN="$url" "$here/fake-app.js" "test.alr.$1" "Fake $1" &
    app_pid=$!
    wait_until grep -Fqx "test.alr.$2 $url" "$ALR_TEST_LOG"
    status=$?
    report $status "$3"
    kill $app_pid 2>/dev/null
    pkill -f 'fake-app.js test.alr.Browser'
    sleep 0.3
}

# Closing the overview before startup finishes is ignored and would leave every
# window unfocused, so wait for the extension first.
wait_until owned
loaded=$?
sleep 0.5
if ! wait_until desktop_ready; then
    echo "GNOME Shell did not start, so no screenshots are possible:" >&2
    tail -40 "$out/shell.log" >&2
    wait $logic_pid
    cat "$tmp/logic.txt"
    exit 1
fi

report $loaded "extension loads and owns its D-Bus name" "$(extension_state)"
check_route Chat BrowserA "Chat rule opens Browser A"
check_route Mail BrowserB "Mail rule opens Browser B"
check_route Other BrowserC "app without a rule opens fallback Browser C"

gnome-extensions prefs $uuid
wait_until has_window 'App Link Router'
report $? "preferences window shows the rules"
pkill -f org.gnome.Shell.Extensions
sleep 0.3

gnome-extensions disable $uuid
wait_until not_owned
report $? "disabling releases the D-Bus name" "$(extension_state)"
check_route Chat BrowserC "disabled extension opens the fallback"
gnome-extensions enable $uuid
wait_until owned
report $? "extension can be enabled again" "$(extension_state)"
check_route Chat BrowserA "rules work after enabling again"

errors=$(grep -E 'JS ERROR|JS WARNING|CRITICAL' -A6 "$out/shell.log" | grep "$uuid")
[ -z "$errors" ]
report $? "no extension errors in the Shell log" \
    "${errors:-$(wc -l < "$out/shell.log") log lines checked. Routing decisions logged:
$(grep -oE 'ids=.*' "$out/shell.log")}"

wait $logic_pid
logic_status=$?
cat "$tmp/logic.txt" | tee -a "$out/results.txt"
[ $logic_status -eq 0 ] || failed=$((failed + 1))
"$here/screenshot.js" --results "$tmp/logic.txt" "$out" $((number + 1)) || failed=$((failed + 1))

# One screenshot per result, or the run is not a proof.
expected=$((number + $(grep -cE '^(ok|FAIL) - ' "$tmp/logic.txt")))
shots=$(find "$out" -name '[0-9][0-9]-*.png' | wc -l)
echo "$shots screenshots for $expected tests in test-results/"
[ "$shots" -eq "$expected" ] || failed=$((failed + 1))
if [ $failed -ne 0 ]; then
    echo "RESULT: FAILED"
    exit 1
fi
echo "RESULT: ALL PASSED"
