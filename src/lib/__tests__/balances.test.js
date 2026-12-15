import {
    allocate,
    splitEqual,
    splitExact,
    splitPercent,
    splitShares,
    validateRecord,
    netBalances,
    pairwiseDebts,
    balancesForUser,
    totalShare,
} from "../balances";
import { sumMap } from "../money";

const expense = (id, paidBy, owedBy, extra = {}) => ({
    id,
    type: "expense",
    totalMinor: sumMap(paidBy),
    paidBy,
    owedBy,
    ...extra,
});
const payment = (id, from, to, amount) => ({
    id,
    type: "payment",
    totalMinor: amount,
    paidBy: { [from]: amount },
    owedBy: { [to]: amount },
});

const sumOf = (map) => Object.values(map).reduce((s, v) => s + v, 0);

describe("splitting", () => {
    test("₹100 three ways is 3334 + 3333 + 3333, extra paisa to the first uid", () => {
        expect(splitEqual(10000, ["chen", "asha", "bilal"])).toEqual({ asha: 3334, bilal: 3333, chen: 3333 });
    });

    test("the order of uids passed in does not change the result", () => {
        expect(splitEqual(10001, ["c", "b", "a"])).toEqual(splitEqual(10001, ["a", "b", "c"]));
    });

    test("duplicate uids count once", () => {
        expect(splitEqual(900, ["a", "a", "b", "c"])).toEqual({ a: 300, b: 300, c: 300 });
    });

    test("equal splits always add up to the total", () => {
        for (let total = 0; total < 2000; total += 7) {
            for (let n = 1; n <= 9; n++) {
                const uids = Array.from({ length: n }, (_, i) => `u${i}`);
                expect(sumOf(splitEqual(total, uids))).toBe(total);
            }
        }
    });

    test("largest remainder goes first, then ties by uid", () => {
        // 1000 by weights 1:2 gives 333.33 and 666.67, so b gets the leftover paisa.
        expect(allocate(1000, { a: 1, b: 2 })).toEqual({ a: 333, b: 667 });
    });

    test("exact split must add up", () => {
        expect(splitExact(1000, { a: 600, b: 400 })).toEqual({ a: 600, b: 400 });
        expect(() => splitExact(1000, { a: 600, b: 300 })).toThrow(/add up/);
        expect(() => splitExact(1000, { a: 600.5, b: 399.5 })).toThrow();
    });

    test("percent split must add up to 100", () => {
        expect(splitPercent(10000, { a: 50, b: 25, c: 25 })).toEqual({ a: 5000, b: 2500, c: 2500 });
        expect(sumOf(splitPercent(10000, { a: 33.33, b: 33.33, c: 33.34 }))).toBe(10000);
        expect(() => splitPercent(10000, { a: 50, b: 40 })).toThrow(/100/);
    });

    test("shares split: a couple with 2 shares pays twice as much", () => {
        expect(splitShares(9000, { couple: 2, single: 1 })).toEqual({ couple: 6000, single: 3000 });
        expect(() => splitShares(9000, { a: 1.5 })).toThrow();
    });

    test("rejects nobody or negative totals", () => {
        expect(() => splitEqual(100, [])).toThrow();
        expect(() => allocate(-1, { a: 1 })).toThrow();
        expect(() => allocate(100, { a: 0 })).toThrow();
    });
});

describe("validateRecord", () => {
    test("accepts a balanced record", () => {
        expect(validateRecord(expense("e", { a: 900 }, { a: 300, b: 300, c: 300 }))).toEqual([]);
    });

    test("flags paidBy and owedBy that do not match the total", () => {
        const bad = { id: "x", totalMinor: 900, paidBy: { a: 900 }, owedBy: { a: 300, b: 300 } };
        expect(validateRecord(bad).join()).toMatch(/owedBy adds up to 600/);
    });

    test("flags fractions of a paisa", () => {
        const bad = { id: "x", totalMinor: 100, paidBy: { a: 100 }, owedBy: { a: 33.3, b: 66.7 } };
        expect(validateRecord(bad).length).toBeGreaterThan(0);
    });
});

describe("net balances", () => {
    const records = [
        expense("dinner", { asha: 90000 }, splitEqual(90000, ["asha", "bilal", "chen"])),
        expense("cab", { bilal: 30000, chen: 10000 }, splitEqual(40000, ["asha", "bilal", "chen", "dev"])),
        payment("p1", "chen", "asha", 10000),
    ];

    test("paid minus owed, and nets add up to zero", () => {
        const net = netBalances(records);
        expect(net).toEqual({
            asha: 90000 - 30000 - 10000 - 10000,
            bilal: 30000 - 30000 - 10000,
            chen: 10000 - 30000 - 10000 + 10000,
            dev: -10000,
        });
        expect(sumOf(net)).toBe(0);
    });

    test("deleted records are ignored", () => {
        const withDeleted = [...records, { ...expense("gone", { dev: 5000 }, { asha: 5000 }), deleted: true }];
        expect(netBalances(withDeleted)).toEqual(netBalances(records));
    });

    test("an invalid record throws instead of giving wrong numbers", () => {
        expect(() => netBalances([{ id: "bad", totalMinor: 100, paidBy: { a: 100 }, owedBy: { b: 50 } }])).toThrow(/bad/);
    });
});

