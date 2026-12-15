import {
    legacyToRecords,
    legacyListToRecords,
    settleSharesUpdate,
    settledUids,
    isActiveTransaction,
} from "../legacyTransactions";
import { balancesForUser, netBalances, totalShare, validateRecord } from "../balances";

const tx = (id, data) => ({
    id,
    data: { status: "pending", groupId: "g1", ...data },
});

describe("legacyToRecords", () => {
    test("an equal split with one payer, amount stored as a string", () => {
        const [record, ...rest] = legacyToRecords(tx("t1", { amount: "100", paidBy: "a", involved: ["a", "b", "c"] }));
        expect(rest).toEqual([]);
        expect(record).toMatchObject({
            id: "t1",
            type: "expense",
            totalMinor: 10000,
            paidBy: { a: 10000 },
            owedBy: { a: 3334, b: 3333, c: 3333 },
        });
        expect(validateRecord(record)).toEqual([]);
    });

    test("a settled transaction adds a payment from every non-payer", () => {
        const records = legacyToRecords(tx("t1", { amount: 90, paidBy: "a", involved: ["a", "b", "c"], status: "settled" }));
        expect(records.filter((r) => r.type === "payment")).toEqual([
            expect.objectContaining({ paidBy: { b: 3000 }, owedBy: { a: 3000 } }),
            expect.objectContaining({ paidBy: { c: 3000 }, owedBy: { a: 3000 } }),
        ]);
        expect(netBalances(records)).toEqual({ a: 0, b: 0, c: 0 });
    });

    test("settledShares settles only those people", () => {
        const records = legacyToRecords(tx("t1", { amount: 90, paidBy: "a", involved: ["a", "b", "c"], settledShares: ["b"] }));
        expect(balancesForUser(records, "a").perPerson).toEqual({ c: 3000 });
    });

    test("a deleted transaction counts for nothing", () => {
        const records = legacyToRecords(tx("t1", { amount: 90, paidBy: "a", involved: ["a", "b"], deleted: true }));
        expect(netBalances(records)).toEqual({});
        expect(isActiveTransaction(tx("t1", { deleted: true }))).toBe(false);
        expect(isActiveTransaction(tx("t2", {}))).toBe(true);
    });

    test("broken transactions are skipped instead of breaking every balance", () => {
        expect(legacyToRecords(tx("t1", { amount: "abc", paidBy: "a", involved: ["a"] }))).toEqual([]);
        expect(legacyToRecords(tx("t1", { amount: 10, paidBy: "a", involved: [] }))).toEqual([]);
        expect(legacyToRecords(null)).toEqual([]);
    });

    test("payer outside the split is owed the whole amount", () => {
        const records = legacyToRecords(tx("t1", { amount: 50, paidBy: "a", involved: ["b", "c"] }));
        expect(balancesForUser(records, "a").youAreOwed).toBe(5000);
    });
});

describe("the old home card bugs, checked by hand", () => {
    // Asha paid ₹300 for herself, Bilal and Chen. Bilal paid ₹100 for himself and Asha,
    // and that one is already settled.
    const transactions = [
        tx("t1", { amount: 300, paidBy: "asha", involved: ["asha", "bilal", "chen"] }),
        tx("t2", { amount: 100, paidBy: "bilal", involved: ["asha", "bilal"], status: "settled" }),
    ];

    test("settled transactions no longer count as owed, and the payer is owed both shares", () => {
        expect(balancesForUser(legacyListToRecords(transactions), "asha")).toEqual({
            youOwe: 0,
            youAreOwed: 20000,
            net: 20000,
            perPerson: { bilal: 10000, chen: 10000 },
        });
    });
});

describe("settleSharesUpdate", () => {
    const data = { amount: 90, paidBy: "a", involved: ["a", "b", "c"], status: "pending" };

    test("marks one share and keeps the transaction pending", () => {
        expect(settleSharesUpdate(data, ["b"])).toEqual({ settledShares: ["b"], status: "pending" });
    });

    test("marking the last share settles the transaction", () => {
        expect(settleSharesUpdate({ ...data, settledShares: ["b"] }, ["c"])).toEqual({ settledShares: ["b", "c"], status: "settled" });
    });

    test("ignores the payer and people outside the split", () => {
        expect(settleSharesUpdate(data, ["a", "z"])).toEqual({ settledShares: [], status: "pending" });
    });

    test("an old fully settled transaction counts everyone as paid", () => {
        expect(settledUids({ ...data, status: "settled" })).toEqual(["b", "c"]);
    });
});

describe("the figures in docs/SMOKE_TEST.md", () => {
    // Account ids chosen so A sorts first and gets the extra paisa.
    const dinner = tx("dinner", { amount: 300, paidBy: "A", involved: ["A", "B", "C"] });
    const cab = tx("cab", { amount: 100, paidBy: "B", involved: ["A", "B"] });
    const snacks = tx("snacks", { amount: 100, paidBy: "A", involved: ["A", "B", "C"] });

    test("section 4: balances by hand", () => {
        const records = legacyListToRecords([dinner, cab, snacks]);
        expect(balancesForUser(records, "A")).toMatchObject({ youOwe: 0, youAreOwed: 21666, perPerson: { B: 8333, C: 13333 } });
        expect(balancesForUser(records, "B")).toMatchObject({ youOwe: 8333, youAreOwed: 0 });
        expect(balancesForUser(records, "C")).toMatchObject({ youOwe: 13333, youAreOwed: 0 });
        expect(totalShare(records, "A")).toBe(18334);
        expect(totalShare(records, "B")).toBe(18333);
        expect(totalShare(records, "C")).toBe(13333);
    });

    test("section 5: B pays back their dinner share", () => {
        const paid = { ...dinner, data: { ...dinner.data, ...settleSharesUpdate(dinner.data, ["B"]) } };
        const records = legacyListToRecords([paid, cab, snacks]);
        expect(balancesForUser(records, "A").perPerson).toEqual({ B: -1667, C: 13333 });
    });
});
