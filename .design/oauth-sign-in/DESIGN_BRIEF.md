# Design Brief: OAuth Sign-In (Google) for Embrace

## Problem

New and returning users land on the sign-in/sign-up page and see two "Continue with Google" and "Continue with Apple" buttons that don't do anything. That's worse than not showing them at all — it signals broken software and erodes trust before the user has even tried the core product. Beyond appearances, requiring an email + password for every new account adds friction for users who'd prefer one-click sign-in via an identity they already trust, especially on mobile where typing a password is painful.

## Solution

A working "Continue with Google" flow that lets a user sign up or sign in with a single click, routes through Google's OAuth 2.0 consent screen, and lands them in the authenticated app exactly the way the email/password flow does today. The "Continue with Apple" button is deferred for v2 and removed from the v1 UI to avoid signaling unfinished work. From the user's perspective, Google sign-in is indistinguishable from email/password once they're authenticated — same session, same home page, same logout. Returning users who originally signed up with a password can click "Continue with Google" with the same email and be silently logged into their existing account (auto-linking), provided Google has verified that email.

## Experience Principles

1. **OAuth is an option, not the headline** — equivalent visual weight to email/password, not promoted above it. Users who want a password should not feel nudged away from one.
2. **Fail visibly, fail in one place** — any OAuth failure (denied consent, unverified email, CSRF mismatch, network error) renders as a single banner above the existing form, never a separate error page. Users always end up somewhere they can act.
3. **The session cookie is the source of truth** — the OAuth protocol dance (consent URL, state, PKCE, code exchange, ID token verification) lives in two thin route handlers built on `arctic`. On successful callback we call our existing `setSessionCookie` so every downstream auth check (`/api/session`, server actions, middleware) continues working unchanged. No second auth library, no second session cookie, no parallel `users` collection.

## Aesthetic Direction

- **Philosophy**: Match the existing auth pages — calm, low-saturation, slightly nocturnal. The OAuth buttons should not visually announce themselves; they should sit beside the email/password flow as a peer option.
- **Tone**: Quiet competence. Nothing flashy.
- **Reference points**: Linear's sign-in (clean, single-column, OAuth as equal peer), Vercel's sign-in (minimal chrome, clear hierarchy).
- **Anti-references**: Google's own brand-mandated "blue button with white G square" — too loud against this UI. We'll comply with brand guidelines (logo + correct copy) but stay within the existing white/70 button family.

## Existing Patterns

- **Typography**: Tailwind defaults via `text-base md:text-lg`, `text-2xl md:text-3xl` for headers. Existing auth pages use animate-slideUp on entry.
- **Colors**: `bg-home-screen-blue` (night) / `bg-day-mode-screen-2` (day) backgrounds; buttons use `bg-white/70 hover:bg-white/90 hover:text-black/90`; errors use `text-rose-300/90`.
- **Spacing**: `gap-4` between form elements, `max-w-[90vw] sm:max-w-[350px]` form width.
- **Components reused**: `GeneralButton` (button.tsx), `TextInput` (AuthInput.tsx), `LoadingSpinner`.
- **Session plumbing**: `setSessionCookie` (utils/auth/session.ts), `SessionContext` + `recheckSession` (context/SessionContext.tsx), `/api/session` GET, `/api/logout` POST.
- **Server actions**: `loginUser`, `createUser` — OAuth will not replace these; it sits next to them.
- **Icon library**: `react-icons` already a dep — use `FcGoogle` for the official multi-color G mark.

## Component Inventory

