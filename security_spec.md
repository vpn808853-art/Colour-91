# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **User Wallet Integrity (`users/{userId}`)**:
   - A user document can only be created by the owner (`userId == request.auth.uid`) with `balance == 0`, `totalDeposited == 0`, `totalWithdrawn == 0`, and `createdAt == request.time`.
   - Regular users cannot arbitrarily inflate their balance; balance deductions on bets/withdrawals and payout credits must happen via validated atomic transitions, while admins can approve deposits or refund rejected withdrawals.
2. **Bet Integrity (`bets/{betId}`)**:
   - A bet must belong to `request.auth.uid`, start with `status == 'pending'`, `payout == 0`, `totalAmount > 0`, `createdAt == request.time`, and valid `mode` / `selectionType` / `selectionValue`.
   - Once a bet reaches a terminal status (`won` or `lost`), it cannot be modified again by non-admins.
   - Settlement (`pending` -> `won` | `lost`) requires that `/periods/{periodId}` exists for that bet's `periodId`.
3. **Deposit & Withdrawal Integrity (`deposits/{depositId}`, `withdrawals/{withdrawalId}`)**:
   - Users can only create `pending` requests for themselves with valid 12-digit numeric UTR (`^[0-9]{12}$`) or valid UPI ID (`^[a-zA-Z0-9._-]+@[a-zA-Z0-9]+$`).
   - Only `isAdmin()` can transition deposits (`pending` -> `approved` | `rejected`) or withdrawals (`pending` -> `paid` | `rejected`).
4. **PII & Query Isolation**:
   - Users can only read/list their own `users/{userId}`, `bets`, `deposits`, `withdrawals`, and `transactions` documents (`resource.data.userId == request.auth.uid`).
   - `roundOverrides/{mode}` is readable/writable only by `isAdmin()` (or readable by signed-in users? Wait: if round settlement reads `roundOverrides` on the client when timer hits 0, or only admin sets it; let's keep `roundOverrides` readable only by `isAdmin()` so regular players cannot peek at the next round's overridden number!).

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: Creating `/admins/{uid}` as a non-admin user.
2. **Free Money on Signup**: Creating `/users/{uid}` with `balance: 10000`.
3. **Arbitrary Balance Inflation**: Updating `/users/{uid}` directly to add `balance: 5000` without a corresponding valid bet/deposit flow.
4. **Ghost Field Injection on User**: Updating `/users/{uid}` with extra key `{ isAdmin: true }` or `{ vip: true }`.
5. **Cross-User PII Read**: Non-admin user reading `/users/{otherUid}` or listing `/deposits` without `where('userId', '==', uid)`.
6. **Self-Approving Deposit**: User creating `/deposits/{id}` with `status: 'approved'` or updating their own pending deposit to `'approved'`.
7. **Invalid UTR Format**: Creating `/deposits/{id}` with `utr: 'abc123'` instead of 12 digits.
8. **Retroactive Bet Tampering**: Updating a settled bet (`status: 'lost'`) back to `status: 'won'`.
9. **Spoofed Bet Owner**: Creating `/bets/{id}` with `userId: 'victim_uid'`.
10. **Oversized Path ID Poisoning**: Creating `/bets/{150_char_id}` or invalid characters in document ID.
11. **Backdated Timestamp**: Creating a bet or transaction with `createdAt` different from `request.time`.
12. **Unauthorized Round Override**: Non-admin user reading or writing `/roundOverrides/parity`.
