import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';

import {HTTP, HTTPS, listBrowsers, lookupApp, ROUTER_ID} from './apps.js';
import {isValidTarget, readFallback, writeFallback} from './rules.js';

const PREVIOUS_KEYS = [[HTTP, 'previous-http'], [HTTPS, 'previous-https']];

function desktopFilePath() {
    return GLib.build_filenamev([GLib.get_user_data_dir(), 'applications', ROUTER_ID]);
}

function desktopEntry(routerPath) {
    // Exec names the script directly: if the extension is removed, GLib skips
    // this entry and falls back to the next registered browser.
    const quoted = routerPath.replace(/(["`$\\])/g, '\\$1').replaceAll('%', '%%');
    return `[Desktop Entry]
Type=Application
Name=App Link Router
Comment=Opens links in the browser chosen for each application
Exec="${quoted.replaceAll('\\', '\\\\')}" %u
Icon=web-browser
Terminal=false
NoDisplay=true
StartupNotify=true
MimeType=${HTTP};${HTTPS};
`;
}

function defaultId(type) {
    return Gio.AppInfo.get_default_for_type(type, false)?.get_id() ?? '';
}

export function isActive() {
    return [HTTP, HTTPS].every(type => defaultId(type) === ROUTER_ID);
}

/** Write the desktop entry and make sure the router script is executable. */
export function installHandler(extensionPath) {
    const routerPath = GLib.build_filenamev([extensionPath, 'router.js']);
    if (GLib.chmod(routerPath, 0o755) !== 0)
        throw new Error(`Não foi possível tornar ${routerPath} executável`);

    const path = desktopFilePath();
    GLib.mkdir_with_parents(GLib.path_get_dirname(path), 0o755);
    GLib.file_set_contents(path, desktopEntry(routerPath));
    return path;
}

export function activate(extensionPath, settings) {
    const path = installHandler(extensionPath);

    for (const [type, key] of PREVIOUS_KEYS) {
        const id = defaultId(type);
        if (id && id !== ROUTER_ID)
            settings.set_string(key, id);
    }
    if (!isValidTarget(readFallback(settings))) {
        const id = settings.get_string('previous-http') || listBrowsers()[0]?.get_id();
        if (id)
            writeFallback(settings, {'desktop-id': id});
    }
    Gio.Settings.sync();

    const router = GioUnix.DesktopAppInfo.new_from_filename(path);
    for (const [type] of PREVIOUS_KEYS)
        router.set_as_default_for_type(type);
}

export function deactivate(settings) {
    for (const [type, key] of PREVIOUS_KEYS) {
        const app = lookupApp(settings.get_string(key)) ?? listBrowsers()[0];
        if (!app)
            throw new Error('Nenhum navegador disponível para restaurar');
        app.set_as_default_for_type(type);
    }
    GLib.unlink(desktopFilePath());
}
