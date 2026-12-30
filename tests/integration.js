// End-to-end test of router.js and systemHandler.js. Must run through
// tests/run.sh, which points every XDG directory at a temporary location.
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

import {HTTP, HTTPS, listBrowsers, lookupApp, ROUTER_ID}
    from '../app-link-router@nusbru.github.io/lib/apps.js';
import {readFallback, readRules, writeFallback, writeRules}
    from '../app-link-router@nusbru.github.io/lib/rules.js';
import {activate, deactivate, isActive}
    from '../app-link-router@nusbru.github.io/lib/systemHandler.js';
import {equal, summary, test} from './harness.js';

const [extensionPath, logPath] = System.programArgs;
if (!GLib.getenv('ALR_TEST_SANDBOX'))
    throw new Error('Run this through tests/run.sh');

const settings = new Gio.Settings({
    settings_schema: Gio.SettingsSchemaSource.new_from_directory(
        `${extensionPath}/schemas`, Gio.SettingsSchemaSource.get_default(), false)
        .lookup('org.gnome.shell.extensions.app-link-router', false),
});
const defaults = () => [HTTP, HTTPS].map(t => Gio.AppInfo.get_default_for_type(t, false)?.get_id());

function route(url) {
    Gio.Settings.sync();
    GLib.unlink(logPath);
    const proc = Gio.Subprocess.new([`${extensionPath}/router.js`, url],
        Gio.SubprocessFlags.STDERR_SILENCE);
    proc.wait(null);
    for (let i = 0; i < 100 && !GLib.file_test(logPath, GLib.FileTest.EXISTS); i++)
        GLib.usleep(20000);
    if (!GLib.file_test(logPath, GLib.FileTest.EXISTS))
        return null;
    GLib.usleep(50000);
    return new TextDecoder().decode(GLib.file_get_contents(logPath)[1]).trimEnd().split('\n');
}

const URL = 'https://example.com/a?b=1&c=$(touch pwned);d\'"e';

test('rules survive a GSettings round-trip', () => {
    const rules = [{
        'enabled': true, 'name': 'Slack', 'desktop-id': 'slack_slack.desktop',
        'wm-class': 'Slack', 'pattern': '',
        'target': {'desktop-id': 'fake-b.desktop', 'extra-args': ['--x']},
    }];
    writeRules(settings, rules);
    equal(readRules(settings)[0].target['extra-args'], ['--x']);
    equal(readRules(settings)[0].enabled, true);
});
test('activation stores the previous default and seeds the fallback', () => {
    lookupApp('fake-a.desktop').set_as_default_for_type(HTTP);
    lookupApp('fake-a.desktop').set_as_default_for_type(HTTPS);
    activate(extensionPath, settings);
    equal(defaults(), [ROUTER_ID, ROUTER_ID]);
    equal(isActive(), true);
    equal(settings.get_string('previous-http'), 'fake-a.desktop');
    equal(readFallback(settings), {'desktop-id': 'fake-a.desktop'});
});
test('activating twice does not record the router as previous', () => {
    activate(extensionPath, settings);
    equal(settings.get_string('previous-http'), 'fake-a.desktop');
});
test('the router is not offered as a browser', () => {
    equal(listBrowsers().some(app => app.get_id() === ROUTER_ID), false);
});
test('without the extension, links open in the fallback', () => {
    equal(route(URL), ['fake-a', URL]);
});
test('extra arguments', () => {
    writeFallback(settings, {'desktop-id': 'fake-b.desktop', 'extra-args': ['--p=A B']});
    equal(route(URL), ['fake-b', '--p=A B', URL]);
});
test('custom command', () => {
    writeFallback(settings, {command: [GLib.getenv('ALR_FAKE_BROWSER'), 'cmd', '--u={url}']});
    equal(route(URL), ['cmd', `--u=${URL}`]);
});
test('missing browser falls through to the previous default', () => {
    writeFallback(settings, {'desktop-id': 'gone.desktop'});
    equal(route(URL), ['fake-a', URL]);
    writeFallback(settings, {command: ['/nonexistent/browser']});
    equal(route(URL), ['fake-a', URL]);
});
test('a target pointing at the router does not loop', () => {
    writeFallback(settings, {'desktop-id': ROUTER_ID});
    equal(route(URL), ['fake-a', URL]);
});
test('gio open reaches the router through the desktop entry', () => {
    writeFallback(settings, {'desktop-id': 'fake-b.desktop'});
    Gio.Settings.sync();
    GLib.unlink(logPath);
    Gio.Subprocess.new(['gio', 'open', 'https://example.com/x'], Gio.SubprocessFlags.NONE).wait(null);
    for (let i = 0; i < 150 && !GLib.file_test(logPath, GLib.FileTest.EXISTS); i++)
        GLib.usleep(20000);
    GLib.usleep(50000);
    equal(new TextDecoder().decode(GLib.file_get_contents(logPath)[1]),
        'fake-b\nhttps://example.com/x\n');
});
test('deactivation restores the previous default and removes the entry', () => {
    deactivate(settings);
    equal(defaults(), ['fake-a.desktop', 'fake-a.desktop']);
    equal(GLib.file_test(`${GLib.get_user_data_dir()}/applications/${ROUTER_ID}`,
        GLib.FileTest.EXISTS), false);
});

System.exit(summary());
