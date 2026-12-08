# RythuSathi Firestore Security Specification

## 1. Data Invariants
1. A FarmerProfile at `/users/{userId}` can only be read, created, or updated by the verified authenticated user whose `request.auth.uid == userId` (or an admin), with `uid == userId`, valid string length bounds, and server timestamps (`request.time`).
2. Every subcollection under `/users/{userId}` (`diseaseHistory`, `chatHistory`, `alerts`) enforces the Master Gate `get(/databases/$(database)/documents/users/$(userId)).data.uid == request.auth.uid` on writes and strict `uid == request.auth.uid` ownership checks on reads/lists.
3. Enquiries at `/enquiries/{enquiryId}` require `request.auth.uid == incoming().uid`, `status == 'open'` on creation, and restrict reads/lists to the owner or admin (`saisudhamsh2006@gmail.com` with `email_verified == true`). Terminal status `resolved` locks subsequent non-admin updates.
4. No shadow fields or oversized strings (`> 4000` chars) are accepted anywhere. All path IDs match `^[a-zA-Z0-9_-]+$` and `<= 128` chars.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/users/user1`
2. Authenticated user A reading `/users/userB` (PII leak)
3. Spoofed UID: user A creating `/users/userA` with `uid: "userB"`
4. Unverified email user creating `/users/userA` (`email_verified: false`)
5. Shadow field injection: creating `/users/userA` with `isAdmin: true`
6. Oversized name string (500 chars) on `/users/userA`
7. Client-forged `createdAt` timestamp not equal to `request.time`
8. Mutating immutable `uid` or `createdAt` during update on `/users/userA`
9. Creating `diseaseHistory` under `/users/userB` without owning parent profile
10. Creating `/enquiries/e1` with `status: "resolved"` directly as a user
11. Non-admin updating `/enquiries/e1` `status` field
12. Blanket `list` query on `/enquiries` by non-owner/non-admin
