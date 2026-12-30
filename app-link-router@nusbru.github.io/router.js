#!/usr/bin/gjs -m
// System handler for http/https. Asks the extension for a target and launches
// it. Works without the extension by using the configured fallback.

import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {listBrowsers, lookupApp, ROUTER_ID} from './lib/apps.js';
import {BUS_NAME, OBJECT_PATH} from './lib/dbus.js';
import {buildCommandArgv, buildDesktopArgv, isRoutableUrl} from './lib/exec.js';
import {isValidTarget, readFallback} from './lib/rules.js';

const DBUS_TIMEOUT_MS = 500;
const SCHEMA_ID = 'org.gnome.shell.extensions.app-link-router';

function loadSettings() {
    try {
        const dir = Gio.File.new_for_uri(import.meta.url).get_parent().get_child('schemas');
        const source = Gio.SettingsSchemaSource.new_from_directory(dir.get_path(),
            Gio.SettingsSchemaSource.get_default(), false);
        return new Gio.Settings({settings_schema: source.lookup(SCHEMA_ID, false)});
    } catch (e) {
        printerr(`app-link-router: settings unavailable: ${e.message}`);
        return null;
    }
}

function askExtension() {
    try {
        const reply = Gio.DBus.session.call_sync(BUS_NAME, OBJECT_PATH, BUS_NAME,
            'GetRoute', null, new GLib.VariantType('(a{sv})'),
            Gio.DBusCallFlags.NO_AUTO_START, DBUS_TIMEOUT_MS, null);
        return reply.recursiveUnpack()[0];
    } catch {
        return null; // Extension disabled, screen locked or Shell busy
    }
}

function launch(target, url) {
    if (target.command?.length) {
        Gio.Subprocess.new(buildCommandArgv(target.command, url), Gio.SubprocessFlags.NONE);
        return true;
    }

    const id = target['desktop-id'];
    const app = id === ROUTER_ID ? null : lookupApp(id);
    if (!app)
        return false;

    const extraArgs = target['extra-args'] ?? [];
    if (extraArgs.length === 0)
        return app.launch_uris([url], null);

    Gio.Subprocess.new(buildDesktopArgv(app.get_commandline(), extraArgs, url),
        Gio.SubprocessFlags.NONE);
    return true;
}

function* candidates(route, settings) {
    if (route)
        yield route;
    if (settings) {
        yield readFallback(settings);
        yield {'desktop-id': settings.get_string('previous-http')};
    }
    for (const app of listBrowsers())
        yield {'desktop-id': app.get_id()};
}

function main(urls) {
    const settings = loadSettings();
    const debug = settings?.get_boolean('debug') ?? false;
    let status = 0;

    for (const url of urls) {
        if (!isRoutableUrl(url)) {
            printerr('app-link-router: ignoring an argument that is not an http(s) URL');
            status = 1;
            continue;
        }

        const route = askExtension();
        let launched = null;
        for (const target of candidates(route, settings)) {
            if (!isValidTarget(target))
                continue;
            try {
                if (launch(target, url)) {
                    launched = target;
                    break;
                }
            } catch (e) {
                printerr(`app-link-router: launch failed: ${e.message}`);
            }
        }

        if (!launched)
            status = 1;
        if (debug) {
            const token = Boolean(GLib.getenv('XDG_ACTIVATION_TOKEN'));
            printerr(`app-link-router: source=${route?.source ?? 'n/a'} ` +
                `reason=${route?.reason ?? 'no-extension'} token=${token} ` +
                `target=${launched?.['desktop-id'] ?? launched?.command?.[0] ?? 'none'}`);
        }
    }

    // D-Bus activated browsers are launched with a message that must go out
    // before this process exits.
    try {
        Gio.DBus.session.flush_sync(null);
    } catch {
        // No session bus: nothing is pending
    }
    return status;
}

System.exit(main(System.programArgs));
