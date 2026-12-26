# 咪昵早八课序 · HBUT Student Planner

[简体中文](./README.md) · **English**

**An unofficial WeChat Mini Program for Hubei University of Technology students. Check your grades, timetable and exam schedule in one place.**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)
[![Taro](https://img.shields.io/badge/Taro-4.2-0000d2.svg)](https://github.com/NervJS/taro)
[![React](https://img.shields.io/badge/React-18-61dafb.svg)](https://react.dev/)
[![Java](https://img.shields.io/badge/JDK-17-e76f00.svg)](https://adoptium.net/)
[![Platform](https://img.shields.io/badge/Platform-WeChat%20Mini%20Program-07c160.svg)](#quick-start)

<div align="center">
<img src="./docs/logo.png" width="150" alt="HBUT Student Planner logo" />
</div>

> **This independent project has no affiliation with or authorization from Hubei University of Technology (HBUT).** It is intended for personal use and learning. Please read the [disclaimer](./DISCLAIMER.md).

Sign in with your own university account through HBUT's Central Authentication Service (CAS). Once you're signed in, your device retrieves academic records directly from HBUT. The app keeps grades in memory and caches your timetable on your device.

## Features

- **Grades and credits** — View your GPA, average score, rank within your major and credits earned.
- **Timetable** — Preview each week, jump to the current week, select a time slot to add a class and tap a class for details.
- **Exams** — Check exam sessions, times and venues.
- **Available classrooms** — Find free rooms by building and time slot.
- **Student profile** — View your college, major and class group.
- **Weather and campus news** — See forecasts and alerts from QWeather alongside news from the university website.
- **Campus services** — Open official sites for academic affairs, student services, facilities and campus cards.
- **Sign-in and troubleshooting** — Optionally save an encrypted password on your device. The app prompts you to sign in again when your session expires. A demo mode uses sample data for reviewers, and built-in logs help diagnose issues.

## Repository layout

```text
hbut/
├── taro_mini/                 # WeChat Mini Program built with Taro 4.2 and React 18
│   └── src/
│       ├── pages/             # Home, timetable and profile
│       ├── modules/pages/     # Sign-in, exams, rankings, rooms, weather and settings
│       ├── service/hbut/      # HBUT academic API clients
│       ├── utils/             # Requests, cookies, caching and credential storage
│       └── config/api.js      # API endpoints and optional WeChat Cloud Hosting
├── server/                    # Java 17 backend and Dockerfile
├── Login.java / Grades.java / Json.java   # Archived CAS scripts
├── .env.example               # Environment variable template
├── LICENSE / DISCLAIMER.md / SECURITY.md
└── README.md / README.en.md   # Chinese and English project guides
```

## Architecture and data flow

HBUT's authentication server blocks the WeChat user agent. WeChat's `wx.request` cannot change that header, so the app uses a small Java backend for sign-in.

1. **Sign-in** — The self-hosted backend forwards the CAS request to `auth.hbut.edu.cn` with a desktop browser user agent. It returns the one-time service ticket to the app for redemption.
2. **Academic records** — Your device exchanges the ticket for a session and requests grades, timetables and exam details directly from `jwxt.hbut.edu.cn`.
3. **Weather** — The app requests a short-lived JSON Web Token (JWT) from the backend and calls QWeather directly. The signing key stays on the server.

The backend uses the JDK's `HttpServer` and `javax.crypto`. It keeps login sessions in memory for five minutes and limits sign-in attempts to 10 per student ID per hour. See the [deployment guide](./server/DEPLOY.md) for the HTTPS setup.

## Quick start

### WeChat Mini Program

From the repository root, copy the environment template and set `TARO_APP_ID` in both files. Set `appid` in `taro_mini/project.config.json` to the same WeChat Mini Program ID.

```bash
cp .env.example taro_mini/.env.development
cp .env.example taro_mini/.env.production
cd taro_mini
npm install
npm run dev:weapp
```

If npm reports peer dependency conflicts, use `npm install --legacy-peer-deps`. Import `taro_mini` into WeChat DevTools. The build output is in `dist/weapp`.

### Local backend

Set `API_BASE.backend` in `taro_mini/src/config/api.js` to `http://localhost:8765` and leave `CLOUD.env` empty. Run the backend with JDK 17 from the repository root.

```bash
cd server
javac -encoding UTF-8 Server.java Json.java
java Server 8765
```

To use Docker, run these commands from `server/`.

```bash
docker build -t hbut-backend .
docker run -p 8765:80 hbut-backend
```

### Self-hosted deployment

1. Follow the [deployment guide](./server/DEPLOY.md). Set `QWEATHER_KID`, `QWEATHER_ISS`, `QWEATHER_SUB` and `QWEATHER_PRIVATE_KEY_FILE` for weather requests.
2. Set `API_BASE.backend` to your HTTPS endpoint and leave `CLOUD.env` empty.
3. Add the request domains to the allowlist in the WeChat Mini Program console. Rebuild, upload and publish the app.

For WeChat Cloud Hosting, set `CLOUD.env` and `CLOUD.service`. A nonempty `CLOUD.env` routes backend requests through Cloud Hosting.

## Privacy and data handling

| Data | Destination | Handling |
| --- | --- | --- |
| Student ID and password | HBUT CAS via the login backend | The backend forwards the encrypted CAS submission and keeps credentials off disk. |
| Grades and exam results | HBUT academic system and your device | Grades stay in memory. |
| Timetable | HBUT academic system and your device | A local cache lets you view the last available timetable when a request fails. |
| Saved password | Your device | Optional AES-encrypted storage. You can clear it on the sign-in screen. |
| Location, with permission | QWeather | Coordinates identify your city and retrieve local weather. |
| Analytics and advertising | None | The app includes no analytics, advertising or behavior-tracking SDKs. |

The sign-in screen includes the user agreement and privacy policy. You must accept both before your first sign-in.

## Contributing

Issues and pull requests are welcome. See the [contribution guide](./CONTRIBUTING.md) for setup, branches and Conventional Commits, and read the [code of conduct](./CODE_OF_CONDUCT.md).

Report security vulnerabilities privately by email as described in the [security policy](./SECURITY.md). For other questions, contact **missionfox77@outlook.com**.

## Credits

- The frontend builds on [Spinach's taro_mini template](https://github.com/Spinach5/taro_mini) (MIT).
- UI and tooling include [Taro](https://github.com/NervJS/taro), [React](https://react.dev/), [Taro UI](https://github.com/NervJS/taro-ui), [taro-icons](https://github.com/Jeepeng/taro-icons) and [Vite](https://vitejs.dev/).
- Networking and encryption use [axios](https://github.com/axios/axios), [axios-taro-adapter](https://github.com/SpringHgui/axios-taro-adapter), [jsencrypt](https://github.com/travist/jsencrypt), [wx-jsencrypt](https://github.com/muumlover/jsencrypt) and [crypto-js](https://github.com/brix/crypto-js).
- Optional WeChat Cloud Hosting uses the [CloudBase JS SDK](https://github.com/TencentCloudBase/cloudbase-js-sdk).
- [QWeather](https://www.qweather.com/) provides weather data and city lookup. The backend image uses [Eclipse Temurin](https://adoptium.net/).

See [third-party notices](./THIRD-PARTY-NOTICES.md) for license terms.

## License

This project is available under the [MIT License](./LICENSE). By using it, you agree to the [disclaimer](./DISCLAIMER.md).

University representatives and rights holders can contact **missionfox77@outlook.com** with questions about the project.
