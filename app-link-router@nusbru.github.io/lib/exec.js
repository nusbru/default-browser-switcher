import GLib from 'gi://GLib';

/** Only http(s) URLs with a host and no control characters are routed. */
export function isRoutableUrl(url) {
    // eslint-disable-next-line no-control-regex
    return typeof url === 'string' && /^https?:\/\/[^/\s\x00-\x1f\x7f][^\x00-\x1f\x7f]*$/i.test(url);
}

/** Split user input into argv without involving a shell. Throws if malformed. */
export function parseArgs(text) {
    if (!text.trim())
        return [];
    return GLib.shell_parse_argv(text)[1];
}

/** Inverse of parseArgs(), quoting only what needs it. */
export function formatArgs(args) {
    return (args ?? [])
        .map(arg => /^[\w@%+=:,./{}-]+$/.test(arg) ? arg : GLib.shell_quote(arg))
        .join(' ');
}

/**
 * Expand a desktop entry Exec line, placing extraArgs before the URL.
 * Handles Flatpak's "@@u %u @@" file-forwarding markers.
 */
export function buildDesktopArgv(exec, extraArgs, url) {
    const tokens = GLib.shell_parse_argv(exec)[1];
    let insertAt = tokens.findIndex(t => /^@@u?$/.test(t) || /^%[uUfF]$/.test(t));
    if (insertAt === -1)
        insertAt = tokens.length;
    else if (tokens[insertAt - 1] === '--')
        insertAt--;
    tokens.splice(insertAt, 0, ...extraArgs.map(arg => arg.replaceAll('%', '%%')));

    let hasUrl = false;
    const argv = [];
    for (const token of tokens) {
        if (/^%[a-zA-Z]$/.test(token) && !/^%[uUfF]$/.test(token))
            continue; // %i, %c, %k and deprecated codes
        argv.push(token.replace(/%([a-zA-Z%])/g, (_match, code) => {
            if (code === '%')
                return '%';
            if (!'uUfF'.includes(code))
                return '';
            hasUrl = true;
            return url;
        }));
    }
    if (!hasUrl)
        argv.push(url);
    return argv;
}

/** Custom command: "{url}" marks the URL position, otherwise it goes last. */
export function buildCommandArgv(command, url) {
    if (command.some(arg => arg.includes('{url}')))
        return command.map(arg => arg.replaceAll('{url}', () => url));
    return [...command, url];
}
