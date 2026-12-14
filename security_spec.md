# Security Specification (Firestore Rules TDD)

## 1. Data Invariants
1. **CloudTemplate Integrity**: Every document in `/templates/{templateId}` must have a valid `templateId`, strict key set (`hasAll` + `hasOnly`), `authorId == request.auth.uid`, valid color hex codes, bounded text (`<= 280` chars), bounded numeric style values, and server-verified `createdAt == request.time` / `updatedAt == request.time`.
2. **Public vs Private List Isolation**: `allow list` on `/templates`, `/admin_motion_templates`, and `/materials` strictly evaluates `resource.data.isPublic == true || isAdmin()` (or `authorId == request.auth.uid`). No blanket reads without checking visibility or ownership.
3. **UserSubscriptionProfile & PII Isolation**:
   - Users can only `get` their own `/users/{uid}` profile; only Admin (`bisnuroy283@gmail.com` verified) can `list` all signed-up users' Gmail addresses and subscription statuses.
   - On `create`, a user can ONLY start a `planType == 'trial'`, `planStatus == 'active'`, with `expiresAt` bounded strictly between `request.time + 6d` and `request.time + 8d` (7-day trial).
   - Non-admin users CANNOT modify `planType`, `planStatus`, `expiresAt`, `email`, `uid`, or `trialStartedAt`; only Admin can grant `monthly_1`, `monthly_2`, `monthly_3`, or `expired`.
4. **MaterialAsset Integrity**: Admin-only write access on `/materials/{materialId}` with strict `imageDataUrl` size limit (`<= 350000` bytes), valid `kind` (`photo` | `material`), and server timestamps.
5. **UserPreset Ownership**: Every document in `/users/{userId}/presets/{presetId}` is strictly owned by `userId`.

## 2. Dirty Dozen Attack Vectors (Must Return PERMISSION_DENIED)
1. Unauthenticated write to `/templates/{templateId}` or `/users/{userId}`.
2. Unverified email user writing to `/users/{userId}` or `/admin_motion_templates/{id}`.
3. Self-assigned subscription escalation: user creating `/users/{uid}` with `planType: 'monthly_3'` or `expiresAt` 10 years in the future.
4. User updating their own `planType`, `planStatus`, or `expiresAt` on `/users/{uid}`.
5. Non-admin listing `/users` collection to scrape user Gmail addresses.
6. Non-admin reading another user's `/users/{otherUid}` document (PII leak).
7. Non-admin creating, updating, or deleting `/materials/{materialId}` or `/admin_motion_templates/{templateId}`.
8. Ghost/shadow field injection (`isAdmin: true`) on `/users/{uid}` create or update.
9. Client-forged timestamp (`createdAt != request.time`) on create or mutating `createdAt`/`trialStartedAt` on update.
10. Oversized `imageDataUrl` (`> 350000` chars) or `htmlCode` (`> 16000` chars) resource poisoning.
11. Invalid path ID containing `/` or `> 128` chars (path poisoning).
12. Listing private `/materials` or `/admin_motion_templates` where `isPublic == false` as a non-admin.
