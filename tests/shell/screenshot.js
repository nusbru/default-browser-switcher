#!/usr/bin/gjs -m
// Captures the whole desktop through GNOME Shell's own screenshot service.
//   screenshot.js <file.png>
//   screenshot.js --card <pass|FAIL> <name> <evidence> <file.png>
//       same, with a window showing the evidence of a test that has no interface
//   screenshot.js --results <test-output.txt> <directory> <first-number>
//       shows every "ok - ..." / "FAIL - ..." line in a window, one capture each
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import System from 'system';

// The Shell only accepts requests from a few well-known names. On the test's
// private bus nobody else owns this one.
const ALLOWED_NAME = 'org.gnome.SettingsDaemon.MediaKeys';

const bus = Gio.DBus.session;
const sleep = ms => new Promise(resolve => GLib.timeout_add(GLib.PRIORITY_DEFAULT, ms, () => {
    resolve();
    return GLib.SOURCE_REMOVE;
}));

function capture(path) {
    return new Promise((resolve, reject) => {
        bus.call('org.gnome.Shell.Screenshot', '/org/gnome/Shell/Screenshot',
            'org.gnome.Shell.Screenshot', 'Screenshot',
            new GLib.Variant('(bbs)', [false, false, path]), new GLib.VariantType('(bs)'),
            Gio.DBusCallFlags.NONE, 10000, null, (_bus, result) => {
                try {
                    const [success, used] = bus.call_finish(result).recursiveUnpack();
                    if (!success || used !== path)
                        throw new Error(`the Shell did not write ${path}`);
                    resolve();
                } catch (e) {
                    reject(e);
                }
            });
    });
}

function parseResults(text) {
    const results = [];
    for (const line of text.split('\n')) {
        const match = /^(ok|FAIL) - (.*)$/.exec(line);
        if (match)
            results.push({passed: match[1] === 'ok', name: match[2], details: ''});
        else if (line.startsWith('  ') && results.length)
            results.at(-1).details += `${line.trim()}\n`;
    }
    return results;
}

async function openCard() {
    const {default: Adw} = await import('gi://Adw?version=1');
    Adw.init();
    const page = new Adw.StatusPage();
    const window = new Adw.Window({
        title: 'Test results', content: page, default_width: 860, default_height: 480,
    });
    const show = (passed, name, details) => {
        page.icon_name = passed ? 'object-select-symbolic' : 'dialog-error-symbolic';
        page.title = passed ? 'PASS' : 'FAIL';
        page.description = GLib.markup_escape_text(`${name}\n\n${details}`, -1);
    };
    return {window, show};
}

async function captureCard(result, name, evidence, path) {
    const {window, show} = await openCard();
    show(result === 'pass', name, evidence);
    window.present();
    await sleep(800);
    await capture(path);
    window.destroy();
}

async function captureResults(file, directory, first) {
    const text = new TextDecoder().decode(GLib.file_get_contents(file)[1]);
    const {window, show} = await openCard();
    window.present();
    await sleep(800);
    for (const [index, {passed, name, details}] of parseResults(text).entries()) {
        show(passed, name, details);
        await sleep(120);
        const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
        const number = String(first + index).padStart(2, '0');
        await capture(`${directory}/${number}-${passed ? 'pass' : 'FAIL'}-${slug}.png`);
    }
    window.destroy();
}

let status = 0;
const loop = new GLib.MainLoop(null, false);
async function main() {
    try {
        await new Promise((resolve, reject) =>
            bus.own_name(ALLOWED_NAME, Gio.BusNameOwnerFlags.NONE, resolve,
                () => reject(new Error(`cannot own ${ALLOWED_NAME}`))));
        const args = System.programArgs;
        if (args[0] === '--results')
            await captureResults(args[1], args[2], Number(args[3]));
        else if (args[0] === '--card')
            await captureCard(...args.slice(1));
        else
            await capture(args[0]);
    } catch (e) {
        printerr(`screenshot failed: ${e.message}`);
        status = 1;
    }
    loop.quit();
}
main();
loop.run();
System.exit(status);
