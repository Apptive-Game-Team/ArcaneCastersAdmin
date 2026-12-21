# ArcaneCasters Admin

![Java](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square) ![Spring Boot](https://img.shields.io/badge/Spring%20Boot-5B912D?style=flat-square&logo=springboot&logoColor=white) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white) ![Thymeleaf](https://img.shields.io/badge/Thymeleaf-005F0F?style=flat-square&logo=thymeleaf&logoColor=white)

**ArcaneCasters**의 게임 콘텐츠와 서버 상태를 관리하는 운영 도구

[전체 프로젝트](https://github.com/Apptive-Game-Team/ArcaneCasters) · [게임 플레이](https://theevilent.itch.io/arcane-casters) · [아키텍처](#시스템-아키텍처) · [핵심 설계](#핵심-설계) · [시작하기](#시작하기) · [테스트](#테스트)

## 시스템 아키텍처

![게임 콘텐츠와 서버 상태를 관리하는 운영 도구와 연동 서비스](docs/architecture/admin-system.svg)

- **콘텐츠 편집** — [관리 화면](src/main/resources/templates)에서 마법, 게임 오브젝트, 퀘스트 설정 변경
- **설정 반영** — 공용 게임 DB에 변경 사항 저장 후 [게임 서버에 캐시 무효화 요청](src/main/java/com/wordonline/admin/service/ServerService.java)
- **[서버 상태](src/main/java/com/wordonline/admin/controller/ServerStatusController.java)** — 서버별 세션 수 조회 및 목표 봇 세션 수 조정

## 핵심 설계

- **[인증](src/main/java/com/wordonline/admin/security/AccountJwksDecoder.java)** — `servers` 테이블에서 계정 서버 주소를 조회하고 JWKS로 JWT 검증
- **[게임 DB](https://github.com/Apptive-Game-Team/ArcaneCastersDatabase)** — 로비·게임 서버와 데이터 공유, 스키마 변경은 DB 저장소에서 관리

## 시작하기

- **개발 환경** — JDK 21, PostgreSQL, 계정 서버, 게임 서버
- **[서버 설정](src/main/resources/application.yml)** — 환경 변수

| 용도 | 환경 변수 |
| --- | --- |
| 관리 서버 | `PORT` (기본값 `8080`) |
| PostgreSQL | `DATABASE_URL` (JDBC), `DATABASE_USER`, `DATABASE_PW` |
| 서버 간 인증 | `JWT_FILE_PATH` |

```bash
./gradlew bootRun
```

## 테스트

```bash
./gradlew test
```

---

**ArcaneCasters** · [Overview](https://github.com/Apptive-Game-Team/ArcaneCasters) · [Client](https://github.com/Apptive-Game-Team/ArcaneCastersClient) · [Game](https://github.com/Apptive-Game-Team/ArcaneCastersGameRust) · [Lobby](https://github.com/Apptive-Game-Team/ArcaneCastersLobby) · [Account](https://github.com/Apptive-Game-Team/AccountServer) · **Admin** · [Website](https://github.com/Apptive-Game-Team/theevilent) · [Database](https://github.com/Apptive-Game-Team/ArcaneCastersDatabase)