describe("pairwise debts", () => {
    test("one payer, equal split", () => {
        const records = [expense("e", { asha: 30000 }, { asha: 10000, bilal: 10000, chen: 10000 })];
        expect(pairwiseDebts(records)).toEqual([
            { from: "bilal", to: "asha", amount: 10000 },
            { from: "chen", to: "asha", amount: 10000 },
        ]);
    });

    test("opposite debts between the same two people cancel", () => {
        const records = [
            expense("e1", { asha: 20000 }, { asha: 10000, bilal: 10000 }),
            expense("e2", { bilal: 6000 }, { asha: 3000, bilal: 3000 }),
        ];
        expect(pairwiseDebts(records)).toEqual([{ from: "bilal", to: "asha", amount: 7000 }]);
    });

    test("with several payers you owe each in proportion to what they covered", () => {
        // Dev owes 10000; bilal paid 3/4 of the cab and chen 1/4.
        const records = [expense("cab", { bilal: 30000, chen: 10000 }, { asha: 10000, bilal: 10000, chen: 10000, dev: 10000 })];
        const debts = pairwiseDebts(records);
        expect(debts).toContainEqual({ from: "dev", to: "bilal", amount: 7500 });
        expect(debts).toContainEqual({ from: "dev", to: "chen", amount: 2500 });
        expect(debts).toContainEqual({ from: "asha", to: "bilal", amount: 7500 });
        expect(debts).toContainEqual({ from: "chen", to: "bilal", amount: 7500 - 2500 });
    });

    test("a full payment clears the debt", () => {
        const records = [
            expense("e", { asha: 30000 }, { asha: 10000, bilal: 10000, chen: 10000 }),
            payment("p", "bilal", "asha", 10000),
        ];
        expect(pairwiseDebts(records)).toEqual([{ from: "chen", to: "asha", amount: 10000 }]);
    });

    test("pairwise debts agree with net balances", () => {
        const records = [
            expense("a", { asha: 12345 }, splitEqual(12345, ["asha", "bilal", "chen"])),
            expense("b", { bilal: 777, chen: 1000 }, splitEqual(1777, ["asha", "bilal", "chen", "dev"])),
            payment("p", "dev", "chen", 100),
        ];
        const fromPairs = {};
        for (const { from, to, amount } of pairwiseDebts(records)) {
            fromPairs[from] = (fromPairs[from] || 0) - amount;
            fromPairs[to] = (fromPairs[to] || 0) + amount;
        }
        const net = netBalances(records);
        for (const uid of Object.keys(net)) expect(fromPairs[uid] || 0).toBe(net[uid]);
    });
});

describe("balancesForUser", () => {
    test("hand calculation: asha paid ₹900 for three, bilal paid ₹300 for two", () => {
        const records = [
            expense("e1", { asha: 90000 }, splitEqual(90000, ["asha", "bilal", "chen"])),
            expense("e2", { bilal: 30000 }, splitEqual(30000, ["asha", "bilal"])),
        ];
        // Bilal owes asha 300 - 150 = 150; chen owes asha 300.
        expect(balancesForUser(records, "asha")).toEqual({
            youOwe: 0,
            youAreOwed: 45000,
            net: 45000,
            perPerson: { bilal: 15000, chen: 30000 },
        });
        expect(balancesForUser(records, "bilal")).toEqual({
            youOwe: 15000,
            youAreOwed: 0,
            net: -15000,
            perPerson: { asha: -15000 },
        });
    });

    test("when you paid, you are owed every other person's share, not one share", () => {
        const records = [expense("e", { asha: 40000 }, splitEqual(40000, ["asha", "bilal", "chen", "dev"]))];
        expect(balancesForUser(records, "asha").youAreOwed).toBe(30000);
    });

    test("totalShare counts your share of expenses but not payments", () => {
        const records = [
            expense("e", { asha: 10000 }, splitEqual(10000, ["asha", "bilal", "chen"])),
            payment("p", "bilal", "asha", 3333),
        ];
        expect(totalShare(records, "asha")).toBe(3334);
        expect(totalShare(records, "bilal")).toBe(3333);
    });
});
