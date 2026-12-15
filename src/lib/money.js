// Money helpers. All amounts inside the app are whole paise (integers),
// so ₹100.50 is 10050. Convert at the edges: when reading a form or an old
// record, and when showing an amount on screen.

const DECIMAL = /^([+-])?(\d*)(?:\.(\d*))?$/;

/**
 * Turns rupees (a number like 33.5 or a string like "1,234.50") into whole
 * paise. Anything past two decimals is rounded half away from zero, so
 * "0.005" becomes 1 paisa. Throws on anything that is not a finite amount.
 */
export function toPaise(value) {
    if (typeof value === "number") {
        if (!Number.isFinite(value)) throw new TypeError(`Not a finite amount: ${value}`);
        value = String(value);
    }
    if (typeof value !== "string") throw new TypeError(`Not an amount: ${value}`);
    const text = value.trim().replace(/,/g, "");

    // Very large or very small numbers print in exponent form ("1e-7").
    if (/e/i.test(text)) {
        const n = Number(text);
        if (!Number.isFinite(n)) throw new TypeError(`Not a finite amount: ${value}`);
        return roundHalfAwayFromZero(n * 100);
    }

    const match = DECIMAL.exec(text);
    if (!match || (match[2] === "" && (match[3] === undefined || match[3] === ""))) {
        throw new TypeError(`Not an amount: ${value}`);
    }
    const sign = match[1] === "-" ? -1 : 1;
    const whole = match[2] || "0";
    const fraction = (match[3] || "").padEnd(3, "0");
    let paise = Number(whole) * 100 + Number(fraction.slice(0, 2));
    if (Number(fraction[2]) >= 5) paise += 1;
    if (!Number.isSafeInteger(paise)) throw new RangeError(`Amount too large: ${value}`);
    return paise === 0 ? 0 : sign * paise;
}

function roundHalfAwayFromZero(n) {
    const r = Math.round(Math.abs(n));
    return n < 0 ? -r : r;
}

/** Paise to rupees as a number, for inputs that expect rupees. */
export function fromPaise(paise) {
    assertPaise(paise);
    return paise / 100;
}

const formatter = new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

/** Paise to a display string: 123450 becomes "₹1,234.50". */
export function formatINR(paise) {
    assertPaise(paise);
    return formatter.format(paise / 100);
}

export function isPaise(value) {
    return Number.isSafeInteger(value);
}

export function assertPaise(value) {
    if (!isPaise(value)) throw new TypeError(`Expected whole paise, got ${value}`);
}

/** Sums the values of a {key: paise} map. */
export function sumMap(map) {
    return Object.values(map || {}).reduce((total, v) => {
        assertPaise(v);
        return total + v;
    }, 0);
}
