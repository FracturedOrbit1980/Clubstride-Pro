# Auth workflow test report

Tested on 2 January 2027 against a local Supabase stack. The hosted project `qvslyhnwpdxqfzmjajki` was left paused and was not restored or changed.

The app build pointed at `http://127.0.0.1:54321`. Confirmation and reset mail was read from Mailpit on `http://127.0.0.1:54324`. Phone checks used a 390px viewport. Desktop checks used 1280px.

All migrations were applied, including invites, the player role, player cards and storage, and club office. A fresh database could not apply the old files until three migration bugs were fixed, listed below.

## Pass or fail

| Flow | Result | What was checked |
| --- | --- | --- |
| Sign-up | Pass | Bad email, short password, mismatched passwords, confirmation mail, first sign-in, duplicate email, onboarding |
| Login | Pass, with one gap | Wrong password, unconfirmed email, session after reload, logout, refresh token, expired stored session |
| Rate limit and lockout | Fail on this local stack | 80 bad sign-ins all returned 400. No 429 and no account lock |
| Invites | Pass | Coach, parent, and player codes. Expired, revoked, and used codes refused. Parent linked to the child. Player photo stayed pending until the parent approved it |
| Manager join | Pass, different path | There is no manager invite code. A new manager founds a squad and becomes its manager |
| Password reset | Pass | Mail arrives, link opens the new-password screen, old password fails, new password works, used and expired links fail, unknown email does not reveal whether the account exists |
| Role access | Pass after the fixes | Parent and player cannot read medical notes. A parent can read their child's payment row. A coach cannot read the ledger. Another club cannot read the squad, ledger, or medical note |
| Account deletion | Pass | `delete_user_account` removed the user, and that email could not sign in again |

64 of 65 recorded checks passed. The failed check is the local rate limit.

## Enhancements built after the first report

Robert approved ranks 2 to 5. The work below was retested on the same local stack on 2 January 2027. The hosted project was not touched.

| Flow | Result | What was checked |
| --- | --- | --- |
| Club isolation | Pass | A second club could not read or write the first club's fees, teams, members, ledger, or medical notes. The first club's manager could read their own fees. |
| Resend confirmation | Pass | Check your inbox has Resend email, on a 390px phone and on desktop. An unconfirmed sign-in shows Didn't get it? |
| Sign out other devices | Pass | After a password reset, the older refresh token and access token were rejected. The reset screen says the other devices were signed out. Settings has Sign out everywhere. |
| Parent consent | Pass | An under-13 player invite stayed waiting. The child could not read the squad row. Parent consent recorded the parent, time, version, and child, and turned the login on. Withdrawal turned it off. The parent phone screen shows the approval card. |
| Password length | Pass | The local auth minimum is now 8 characters, matching the app. A 7-character password is refused. |

The original suite was run again: 65 of 66 checks passed. The only failure is still the local rate limit. The new checks passed, 28 of 28.

A missing date of birth is treated as under 13, so the login waits for a parent. The parent enters the date of birth on the approval card.

## Bugs found and fixed

1. A fresh database stopped on `20261025120000_team_settings.sql` because later policies call `private.is_team_member` before the private schema existed. That migration now creates the private helpers when they are missing.
2. `20270101180000_club_office.sql` used `team_members.role` and `player_guardians.guardian_id`. The real columns are `member_role` and `user_id`, so the club office migration could not apply.
3. Founding a squad succeeded, but asking for the new row back failed row-level security. The creator could not read the team until membership was visible. The team read policy now also allows the creator.
4. Club office policies treated any manager, coach, or player seat as access to every club row. Member, medical, and ledger policies are now limited to that member's squad, the linked parent, or the linked player.
5. After sign-in, a new account with no squad was shown the phone's Lite roster, "Your team", instead of Found your squad.
6. Reset mail redirected to the app with the session in the URL hash and without `?auth=recovery`. The app now treats `type=recovery` in the hash as a reset link, and the phone opened Choose a new password.

## Enhancements

| Rank | Change | Size | Recommendation |
| --- | --- | --- | --- |
| 1 | Turn on hosted sign-in rate limits and a lockout after repeated failures. The local stack did not rate-limit 80 bad passwords. | Quick | Do this when the hosted project is restored. |
| 2 | Add a club id to club office tables. Fee items and club team rows still have no squad, so two clubs on one database are not fully isolated there. | Medium | Do this before a second club uses the same project. |
| 3 | Resend confirmation email from the Check your inbox screen. | Quick | Worth doing. People miss the first mail. |
| 4 | Say plainly when a duplicate email is used. With confirmation on, the API may answer without saying an account already exists. | Quick | Worth doing, without revealing more than the current inbox message already says. |
| 5 | Parent consent step before a child's player login is created. | Medium | Do this before player accounts are used for under-13s. |
| 6 | Remember me, or a shorter session on a shared phone. Sessions already survive reload. | Quick | Optional. A shared club phone should sign out, which already works. |
| 7 | Magic link sign-in. | Medium | Not needed while email and password works. |
| 8 | Google sign-in. The button appears only when the provider is enabled. It was off in this local stack. | Medium | Enable only after the Google client and redirect URLs are set. |
| 9 | Manager invite codes. Today a manager founds the squad, and only coach, parent, and player codes exist. | Medium | Add only if a second manager must join an existing squad. |
| 10 | Revoke other sessions after a password reset. | Medium | Worth doing. A reset currently does not prove old sessions were cleared. |

## Hosted Supabase, when it is restored

Do not apply this from the paused project until Robert asks. When it is restored:

- Apply every file in `supabase/migrations`, in filename order, including `20270102103000_auth_rls_fixes.sql` and `20270102120000_club_isolation_and_player_consent.sql`.
- Set the Site URL to the live app URL.
- Add redirect URLs for the web app, including `?auth=callback` and `?auth=recovery`, and the native scheme `clubstride://auth-callback` and `clubstride://reset-password`.
- Turn on email confirmations.
- Set the SMTP sender to a Clubstride address, with SPF and DKIM on that domain. The built-in mailer is not enough for a club.
- Replace the confirmation, reset, and invite email templates with Clubstride wording and the navy and cyan branding. The local templates were the Supabase defaults.
- Set auth rate limits for sign-in, sign-up, and email sends, and decide the lockout rule.
- Keep the minimum password length at 8. The local stack now uses 8, matching the app.
- Leave Google off until its client id, secret, and redirect URLs are configured.
- Keep `player-photos` and `official-cards` private.

## Screenshots

- Onboarding, phone: `docs/auth-test-screens/auth_onboarding_phone.png`
- Sign in, phone: `docs/auth-test-screens/auth_signin_phone.png`
- Check your inbox, phone: `docs/auth-test-screens/auth_signup_confirm_phone.png`
- After the confirmation link, phone: `docs/auth-test-screens/auth_confirm_landed_phone.png`
- Signed in with no squad yet, phone: `docs/auth-test-screens/auth_signed_in_phone.png`
- Forgot password, phone: `docs/auth-test-screens/auth_forgot_phone.png`
- Choose a new password, phone: `docs/auth-test-screens/auth_reset_phone.png`
- Sign in, desktop: `docs/auth-test-screens/auth_signin_desktop.png`
- Signed in, desktop: `docs/auth-test-screens/auth_signed_in_desktop.png`
- Resend email, phone: `docs/auth-test-screens/auth_resend_phone.png`
- Parent approval, phone: `docs/auth-test-screens/auth_consent_scrolled_phone.png`
- Settings, phone: `docs/auth-test-screens/auth_settings_phone.png`
