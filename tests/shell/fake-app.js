#!/usr/bin/gjs -m
// Stand-in for both chat apps and browsers in the dev container.
//   fake-app.js <app-id> <name>              window with links to click
//   fake-app.js <app-id> <name> --browser    window that shows the URL received
// ALR_TEST_LOG:  browsers append "<app-id> <url>" to this file.
// ALR_AUTO_OPEN: chat apps open this URL by themselves once focused.
import Adw from 'gi://Adw?version=1';
import Gdk from 'gi://Gdk?version=4.0';
import Gio from 'gi://Gio';
import GLib from 'gi://GLib';
import Gtk from 'gi://Gtk?version=4.0';
import System from 'system';

const [appId, name, ...rest] = System.programArgs;
const isBrowser = rest[0] === '--browser';
const args = isBrowser ? rest.slice(1) : [];

GLib.set_prgname(appId); // becomes the Wayland app_id
GLib.set_application_name(name);

// The same path xdg-open and most applications use.
function openLink(url) {
    Gio.Subprocess.new(['gio', 'open', url], Gio.SubprocessFlags.NONE);
}

function log(line) {
    const path = GLib.getenv('ALR_TEST_LOG');
    if (!path)
        return;
    const stream = Gio.File.new_for_path(path).append_to(Gio.FileCreateFlags.NONE, null);
    stream.write_all(new TextEncoder().encode(`${line}\n`), null);
    stream.close(null);
}

const app = new Adw.Application({
    application_id: appId,
    flags: Gio.ApplicationFlags.NON_UNIQUE,
});
app.connect('activate', () => {
    const page = new Adw.StatusPage({title: name});
    const window = new Adw.ApplicationWindow({
        application: app, title: name, default_width: 480, default_height: 440,
    });
    const view = new Adw.ToolbarView({content: page});
    view.add_top_bar(new Adw.HeaderBar());
    window.content = view;

    if (isBrowser) {
        page.icon_name = 'web-browser-symbolic';
        page.description = GLib.markup_escape_text(args.join('\n') || 'No link', -1);
        log(`${appId} ${args.join(' ')}`);
    } else {
        page.icon_name = 'user-available-symbolic';
        const button = new Gtk.Button({
            label: 'Open https://example.com', halign: Gtk.Align.CENTER,
            css_classes: ['pill', 'suggested-action'],
        });
        button.connect('clicked', () => openLink(`https://example.com/?from=${appId}`));
        page.child = button;

        const url = GLib.getenv('ALR_AUTO_OPEN');
        if (url) {
            // Headless sessions have no keyboard, so GTK's is-active stays false;
            // the toplevel state tells what the compositor considers focused.
            let opened = false;
            window.connect('map', () => {
                const surface = window.get_surface();
                const check = () => {
                    if (opened || !(surface.state & Gdk.ToplevelState.FOCUSED))
                        return;
                    opened = true;
                    GLib.timeout_add(GLib.PRIORITY_DEFAULT, 500, () => {
                        openLink(url);
                        return GLib.SOURCE_REMOVE;
                    });
                };
                surface.connect('notify::state', check);
                check();
            });
        }
    }
    window.present();
});
app.run([]);