| Component                    | Status   | Notes                                                                                                                                                                  |
| ---------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GeneralButton`              | Modify   | Add optional `icon` prop (ReactNode) rendered before `text`. Keeps current API otherwise.                                                                              |
| OAuth button instances       | New      | Two call sites (sign-in + sign-up). Same styling as today; navigates to `/api/auth/google/start` on click.                                                              |
| Form-level error banner      | Reuse    | Existing `state.errors?.form?.[0]` rendering path — feed OAuth errors into the same shape via `?error=` query param on redirect back.                                   |
| Apple button                 | Remove   | Out of scope for v1. Delete to avoid signaling broken software.                                                                                                        |
| `Account` Mongoose model     | New      | `{ userId, provider: "credentials" \| "google", providerAccountId, ...tokens }`. One per provider link. **Compound unique index on `(provider, providerAccountId)`.**  |
| `User` Mongoose model        | Modify   | Drop required `password`; password moves into the `credentials` row of `Account`. Keep `email: unique`.                                                                |
| `arctic` OAuth client        | New      | Single Google client configured with client id/secret + redirect URI. Used only for consent URL construction, PKCE generation, and code → token exchange.              |
| `/api/auth/google/start`     | New      | Route handler. Generates state + PKCE verifier, sets them as short-lived httpOnly cookies, builds Google consent URL via arctic, redirects to Google.                  |
| `/api/auth/google/callback`  | New      | Route handler. Validates state cookie against query param, exchanges code → tokens, verifies ID token against Google JWKS, runs find-or-upsert (see Key Interactions). |
| State + PKCE cookies         | New      | `oauth_state` and `oauth_pkce_verifier`, httpOnly, sameSite=lax, maxAge ≤ 10 min. Set on redirect-out, consumed and cleared on callback.                               |
| Session bridge               | New      | Callback handler's last step: `setSessionCookie({ id, name, email })` using the upserted User's `_id`. Existing session machinery handles everything downstream.       |

## Key Interactions

**Happy path — new user signs up with Google:**
1. User clicks "Continue with Google" on `/sign-up`.
2. Browser navigates to `/api/auth/google/start`.
3. Start handler: generates random `state`, generates PKCE code verifier + challenge, writes `oauth_state` and `oauth_pkce_verifier` as httpOnly cookies, builds Google consent URL via arctic, returns a 302 to Google.
4. User approves on Google. Google redirects to `/api/auth/google/callback?code=...&state=...`.
5. Callback handler: reads `oauth_state` cookie, rejects if missing or mismatched against query param. Calls arctic to exchange `code` + PKCE verifier → access token + ID token. Verifies ID token signature against Google's JWKS. Extracts `sub`, `email`, `email_verified`, `name`.
6. **Atomic upsert on `User`** by `email` with `$setOnInsert: { name }`. **Atomic upsert on `Account`** by `(provider: "google", providerAccountId: sub)` with `$setOnInsert: { userId: <User._id> }`. New-user case: both rows are created in a single race-safe pass.
7. Clear state + PKCE cookies. Call `setSessionCookie({ id: User._id, name, email })`.
8. 302 to `/home-page`.

**Happy path — returning Google user:**
1. Same as above through step 5.
2. Both upserts are no-ops (existing rows matched). No writes.
3. Session bridge + redirect as above.

**Auto-link — Google email matches existing password account:**
1. Steps 1–5 of new-user flow.
2. **Guard:** if `email_verified !== true`, do not auto-link. Redirect to `/sign-in?error=email_unverified` (see failure cases). No DB writes.
3. Otherwise: `User` upsert matches existing row (by `email`); `Account` upsert finds no `(google, sub)` row and creates one atomically tied to that `User._id`. The existing `credentials` Account row is untouched.
4. Session bridge + redirect as above.

**Failure — user denies consent:** Google redirects with `?error=access_denied`. We redirect to `/sign-in?error=access_denied`, render banner: "Google sign-in was cancelled. Try again or use email."

**Failure — Google email not verified:** As above (auto-link guard). Redirect to `/sign-in?error=email_unverified`, render banner: "Your Google email isn't verified. Please verify it with Google or sign in with email."

**Failure — CSRF/state mismatch:** `oauth_state` cookie missing, or doesn't equal `state` query param. Redirect to `/sign-in?error=state_mismatch`, render banner: "Something went wrong. Please try again."

**Failure — network/Google unreachable:** Token exchange or JWKS fetch throws. Redirect to `/sign-in?error=provider_unreachable`, render banner: "Couldn't reach Google. Please try again."

## Responsive Behavior

No layout changes from current. The OAuth button sits in the same `max-w-[90vw] sm:max-w-[350px]` column as the form. Icon + text stay on one line at all breakpoints. The "or" divider above the OAuth section stays exactly as designed today.

## Accessibility Requirements

- Button has clear accessible name: "Continue with Google" (text content, not just icon).
- Google `G` icon is decorative (`aria-hidden="true"`) since the button text already conveys intent.
- Focus ring matches existing buttons (Tailwind default + browser focus-visible).
- Error banner uses `role="alert"` or is announced via `aria-live="polite"` so screen reader users hear failures.
- Keyboard: button is focusable in form tab order; Enter activates.
- Contrast: white/70 on the dark blue background already passes WCAG AA. Don't darken the icon below current text contrast.

## Out of Scope

- **Apple sign-in.** Deferred to v2. Apple button is removed from the UI in v1 (not disabled, not "coming soon" — removed).
- **Account-management UI.** No settings page for "linked accounts" in v1. Auto-linking happens silently. A future ticket adds visibility + manual link/unlink.
- **OAuth on any page other than sign-in/sign-up.** No "re-authenticate with Google" prompts inside the app.
- **Token refresh / long-lived Google sessions.** We use Google only at the moment of sign-in to verify identity. We do not store refresh tokens or call Google APIs on the user's behalf. (If that changes, the `Account` schema already has room.)
- **Email change flows.** If a user's Google email later changes, we don't reconcile — the `Account.providerAccountId` (Google's stable `sub`) is what we match on, not email.
- **Migration of existing password users.** Their accounts continue working unchanged. If they later click Google with the same email, auto-linking covers it.
- **Multi-tenant / org sign-in.** Not relevant for Embrace's current product shape.
- **Migrating `/api/logout` to a server action.** Now that auth mutations are server actions everywhere else, the route-handler logout is the odd one out. Tracked as a separate cleanup ticket — not blocking OAuth v1.
