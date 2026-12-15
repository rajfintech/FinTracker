import { toPaise, fromPaise, formatINR, sumMap } from "../money";

describe("toPaise", () => {
    test.each([
        [100, 10000],
        ["100", 10000],
        ["1,234.50", 123450],
        [33.33, 3333],
        [0.1 + 0.2, 30],
        ["0.005", 1],
        ["0.004", 0],
        [1.005, 101],
        ["-12.5", -1250],
        [".5", 50],
        ["7.", 700],
        [0, 0],
        ["-0", 0],
    ])("%p is %p paise", (input, expected) => {
        expect(toPaise(input)).toBe(expected);
    });

    test.each([["abc"], [""], ["."], [NaN], [Infinity], [null], [undefined], [{}]])(
        "rejects %p",
        (input) => {
            expect(() => toPaise(input)).toThrow();
        }
    );
});

test("fromPaise turns paise back into rupees", () => {
    expect(fromPaise(3334)).toBe(33.34);
    expect(() => fromPaise(1.5)).toThrow();
});

test("formatINR uses Indian grouping and two decimals", () => {
    expect(formatINR(12345678)).toBe("₹1,23,456.78");
    expect(formatINR(3334)).toBe("₹33.34");
    expect(formatINR(0)).toBe("₹0.00");
});

test("sumMap adds paise and rejects fractions", () => {
    expect(sumMap({ a: 1, b: 2 })).toBe(3);
    expect(sumMap({})).toBe(0);
    expect(() => sumMap({ a: 0.5 })).toThrow();
});
