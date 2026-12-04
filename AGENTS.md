This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Project structure and principles (Where'z The Vibe)

This codebase follows **SOLID** and **DRY**. Keep it that way:

- **Single responsibility.** Screens in `src/app` show things and call hooks. Data access lives in `src/lib/store/live/*Api.ts` (one API per job). Rules live in `src/lib/domain.ts` as plain functions. A component draws one part of a screen (`src/components/event-form/`, `src/components/host/`). Split a file when it starts doing two jobs.
- **Open/closed + dependency inversion.** Outside services sit behind interfaces: the store (`src/lib/store/types.ts`, live and demo implementations) and the `Geocoder` (`src/lib/geocode/`). New providers (payments, notifications, analytics) get an interface and an adapter; screens never import Supabase or a provider.
- **Interface segregation.** Screens use the narrow hooks from `@/lib/store` (`useAuth`, `useLocationInfo`, `useEvents`, `useTickets`, `useHosting`, `useDoor`), not the whole store.
- **Liskov.** Every store method exists in both `store/live` and `store/demo` and behaves the same (same rules via `lib/domain.ts`, same errors).
- **DRY.** Settings in `src/config.ts`; rules in `lib/domain.ts`; repeated UI in `src/components` (e.g. `TextBox`, `Field`, `SearchBox`, `ListRow`, `ConfirmBox`, `EventRow`); repeated logic in a helper or hook (`useAsyncAction`, `errorMessage`). Search before writing something new.
- **The database is the source of truth for rules and prices.** New rules go in a new numbered migration in `supabase/migrations` with a test in `supabase/tests/rules.test.sql`; never edit a migration that has been run.
