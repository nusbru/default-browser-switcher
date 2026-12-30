import Gio from 'gi://Gio';
import GLib from 'gi://GLib';

import {lookupApp} from '../lib/apps.js';
import {BUS_NAME, OBJECT_PATH} from '../lib/dbus.js';
import {pickFromList} from './appPicker.js';

/** Let the user pick an open window, as reported by the running extension. */
export function pickWindow(parent, onPicked, onError) {
    Gio.DBus.session.call(BUS_NAME, OBJECT_PATH, BUS_NAME, 'ListWindows',
        null, new GLib.VariantType('(aa{sv})'),
        Gio.DBusCallFlags.NO_AUTO_START, 2000, null, (connection, result) => {
            let windows;
            try {
                [windows] = connection.call_finish(result).recursiveUnpack();
            } catch {
                onError('Ative a extensão para listar as janelas abertas');
                return;
            }
            pickFromList(parent, 'Escolher janela aberta', windows.map(window => ({
                title: window.title || window.name || window['wm-class'],
                subtitle: window['wm-class'] || window['app-id'],
                app: lookupApp(window['app-id']),
                value: window,
            })), onPicked);
        });
}
