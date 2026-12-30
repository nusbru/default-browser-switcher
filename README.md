# App Link Router

A GNOME Shell 51 extension that opens http/https links in different browsers depending on the application they were clicked in.

## How it works

1. `router.js` is registered as the system's default browser.
2. When it receives a link, it asks the extension over D-Bus where to send it.
3. The extension answers based on the focused window and your rules, and `router.js` launches the browser.

If the extension is disabled or the screen is locked, the link opens in the configured default browser.

## Installation

```bash
make test
make install
```

Log out and back in (on Wayland, the Shell only discovers new extensions at startup). Then:

```bash
gnome-extensions enable app-link-router@nusbru.github.io
gnome-extensions prefs app-link-router@nusbru.github.io
```

The preferences are currently in Portuguese. Create your rules under **Regras** (Rules), then turn on **Usar como navegador padrão do sistema** (Use as the system's default browser) under **Geral** (General).

### AppImages without a launcher

Open the AppImage, then use **Escolher janela aberta** (Choose an open window) in the rule dialog.

## Trying it in a dev container

The dev container runs GNOME Shell 51 with the extension, without touching your session or default browser. In VS Code, run **Dev Containers: Reopen in Container**, then:

```bash
make desktop      # GNOME Shell at http://localhost:6080/vnc.html
make test-all     # every test, with one screenshot each
```

`make test-all` also runs when the container is created. It saves one screenshot per test in `test-results/`, whether it passed or failed (`NN-pass-...png` or `NN-FAIL-...png`), next to `results.txt` and the Shell log. Routing tests capture the desktop with the browser that opened; tests without an interface show their result and evidence in a window.

The desktop comes with fake applications and browsers, already configured:

| Click the link in | Opens in |
|---|---|
| Fake Chat | Fake Browser A |
| Fake Mail | Fake Browser B |
| Fake Other (no rule) | Fake Browser C |

After changing the code, stop `make desktop` with Ctrl+C and run it again. Each run resets the rules. Snap apps and Flatpak apps, which open links through the desktop portal, must still be tested on a real system.

## Uninstalling and rolling back

Turn off **Usar como navegador padrão do sistema**, which restores the previous browser, then run `make uninstall`.

To roll back from a terminal, replace the ID below with your browser's:

```bash
gio mime x-scheme-handler/http  net.waterfox.waterfox.desktop
gio mime x-scheme-handler/https net.waterfox.waterfox.desktop
rm ~/.local/share/applications/app-link-router.desktop
```

## Troubleshooting

Turn on **Registrar diagnóstico** (Log diagnostics) under **Geral** and watch the log. Links are never logged.

```bash
journalctl --user -f | grep -i 'app.link.router'
gdbus call --session -d org.gnome.Shell.Extensions.AppLinkRouter \
  -o /org/gnome/Shell/Extensions/AppLinkRouter \
  -m org.gnome.Shell.Extensions.AppLinkRouter.GetRoute
```

## Limitations

- Links opened inside the application itself, or clicked inside a browser, do not go through the router.
- The source is the focused window. If a background application opens a link, it is attributed to the focused window.
- While the extension is enabled, any unsandboxed process in the session can read the titles of open windows over D-Bus.
