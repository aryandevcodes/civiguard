# CiviGuard

**A full-stack public safety & crime reporting platform connecting citizens, officers, and administrators — engineered with Java 21, Spring Boot 3.3.0, PostgreSQL, Spring AOP audit logging, WebSockets, and React 18.**

[![CI](https://github.com/aryandevcodes/civiguard/actions/workflows/ci.yml/badge.svg)](https://github.com/aryandevcodes/civiguard/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
![Java 21](https://img.shields.io/badge/Java-21-007396?logo=openjdk&logoColor=white)
![Spring Boot 3.3.0](https://img.shields.io/badge/Spring%20Boot-3.3.0-6DB33F?logo=springboot&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-316192?logo=postgresql&logoColor=white)
![React 18](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=061B2B)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)

---

## Overview

**CiviGuard** streamlines incident reporting, emergency alerting, patrol dispatch, and safety analytics behind a role-based backend supporting three user roles: **Citizen**, **Officer**, and **Admin**.

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 + TypeScript (Vite)<br/>Tailwind CSS · shadcn/ui · Google Maps"] -->|REST + JWT| API["Spring Boot 3.3.0 API<br/>Java 21 · Spring Security · Spring AOP"]
    UI <-->|STOMP / SockJS + JWT| WS["Spring WebSocket<br/>Live Alerts & Updates"]
    API -->|Spring Data JPA| DB[("PostgreSQL")]
    API -->|Audit Aspects| AUDIT["Spring AOP Audit Logging"]
```

---

## Backend Module & Controller Map

All backend controllers live under `backend/src/main/java/com/civiguard/controller/`:

| Domain | Controllers | Capabilities |
| :--- | :--- | :--- |
| **Auth & Users** | `AuthController`, `UserController` | JWT authentication, RBAC (`CITIZEN`, `OFFICER`, `ADMIN`), user management |
| **Incidents** | `IncidentController`, `OfficerIncidentController` | Citizen reporting, incident lifecycle, officer assignment & response |
| **Alerts & Weather** | `AlertController`, `DisasterAlertController`, `WeatherController` | Safety alerts, disaster warnings, weather integration |
| **Geofencing & Maps** | `GeoFenceController` | Geofenced zones paired with Google Maps views & heatmaps |
| **Patrol Operations** | `OfficerController`, `PatrolRouteController`, `PatrolVehicleController`, `ShiftController` | Officer rosters, patrol routes, vehicle tracking, shift scheduling |
| **Notifications & Realtime** | `NotificationController`, `WebSocketController` | Notifications and JWT-authenticated STOMP/SockJS broadcasts |
| **Analytics & Reporting** | `AnalyticsController`, `ReportController`, `ReportControllerV2` | Incident trends, analytics dashboards, structured reports |
| **System Health** | `SystemController`, `PublicSystemController` | Internal & public system status endpoints |

---

## Tech Stack

**Backend (`backend/`)**
* **Java 21** · **Spring Boot 3.3.0** · Maven
* **Spring Security** + **JWT** (`jjwt 0.11.5`) + **WebSocket JWT channel interceptor** (`AuthChannelInterceptor`)
* **Spring Data JPA** + **PostgreSQL**
* **Spring AOP** audit logging
* **Springdoc OpenAPI (`2.3.0`)** / Swagger UI

**Frontend (root)**
* **React 18**, **TypeScript**, **Vite 5.4**, **Tailwind CSS 3.4**, **shadcn/ui**
* **Google Maps** integration (incident locations, heatmaps, geofences)

**CI/CD**
* **GitHub Actions** (`.github/workflows/ci.yml`): compiles backend main and test sources on JDK 21.

---

## Repository Structure

```text
civiguard/
├── .github/workflows/ci.yml      # JDK 21 Maven backend CI workflow
├── backend/                      # Spring Boot 3.3.0 API
│   ├── pom.xml
│   └── src/
│       ├── main/java/com/civiguard/
│       │   ├── config/           # WebSocketConfig, security & app config
│       │   ├── controller/       # 19 REST & WebSocket controllers
│       │   └── security/         # AuthChannelInterceptor & JWT filters
│       └── test/java/com/civiguard/
├── src/                          # React + TypeScript + Vite frontend
├── package.json
├── PROJECT_DOCUMENTATION.md      # Extended project documentation
└── LICENSE                       # MIT License
```

---

## Running Locally

### Prerequisites
* **JDK 21** & **Maven**
* **Node.js 18+** & **npm**
* **PostgreSQL**

### 1. Backend (`:8080`)

Configure your database connection in `backend/src/main/resources/application-dev.yml`, export a strong JWT secret, and start Spring Boot:

```bash
cd backend
export JWT_SECRET="$(openssl rand -base64 64 | tr -d '\n')"
mvn spring-boot:run
```

* API base URL: `http://localhost:8080/api`
* OpenAPI / Swagger UI: `http://localhost:8080/swagger-ui.html`

### 2. Frontend

Create `.env` at the repository root:

```env
VITE_GOOGLE_MAPS_API_KEY=your_key
VITE_GOOGLE_MAPS_MAP_ID=your_map_id
VITE_API_BASE_URL=http://localhost:8080
VITE_WEBSOCKET_URL=ws://localhost:8080/ws
```

Install dependencies and start Vite:

```bash
npm install
npm run dev
```

### 3. Build & Test

```bash
# Backend compile & tests
cd backend && mvn -B test-compile

# Frontend production build
npm run build
```

---

## Security Notes

* `JWT_SECRET` is loaded strictly from environment variables — never hardcoded.
* WebSocket connections (`/ws`) authenticate inbound STOMP frames via `AuthChannelInterceptor`.
* Cross-cutting actions are recorded with Spring AOP audit logging.

---

## License

Licensed under the [MIT License](LICENSE).