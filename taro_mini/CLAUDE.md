# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Build & Development

```bash
npm run dev:weapp       # WeChat mini program dev with HMR
npm run build:weapp     # Production WeChat build
```

No test suite is configured. Linting: ESLint (`eslint-config-taro`), Stylelint (`stylelint-config-standard`). Commit messages follow conventional commits (commitlint + husky).

## Architecture

**Taro 4.2 WeChat mini program** — React 18, Vite compiler, SASS styles. Student-facing app for 湖北工业大学教务系统. WeChat-only (H5 support was removed).

### Page structure

- **3 main tab pages** (`src/pages/`): `index` (home/dashboard), `course` (schedule grid), `user` (profile)
- **Subpackage pages** (`src/modules/pages/`): login, affair, student, exam, ranking, empty_room, runtimeLog, settings, feedback, weather(+forecast) — lazy-loaded via WeChat subpackages (`app.config.js`), preloaded on WiFi via `preloadRule`
- Custom `TabBar` rendered inside `SafeAreaView` — the native tab bar is hidden (`navigationStyle: "custom"`), and `SafeAreaView` handles safe-area insets + tab bar padding

### Networking

- `src/utils/request.js`: `Taro.request` with manual redirect handling (up to 10 hops), form-urlencoded body serialization, automatic Set-Cookie capture and Cookie header injection via `CookiesManager`. `guardSession` instances detect CAS-login redirects (= session expired) and force re-login.
- `backendRequest` goes through WeChat cloudrun (`Taro.cloud.callContainer`) when `CLOUD.env` is set in `src/config/api.js`, otherwise plain HTTP to `API_BASE.backend` (localhost dev).
- CAS login (`src/service/hbut/auth.js`): the backend solves captcha/CAS and returns jwxt session cookies, which are injected into `hbutCookies`.

### Data layer

- `src/service/hbut/` —教务系统 API wrappers: auth, schedule, scores, exams, student info, semester/week helpers. All re-exported through `index.js`. `mock.js` provides the review-mode test account.
- `src/utils/cache.js` — `CacheManager` singleton wrapping `Taro.Storage` with optional TTL
- `src/utils/cookies.js` — `CookiesManager` class (prefix-namespaced, e.g. `cookies_hbut`) that persists cookies to storage (write-skipped when values unchanged) and serializes to request headers
- `src/service/userInfo.js` — `UserManager` singleton: in-memory + cached user state (`stuId`, `password`, `realName`, `college`, etc.), login/logout, field-level setters
- `src/utils/runtimeLogger.js` — In-app logger; logs live in memory and are flushed to `Taro.Storage` async/throttled (errors flush immediately; max 500 entries), viewable at `/modules/pages/runtimeLog/index`

### Key components

`SafeAreaView` wraps every page: applies safe-area padding, renders custom `TabBar`, gradient background. It receives `currentPath` from `useRouter()` to highlight the active tab.

Course schedule Swiper (`src/pages/course/index.jsx`) renders only current week ±1 (`CourseGrid` is memoized) — keep this lazy-mount pattern when touching it.
