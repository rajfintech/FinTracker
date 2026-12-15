# Smoke-test checklist

Run this by hand before merging any phase, and after any tooling upgrade.
Every step must pass with the result shown. Use test accounts, not real
people's data, and a group made just for the test.

You need three test accounts: **A**, **B** and **C**. Amounts below are in
rupees.

## Before you start

- [ ] `npm test` passes (balance engine and money helpers).
- [ ] `cd firestore-tests && npm install && npm test` passes (security rules,
      run in the local emulator only).
- [ ] `npm start` opens the app with no errors in the browser console.
      On Node 17 or newer, start it with
      `NODE_OPTIONS=--openssl-legacy-provider npm start`.

## 1. Accounts

- [ ] Sign up as a new account C. You land on the home page.
- [ ] Your name shows once in the profile menu (top right).
- [ ] Log out, then log in again as C.
- [ ] "Forgot password" sends a reset email for C.
- [ ] Log in as an older account A (one made before Phase 0). The profile
      menu shows A's name once.

## 2. Groups

- [ ] As A, create a group "Smoke test" with B and C added by email.
- [ ] The group appears on the home page straight away, without reloading.
- [ ] Adding the same email twice shows "User already added".
- [ ] Adding an unknown email shows "Account not found".
- [ ] Open the group's Details. The heading shows "Smoke test".
- [ ] Reload that page. The heading and the add-transaction form still work.
- [ ] If you have two groups with the same name, each Details page shows its
      own transactions.

## 3. Add expenses

- [ ] In the group, as A add "Dinner", amount 300, paid by A, everyone
      ticked.
- [ ] Untick and re-tick a person: the tick boxes update immediately.
- [ ] As A add "Cab", amount 100, paid by B, only A and B ticked.
- [ ] Add "Snacks", amount 100, paid by A, everyone ticked (₹100 split three
      ways).

## 4. Balances (hand calculation)

With the three expenses above:

| Expense | Paid by | Split | A's share | B's share | C's share |
|---|---|---|---|---|---|
| Dinner 300 | A | A, B, C | 100.00 | 100.00 | 100.00 |
| Cab 100 | B | A, B | 50.00 | 50.00 | |
| Snacks 100 | A | A, B, C | 33.34 | 33.33 | 33.33 |

₹100 ÷ 3 doesn't divide evenly, so one person's share is ₹33.34. It goes to
whoever's account id sorts first, which may be B or C instead of A. The
figures below assume A; if it is someone else, move ₹0.01 accordingly.
The three snack shares must always add up to exactly ₹100.00.

So B owes A 100 + 33.33 − 50 = **83.33**, and C owes A 100 + 33.33 =
**133.33**. The same figures are checked automatically in
`src/lib/__tests__/legacyTransactions.test.js`.

- [ ] Home page as A: Total Expenditure **₹183.34**, I owe people
      **₹0.00**, People owe me **₹216.66**.
- [ ] People page as A: B "Owes you" **₹83.33**; C "Owes you" **₹133.33**.
- [ ] Home page as B: Total Expenditure **₹183.33**, I owe people
      **₹83.33**, People owe me **₹0.00**. People page as B: A "You owe"
      **₹83.33**.
- [ ] Home page as C: Total Expenditure **₹133.33**, I owe people
      **₹133.33**. People page as C: A "You owe" **₹133.33**.
- [ ] Open and leave the People page a few times: the numbers don't change.

## 5. Settle up

- [ ] As A, on "Dinner" press the tick button. The dialog lists B and C
      with ₹100.00 each.
- [ ] Mark only B as paid. Status shows "1 of 2 paid". A's People page now
      shows B "You owe" **₹16.67** (B paid back ₹100 for dinner; A still
      owes B ₹50 for the cab, less B's ₹33.33 snack share). C still "Owes
      you" **₹133.33**. A's home card agrees.
- [ ] Mark C as paid. Status shows "settled", and the tick button goes away.
- [ ] As B, the tick button never shows on expenses A paid.

## 6. Remove an expense

- [ ] As B, remove "Cab". A confirmation appears first.
- [ ] After confirming, "Cab" is gone from every list and no longer counts
      in any balance.
- [ ] In the Firebase console, the "Cab" document is still in
      `transactions`, with `deleted: true` and `deletedBy` set to B's uid.

## 7. Transactions page

- [ ] The Transactions page lists every expense you are part of, with
      amounts shown as ₹ with two decimals.
- [ ] Filter by group, then by person: the list narrows correctly.
- [ ] An account with no expenses sees an empty table, not an endless
      spinner.

## 8. Community

- [ ] Write a public post. It appears in the feed.
- [ ] Write a post to the "Smoke test" group. It appears in the feed.
- [ ] Delete your own post. It disappears.

## 9. Security rules (after the rules are deployed)

- [ ] Sign in as an account D that is not in "Smoke test". D can't see the
      group or its expenses.
- [ ] Every step in sections 1 to 8 still works.
