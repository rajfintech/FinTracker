// Writes to the old `transactions` collection.
//
// Nothing is ever removed: "delete" only sets `deleted: true`, so the record
// can be restored and the Phase 1 migration still sees it.

import firebase from "firebase/app";
import { db } from "../utils/firebase";
import { settleSharesUpdate } from "../lib/legacyTransactions";

export function softDeleteTransaction(id, uid) {
    return db.collection("transactions").doc(id).update({
        deleted: true,
        deletedBy: uid,
        deletedAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
}

/** The payer marks some people's shares as paid. */
export function settleShares(transaction, uids) {
    const update = settleSharesUpdate(transaction.data, uids);
    return db.collection("transactions").doc(transaction.id).update(update);
}
