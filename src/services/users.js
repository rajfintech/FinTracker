// User profiles.
//
// New profiles live at users/{uid}, so a profile is one document read with
// no query. Older profiles were written with auto-generated ids and a
// `userId` field. Those old documents are never changed or deleted: every
// read here tries users/{uid} first and falls back to the old documents.
//
// When someone signs in and only an old profile exists, ensureUserDoc copies
// it to users/{uid} (a new document; the old one stays as it is).

import firebase from "firebase/app";
import { db } from "../utils/firebase";

// The v8 SDK allows at most 10 values in an `in` query.
export const IN_QUERY_LIMIT = 10;

export function chunk(list, size = IN_QUERY_LIMIT) {
    const out = [];
    for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
}

function profileFrom(doc) {
    const data = doc.data() || {};
    // users/{uid} docs keep userId too, so both shapes read the same way.
    return { ...data, userId: data.userId || doc.id };
}

/** One profile by uid, or null. */
export async function getUserProfile(uid) {
    const snap = await db.collection("users").doc(uid).get();
    if (snap.exists) return profileFrom(snap);
    const legacy = await db.collection("users").where("userId", "==", uid).limit(1).get();
    return legacy.empty ? null : profileFrom(legacy.docs[0]);
}

/**
 * Profiles for many uids, as { uid: profile }. Reads users/{uid} directly,
 * then looks up the rest among old documents in batches of 10.
 */
export async function getUsersByIds(uids) {
    const unique = Array.from(new Set((uids || []).filter(Boolean)));
    const found = {};
    const snaps = await Promise.all(unique.map((uid) => db.collection("users").doc(uid).get()));
    snaps.forEach((snap) => {
        if (snap.exists) found[snap.id] = profileFrom(snap);
    });

    const missing = unique.filter((uid) => !found[uid]);
    const batches = await Promise.all(
        chunk(missing).map((ids) => db.collection("users").where("userId", "in", ids).get())
    );
    batches.forEach((qs) => qs.forEach((doc) => {
        const profile = profileFrom(doc);
        if (!found[profile.userId]) found[profile.userId] = profile;
    }));
    return found;
}

/** Profiles with this email, one per person even if both shapes exist. */
export async function findUsersByEmail(email) {
    const qs = await db.collection("users").where("email", "==", email).get();
    const byUid = {};
    qs.forEach((doc) => {
        const profile = profileFrom(doc);
        if (!byUid[profile.userId] || doc.id === profile.userId) byUid[profile.userId] = profile;
    });
    return Object.values(byUid);
}

/** Writes the profile for a new account at users/{uid}. */
export function createUserDoc(authUser, name) {
    return db.collection("users").doc(authUser.uid).set({
        name,
        email: authUser.email,
        userId: authUser.uid,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
}

/**
 * Makes sure users/{uid} exists for a signed-in user, copying an old
 * profile if there is one. Never edits or deletes the old document.
 */
export async function ensureUserDoc(authUser) {
    if (!authUser) return;
    const ref = db.collection("users").doc(authUser.uid);
    const snap = await ref.get();
    if (snap.exists) return;
    const legacy = await db.collection("users").where("userId", "==", authUser.uid).limit(1).get();
    if (legacy.empty) return; // Nothing to copy; sign-up writes the profile.
    const old = legacy.docs[0];
    const data = old.data();
    await ref.set({
        name: data.name || "",
        email: data.email || authUser.email,
        userId: authUser.uid,
        legacyDocId: old.id,
        createdAt: firebase.firestore.FieldValue.serverTimestamp(),
    });
}

/** A display name that never crashes on a missing profile. */
export function nameOf(users, uid) {
    return (users && users[uid] && users[uid].name) || "Unknown member";
}
