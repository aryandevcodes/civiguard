# CiviGuard - Public Safety Management Platform

A full-stack app for reporting and managing public safety incidents, with three roles: citizen, officer and admin.

## Features

- Incident reporting and management, with officer assignment
- Alerts, notifications and live updates over WebSocket
- Google Maps views with crime locations, heatmaps and geofences
- Patrol routes, patrol vehicles and officer shifts
- Analytics and reports
- JWT authentication with role-based access
- Audit logging with Spring AOP
- OpenAPI documentation

## Tech stack

- **Backend:** Java 21, Spring Boot 3.3.0, Spring Security, Spring Data JPA, PostgreSQL, Maven
- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS, shadcn/ui

## Run locally

You need Java 21, Maven, Node.js and PostgreSQL. Set your database details in `backend/src/main/resources/application-dev.yml`.

Backend (runs on http://localhost:8080/api):

```bash
cd backend
export JWT_SECRET="$(openssl rand -base64 64 | tr -d '\n')"
mvn spring-boot:run
```

Frontend:

```bash
npm install
npm run dev
```

Frontend settings go in `.env`:

```env
VITE_GOOGLE_MAPS_API_KEY=your_key
VITE_GOOGLE_MAPS_MAP_ID=your_map_id
VITE_API_BASE_URL=http://localhost:8080
VITE_WEBSOCKET_URL=ws://localhost:8080/ws
```

## License

MIT
