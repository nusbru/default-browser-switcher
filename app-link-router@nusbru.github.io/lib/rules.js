import GLib from 'gi://GLib';

const TYPES = {
    'enabled': 'b',
    'name': 's',
    'desktop-id': 's',
    'wm-class': 's',
    'pattern': 's',
    'extra-args': 'as',
    'command': 'as',
};

/** Convert a plain rule or target into the contents of an a{sv}. */
export function toVardict(object) {
    const dict = {};
    for (const [key, value] of Object.entries(object)) {
        if (key === 'target')
            dict.target = new GLib.Variant('a{sv}', toVardict(value));
        else if (key in TYPES && value !== undefined && value !== null)
            dict[key] = new GLib.Variant(TYPES[key], value);
    }
    return dict;
}

export function isValidTarget(target) {
    return Boolean(target?.['desktop-id'] || target?.command?.length);
}

export function readRules(settings) {
    return settings.get_value('rules').recursiveUnpack();
}

export function writeRules(settings, rules) {
    settings.set_value('rules', new GLib.Variant('aa{sv}', rules.map(toVardict)));
}

export function readFallback(settings) {
    return settings.get_value('fallback').recursiveUnpack();
}

export function writeFallback(settings, target) {
    settings.set_value('fallback', new GLib.Variant('a{sv}', toVardict(target)));
}
