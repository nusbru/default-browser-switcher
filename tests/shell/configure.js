// Sample rules: Chat -> Browser A, Mail -> Browser B, anything else -> C.
import Gio from 'gi://Gio';
import System from 'system';

import {HTTP, HTTPS, lookupApp} from '../../app-link-router@nusbru.github.io/lib/apps.js';
import {writeFallback, writeRules} from '../../app-link-router@nusbru.github.io/lib/rules.js';
import {activate} from '../../app-link-router@nusbru.github.io/lib/systemHandler.js';

const [extensionPath] = System.programArgs;
const settings = new Gio.Settings({
    settings_schema: Gio.SettingsSchemaSource.new_from_directory(
        `${extensionPath}/schemas`, Gio.SettingsSchemaSource.get_default(), false)
        .lookup('org.gnome.shell.extensions.app-link-router', false),
});
const rule = (name, id, browser) => ({
    'enabled': true, name, 'desktop-id': id, 'wm-class': '', 'pattern': '',
    'target': {'desktop-id': browser},
});

writeRules(settings, [
    rule('Fake Chat', 'test.alr.Chat.desktop', 'test.alr.BrowserA.desktop'),
    rule('Fake Mail', 'test.alr.Mail.desktop', 'test.alr.BrowserB.desktop'),
]);
writeFallback(settings, {'desktop-id': 'test.alr.BrowserC.desktop'});
settings.set_boolean('debug', true);
for (const type of [HTTP, HTTPS])
    lookupApp('test.alr.BrowserC.desktop').set_as_default_for_type(type);
activate(extensionPath, settings);
Gio.Settings.sync();
