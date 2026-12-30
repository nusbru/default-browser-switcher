let failures = 0;
let count = 0;

export function test(name, fn) {
    count++;
    try {
        fn();
        print(`ok - ${name}`);
    } catch (e) {
        failures++;
        print(`FAIL - ${name}\n  ${e.message}`);
    }
}

export function equal(actual, expected) {
    const [a, b] = [actual, expected].map(v => JSON.stringify(v));
    if (a !== b)
        throw new Error(`expected ${b}\n  received ${a}`);
}

export function summary() {
    print(`${count - failures}/${count} passed`);
    return failures ? 1 : 0;
}
