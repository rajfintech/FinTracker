// Reads the old `transactions` collection through the balance engine.
//
// An old transaction looks like
//   { amount, paidBy, involved: [uid], status: "pending" | "settled",
//     settledShares?: [uid], deleted?: boolean, ... }
// It has one payer and an equal split among `involved`. Settling is stored
// either as status "settled" (everyone has paid their share) or, from Phase 0
// on, as `settledShares`, the people whose share the payer marked as paid.
//
// Nothing here writes to Firestore; it only turns old documents into
// expense records (plus payment records for settled shares) in memory.

import { toPaise } from "./money";
import { splitEqual } from "./balances";

export function isActiveTransaction(tx) {
    return Boolean(tx && tx.data && tx.data.deleted !== true);
}

/** The people who owe the payer something on this transaction. */
export function owersOf(data) {
    const involved = Array.from(new Set(data.involved || []));
    return involved.filter((uid) => uid !== data.paidBy);
}

/** Uids whose share is settled. A whole-transaction "settled" covers everyone. */
export function settledUids(data) {
    if (data.status === "settled") return owersOf(data);
    const settled = new Set(data.settledShares || []);
    return owersOf(data).filter((uid) => settled.has(uid));
}

/** Each person's share in paise: { uid: paise }. */
export function sharesOf(data) {
    const involved = Array.from(new Set(data.involved || []));
    if (involved.length === 0) return {};
    return splitEqual(toPaise(data.amount), involved);
}

/**
 * Turns one old transaction ({ id, data }) into expense records. Bad or
 * empty transactions give an empty list instead of breaking every balance.
 */
export function legacyToRecords(tx) {
    if (!tx || !tx.data) return [];
    const data = tx.data;
    let totalMinor;
    try {
        totalMinor = toPaise(data.amount);
    } catch (e) {
        return [];
    }
    const involved = Array.from(new Set(data.involved || []));
    if (totalMinor <= 0 || involved.length === 0 || !data.paidBy) return [];

    const deleted = data.deleted === true;
    const owedBy = splitEqual(totalMinor, involved);
    const records = [{
        id: tx.id,
        type: "expense",
        groupId: data.groupId || null,
        totalMinor,
        paidBy: { [data.paidBy]: totalMinor },
        owedBy,
        deleted,
    }];

    for (const uid of settledUids(data)) {
        const share = owedBy[uid] || 0;
        if (share === 0) continue;
        records.push({
            id: `${tx.id}:settled:${uid}`,
            type: "payment",
            groupId: data.groupId || null,
            totalMinor: share,
            paidBy: { [uid]: share },
            owedBy: { [data.paidBy]: share },
            deleted,
        });
    }
    return records;
}

export function legacyListToRecords(transactions) {
    return (transactions || []).flatMap(legacyToRecords);
}

/**
 * The fields to write when the payer marks some people's shares as paid.
 * Returns { settledShares, status }; status becomes "settled" once every
 * share is paid.
 */
export function settleSharesUpdate(data, uids) {
    const owers = owersOf(data);
    const settled = new Set(settledUids(data));
    (uids || []).forEach((uid) => {
        if (owers.includes(uid)) settled.add(uid);
    });
    const settledShares = owers.filter((uid) => settled.has(uid));
    const status = settledShares.length === owers.length ? "settled" : "pending";
    return { settledShares, status };
}
