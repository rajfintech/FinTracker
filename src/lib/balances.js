// The balance engine. Pure functions only: it takes expense records and
// returns balances, and never reads Firestore, so every screen shows the
// same numbers and the maths can be unit tested.
//
// An expense record (see the plan's "Target data model"):
//   {
//     id, type: "expense" | "payment",
//     totalMinor,               // whole paise
//     paidBy: { uid: paise },   // who paid how much
//     owedBy: { uid: paise },   // who owes how much
//     deleted: boolean,
//   }
// A payment from Asha to Bilal of ₹500 is
//   { type: "payment", totalMinor: 50000, paidBy: { asha: 50000 }, owedBy: { bilal: 50000 } }

import { assertPaise, isPaise, sumMap } from "./money";

const byUid = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------
// Splitting an amount
// ---------------------------------------------------------------------------

/**
 * Splits totalMinor paise in proportion to weights ({uid: number}) with the
 * largest-remainder method. Leftover paise go to the largest remainders,
 * ties broken by uid, so the result is the same every time and always adds
 * up to the total exactly.
 */
export function allocate(totalMinor, weights) {
    assertPaise(totalMinor);
    if (totalMinor < 0) throw new RangeError("Total must not be negative");
    const uids = Object.keys(weights || {}).sort(byUid);
    for (const uid of uids) {
        const w = weights[uid];
        if (typeof w !== "number" || !Number.isFinite(w) || w < 0) {
            throw new RangeError(`Weight for ${uid} must be a number of 0 or more`);
        }
    }
    const weightSum = uids.reduce((s, uid) => s + weights[uid], 0);
    if (uids.length === 0 || weightSum <= 0) {
        throw new RangeError("At least one person must have a share");
    }

    const result = {};
    const remainders = [];
    let given = 0;
    for (const uid of uids) {
        const exact = (totalMinor * weights[uid]) / weightSum;
        const floor = Math.floor(exact);
        result[uid] = floor;
        given += floor;
        remainders.push({ uid, remainder: exact - floor });
    }
    let left = totalMinor - given;
    remainders.sort((a, b) => b.remainder - a.remainder || byUid(a.uid, b.uid));
    for (let i = 0; left > 0; i = (i + 1) % remainders.length) {
        result[remainders[i].uid] += 1;
        left -= 1;
    }
    return result;
}

/** Equal split among the given uids. ₹100 three ways is 3334 + 3333 + 3333. */
export function splitEqual(totalMinor, uids) {
    const unique = Array.from(new Set(uids || []));
    if (unique.length === 0) throw new RangeError("At least one person must have a share");
    const weights = {};
    unique.forEach((uid) => { weights[uid] = 1; });
    return allocate(totalMinor, weights);
}

/** Exact split: amounts ({uid: paise}) must add up to the total. */
export function splitExact(totalMinor, amounts) {
    assertPaise(totalMinor);
    const result = {};
    Object.keys(amounts || {}).sort(byUid).forEach((uid) => {
        assertPaise(amounts[uid]);
        if (amounts[uid] < 0) throw new RangeError(`Amount for ${uid} must not be negative`);
        result[uid] = amounts[uid];
    });
    const sum = sumMap(result);
    if (sum !== totalMinor) {
        throw new RangeError(`Amounts add up to ${sum} paise, not ${totalMinor}`);
    }
    return result;
}

/** Percent split: percentages ({uid: number}) must add up to 100. */
export function splitPercent(totalMinor, percents) {
    const sum = Object.values(percents || {}).reduce((s, p) => s + p, 0);
    // Allow for float noise such as 33.33 + 33.33 + 33.34.
    if (Math.abs(sum - 100) > 1e-9) {
        throw new RangeError(`Percentages add up to ${sum}, not 100`);
    }
    return allocate(totalMinor, percents);
}

/** Shares split: total × your shares ÷ all shares. */
export function splitShares(totalMinor, shares) {
    for (const [uid, n] of Object.entries(shares || {})) {
        if (!Number.isInteger(n) || n < 0) throw new RangeError(`Shares for ${uid} must be a whole number`);
    }
    return allocate(totalMinor, shares);
}

// ---------------------------------------------------------------------------
// Records
// ---------------------------------------------------------------------------

/**
 * Checks that a record holds the rule sum(paidBy) == sum(owedBy) == totalMinor
 * with whole, non-negative paise. Returns a list of problems (empty when valid).
 */
