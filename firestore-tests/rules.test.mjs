// Tests for ../firestore.rules against the local Firestore emulator.
// Run with: cd firestore-tests && npm install && npm test
// The project id starts with "demo-", so nothing can reach a real project.

import { readFileSync } from "node:fs";
import { after, before, beforeEach, describe, test } from "node:test";
import {
    assertFails,
    assertSucceeds,
    initializeTestEnvironment,
} from "@firebase/rules-unit-testing";
import {
    addDoc,
    collection,
    deleteDoc,
    doc,
    getDoc,
    getDocs,
    query,
    serverTimestamp,
    setDoc,
    updateDoc,
    where,
} from "firebase/firestore";

let env;

before(async () => {
    env = await initializeTestEnvironment({
        projectId: "demo-fintracker",
        firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8") },
    });
});

after(async () => {
    await env.cleanup();
});

// asha, bilal and chen are in group g1; dev is not.
beforeEach(async () => {
    await env.clearFirestore();
    await env.withSecurityRulesDisabled(async (ctx) => {
        const db = ctx.firestore();
        await setDoc(doc(db, "groups/g1"), { title: "Goa", members: ["asha", "bilal", "chen"], days: 3 });
        await setDoc(doc(db, "transactions/t1"), {
            title: "Dinner", amount: 900, paidBy: "asha", involved: ["asha", "bilal", "chen"],
            groupId: "g1", groupTitle: "Goa", status: "pending",
        });
        await setDoc(doc(db, "users/legacy-asha"), { name: "ASHA", email: "asha@example.com", userId: "asha" });
        await setDoc(doc(db, "posts/p1"), { groupId: "public", authorId: "bilal", message: "hi" });
        await setDoc(doc(db, "expenses/e1"), {
            type: "expense", groupId: "g1", totalMinor: 9000, paidBy: { asha: 9000 },
            owedBy: { asha: 3000, bilal: 3000, chen: 3000 }, participantIds: ["asha", "bilal", "chen"],
            createdBy: "asha", deleted: false,
        });
    });
});

const as = (uid) => env.authenticatedContext(uid).firestore();
const anon = () => env.unauthenticatedContext().firestore();

describe("users", () => {
    test("signed-in users can read profiles; signed-out users can't", async () => {
        await assertSucceeds(getDoc(doc(as("dev"), "users/legacy-asha")));
        await assertFails(getDoc(doc(anon(), "users/legacy-asha")));
    });

    test("you can create users/{your uid} and nobody else's", async () => {
        await assertSucceeds(setDoc(doc(as("dev"), "users/dev"), { name: "DEV", email: "d@example.com", userId: "dev" }));
        await assertFails(setDoc(doc(as("dev"), "users/chen"), { name: "X", email: "x@example.com", userId: "chen" }));
        await assertFails(setDoc(doc(as("dev"), "users/dev2"), { name: "X", email: "x@example.com", userId: "chen" }));
    });

    test("copying an old profile to users/{uid} works; the old one can't be deleted", async () => {
        await assertSucceeds(setDoc(doc(as("asha"), "users/asha"), {
            name: "ASHA", email: "asha@example.com", userId: "asha", legacyDocId: "legacy-asha", createdAt: serverTimestamp(),
        }));
        await assertFails(deleteDoc(doc(as("asha"), "users/legacy-asha")));
    });

    test("only the owner can edit a profile", async () => {
        await assertSucceeds(updateDoc(doc(as("asha"), "users/legacy-asha"), { name: "ASHA K" }));
        await assertFails(updateDoc(doc(as("bilal"), "users/legacy-asha"), { name: "HACKED" }));
        await assertFails(updateDoc(doc(as("asha"), "users/legacy-asha"), { userId: "bilal" }));
    });
});

describe("groups", () => {
    test("only members can read a group", async () => {
        await assertSucceeds(getDoc(doc(as("bilal"), "groups/g1")));
        await assertFails(getDoc(doc(as("dev"), "groups/g1")));
    });

    test("the app's group query works for members", async () => {
        await assertSucceeds(getDocs(query(collection(as("chen"), "groups"), where("members", "array-contains", "chen"))));
    });

    test("you can only create a group that includes you", async () => {
        await assertSucceeds(addDoc(collection(as("dev"), "groups"), { title: "Flat", members: ["dev", "asha"], days: 1 }));
        await assertFails(addDoc(collection(as("dev"), "groups"), { title: "Flat", members: ["asha"], days: 1 }));
    });

    test("groups can't be deleted", async () => {
        await assertFails(deleteDoc(doc(as("asha"), "groups/g1")));
    });
});

