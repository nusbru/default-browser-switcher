import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';

export const ROUTER_ID = 'app-link-router.desktop';
export const HTTP = 'x-scheme-handler/http';
export const HTTPS = 'x-scheme-handler/https';

/** @returns {?GioUnix.DesktopAppInfo} */
export function lookupApp(id) {
    if (!id)
        return null;
    try {
        return GioUnix.DesktopAppInfo.new(id);
    } catch {
        return null; // GJS throws when the constructor yields NULL
    }
}

export function packageFormat(app) {
    if (app.get_string('X-Flatpak'))
        return 'Flatpak';
    if (app.get_string('X-SnapInstanceName'))
        return 'Snap';
    if (/\.appimage\b/i.test(app.get_commandline() ?? ''))
        return 'AppImage';
    return 'Nativo';
}

export function listApps() {
    return Gio.AppInfo.get_all()
        .filter(app => app.should_show() && app.get_id() !== ROUTER_ID)
        .sort((a, b) => a.get_name().localeCompare(b.get_name()));
}

export function listBrowsers() {
    return Gio.AppInfo.get_all_for_type(HTTP)
        .filter(app => app.should_show() && app.get_id() !== ROUTER_ID);
}