export function validateRecord(record) {
    const problems = [];
    if (!record || typeof record !== "object") return ["Record is missing"];
    if (!isPaise(record.totalMinor) || record.totalMinor <= 0) {
        problems.push("totalMinor must be a whole number of paise above 0");
    }
    for (const field of ["paidBy", "owedBy"]) {
        const map = record[field];
        if (!map || typeof map !== "object" || Object.keys(map).length === 0) {
            problems.push(`${field} must name at least one person`);
            continue;
        }
        for (const [uid, v] of Object.entries(map)) {
            if (!isPaise(v) || v < 0) problems.push(`${field}.${uid} must be whole paise of 0 or more`);
        }
    }
    if (problems.length === 0) {
        const paid = sumMap(record.paidBy);
        const owed = sumMap(record.owedBy);
        if (paid !== record.totalMinor) problems.push(`paidBy adds up to ${paid}, not ${record.totalMinor}`);
        if (owed !== record.totalMinor) problems.push(`owedBy adds up to ${owed}, not ${record.totalMinor}`);
    }
    return problems;
}

function activeRecords(records) {
    return (records || []).filter((r) => r && !r.deleted);
}

function assertValid(record) {
    const problems = validateRecord(record);
    if (problems.length) {
        throw new RangeError(`Invalid record ${record && record.id}: ${problems.join("; ")}`);
    }
}

// ---------------------------------------------------------------------------
// Net and pairwise balances
// ---------------------------------------------------------------------------

/**
 * Net balance per person: what they paid minus what they owe, over every
 * non-deleted record. Positive means others owe them. The nets always add
 * up to zero.
 */
export function netBalances(records) {
    const net = {};
    for (const record of activeRecords(records)) {
        assertValid(record);
        for (const [uid, v] of Object.entries(record.paidBy)) net[uid] = (net[uid] || 0) + v;
        for (const [uid, v] of Object.entries(record.owedBy)) net[uid] = (net[uid] || 0) - v;
    }
    return net;
}

/**
 * Who owes whom, without simplification. In each record a person owes each
 * payer in proportion to what that payer covered; opposite debts between the
 * same two people cancel. Returns [{ from, to, amount }] with amount > 0,
 * sorted by from, then to.
 */
export function pairwiseDebts(records) {
    const owes = {}; // owes[from][to] = paise
    const add = (from, to, amount) => {
        if (from === to || amount === 0) return;
        owes[from] = owes[from] || {};
        owes[from][to] = (owes[from][to] || 0) + amount;
    };

    for (const record of activeRecords(records)) {
        assertValid(record);
        const payers = {};
        for (const [uid, v] of Object.entries(record.paidBy)) if (v > 0) payers[uid] = v;
        for (const [ower, owed] of Object.entries(record.owedBy)) {
            if (owed === 0) continue;
            const portions = allocate(owed, payers);
            for (const [payer, amount] of Object.entries(portions)) add(ower, payer, amount);
        }
    }

    const debts = [];
    const people = Object.keys(owes);
    const seen = new Set();
    for (const a of people) {
        for (const b of Object.keys(owes[a])) {
            const key = a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const ab = (owes[a] && owes[a][b]) || 0;
            const ba = (owes[b] && owes[b][a]) || 0;
            if (ab > ba) debts.push({ from: a, to: b, amount: ab - ba });
            else if (ba > ab) debts.push({ from: b, to: a, amount: ba - ab });
        }
    }
    debts.sort((x, y) => byUid(x.from, y.from) || byUid(x.to, y.to));
    return debts;
}

/**
 * One person's view: how much they owe, how much they are owed, and the
 * balance with each other person (positive means that person owes them).
 */
export function balancesForUser(records, uid) {
    const perPerson = {};
    for (const { from, to, amount } of pairwiseDebts(records)) {
        if (to === uid) perPerson[from] = (perPerson[from] || 0) + amount;
        else if (from === uid) perPerson[to] = (perPerson[to] || 0) - amount;
    }
    let youOwe = 0;
    let youAreOwed = 0;
    for (const v of Object.values(perPerson)) {
        if (v > 0) youAreOwed += v;
        else youOwe -= v;
    }
    return { youOwe, youAreOwed, net: youAreOwed - youOwe, perPerson };
}

/** What a person spent: their share of every non-deleted expense (payments excluded). */
export function totalShare(records, uid) {
    return activeRecords(records)
        .filter((r) => r.type !== "payment")
        .reduce((sum, r) => {
            const v = (r.owedBy && r.owedBy[uid]) || 0;
            assertPaise(v);
            return sum + v;
        }, 0);
}