describe("old transactions", () => {
    test("participants can read; others can't", async () => {
        await assertSucceeds(getDoc(doc(as("chen"), "transactions/t1")));
        await assertFails(getDoc(doc(as("dev"), "transactions/t1")));
    });

    test("the app's queries work", async () => {
        await assertSucceeds(getDocs(query(collection(as("bilal"), "transactions"), where("involved", "array-contains", "bilal"))));
        await assertSucceeds(getDocs(query(
            collection(as("bilal"), "transactions"),
            where("involved", "array-contains", "bilal"),
            where("groupId", "==", "g1"),
        )));
    });

    test("members can add a transaction to their group", async () => {
        const tx = {
            title: "Cab", amount: 300, paidBy: "bilal", involved: ["asha", "bilal"], groupId: "g1",
            groupTitle: "Goa", status: "pending", day: 1, desc: "", datetime: new Date().toISOString(),
        };
        await assertSucceeds(addDoc(collection(as("bilal"), "transactions"), tx));
        // Not a member of the group.
        await assertFails(addDoc(collection(as("dev"), "transactions"), { ...tx, paidBy: "dev", involved: ["dev", "asha"] }));
        // Someone outside the group in the split.
        await assertFails(addDoc(collection(as("bilal"), "transactions"), { ...tx, involved: ["bilal", "dev"] }));
        // Already settled on creation.
        await assertFails(addDoc(collection(as("bilal"), "transactions"), { ...tx, status: "settled" }));
    });

    test("only the payer can mark shares paid", async () => {
        await assertFails(updateDoc(doc(as("bilal"), "transactions/t1"), { status: "settled" }));
        await assertFails(updateDoc(doc(as("bilal"), "transactions/t1"), { settledShares: ["bilal"] }));
        await assertSucceeds(updateDoc(doc(as("asha"), "transactions/t1"), { settledShares: ["bilal"], status: "pending" }));
        await assertSucceeds(updateDoc(doc(as("asha"), "transactions/t1"), { settledShares: ["bilal", "chen"], status: "settled" }));
    });

    test("the old whole-transaction settle still works for the payer", async () => {
        await assertSucceeds(setDoc(doc(as("asha"), "transactions/t1"), { status: "settled" }, { merge: true }));
    });

    test("settledShares can only name people in the split", async () => {
        await assertFails(updateDoc(doc(as("asha"), "transactions/t1"), { settledShares: ["dev"] }));
    });

    test("amount, payer and split can't be rewritten", async () => {
        await assertFails(updateDoc(doc(as("asha"), "transactions/t1"), { amount: 1 }));
        await assertFails(updateDoc(doc(as("asha"), "transactions/t1"), { paidBy: "bilal" }));
        await assertFails(updateDoc(doc(as("asha"), "transactions/t1"), { involved: ["asha"] }));
    });

    test("participants can remove (soft delete); others can't; nobody can erase", async () => {
        await assertFails(updateDoc(doc(as("dev"), "transactions/t1"), { deleted: true, deletedBy: "dev", deletedAt: serverTimestamp() }));
        await assertFails(updateDoc(doc(as("chen"), "transactions/t1"), { deleted: true, deletedBy: "asha", deletedAt: serverTimestamp() }));
        await assertSucceeds(updateDoc(doc(as("chen"), "transactions/t1"), { deleted: true, deletedBy: "chen", deletedAt: serverTimestamp() }));
        await assertFails(deleteDoc(doc(as("asha"), "transactions/t1")));
    });
});

describe("new expense records", () => {
    const record = {
        type: "expense", groupId: "g1", totalMinor: 6000, paidBy: { bilal: 6000 },
        owedBy: { bilal: 3000, chen: 3000 }, participantIds: ["bilal", "chen"], createdBy: "bilal", deleted: false,
    };

    test("participants can read; others can't", async () => {
        await assertSucceeds(getDoc(doc(as("chen"), "expenses/e1")));
        await assertFails(getDoc(doc(as("dev"), "expenses/e1")));
    });

    test("a participant in the group can create one", async () => {
        await assertSucceeds(setDoc(doc(as("bilal"), "expenses/e2"), record));
        await assertFails(setDoc(doc(as("asha"), "expenses/e3"), { ...record, createdBy: "asha" }));
        await assertFails(setDoc(doc(as("bilal"), "expenses/e4"), { ...record, totalMinor: 60.5 }));
        await assertFails(setDoc(doc(as("bilal"), "expenses/e5"), { ...record, participantIds: ["bilal"] }));
    });

    test("only participants can edit; nobody can erase", async () => {
        await assertSucceeds(updateDoc(doc(as("chen"), "expenses/e1"), { description: "Dinner", deleted: true }));
        await assertFails(updateDoc(doc(as("dev"), "expenses/e1"), { description: "x" }));
        await assertFails(updateDoc(doc(as("chen"), "expenses/e1"), { createdBy: "chen" }));
        await assertFails(deleteDoc(doc(as("asha"), "expenses/e1")));
    });
});

describe("community posts", () => {
    test("signed-in users can read posts", async () => {
        await assertSucceeds(getDocs(query(collection(as("dev"), "posts"), where("groupId", "in", ["g1", "public"]))));
    });

    test("you post as yourself, to Public or your own group", async () => {
        await assertSucceeds(addDoc(collection(as("dev"), "posts"), { groupId: "public", authorId: "dev", message: "hello" }));
        await assertSucceeds(addDoc(collection(as("asha"), "posts"), { groupId: "g1", authorId: "asha", message: "hello" }));
        await assertFails(addDoc(collection(as("dev"), "posts"), { groupId: "g1", authorId: "dev", message: "hello" }));
        await assertFails(addDoc(collection(as("dev"), "posts"), { groupId: "public", authorId: "asha", message: "hello" }));
    });

    test("only the author can delete a post", async () => {
        await assertFails(deleteDoc(doc(as("dev"), "posts/p1")));
        await assertSucceeds(deleteDoc(doc(as("bilal"), "posts/p1")));
    });
});

describe("everything else", () => {
    test("unknown collections are denied", async () => {
        await assertFails(setDoc(doc(as("asha"), "anything/x"), { a: 1 }));
    });
});
