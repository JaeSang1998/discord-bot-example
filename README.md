# Discord Issue Bot

Discord 스레드 대화를 읽어 Gemini CLI로 요약 후 GitHub Issue를 자동 생성하는 슬래시 커맨드 봇

## 기능

- `/issue` 슬래시 커맨드로 스레드 대화를 GitHub Issue로 변환
- Gemini AI가 대화 내용을 분석하여 이슈 제목과 본문 자동 생성
- 최대 1000개 메시지까지 페이지네이션 지원

## 사전 요구사항

- Node.js 18+
- [Gemini CLI](https://github.com/google-gemini/gemini-cli) 설치 및 인증
- [GitHub CLI](https://cli.github.com/) 설치 및 로그인 (`gh auth login`)
- Discord Bot 생성 ([Discord Developer Portal](https://discord.com/developers/applications))

## 설치

```bash
npm install
```

## 환경 변수 설정

```bash
cp .env.example .env
```

`.env` 파일 편집:

```env
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_client_id
DISCORD_GUILD_ID=your_guild_id
GITHUB_REPO=owner/repo
```

## 실행

### 1. 슬래시 커맨드 등록

```bash
npm run register
```

### 2. 봇 실행

```bash
npm run start
```

## 사용법

### 스레드 안에서 실행

```
/issue
```

### 옵션

| 옵션 | 설명 |
|------|------|
| `title` | 이슈 제목 (비우면 AI가 생성) |
| `max_messages` | 읽을 최대 메시지 수 (기본 300) |
| `thread_id` | 일반 채널에서 실행 시 대상 스레드 ID |

## 프로젝트 구조

```
src/
├── bot.ts                 # 메인 봇 로직
├── register-commands.ts   # 슬래시 커맨드 등록
├── transcript.ts          # 스레드 메시지 수집
├── gemini.ts              # Gemini CLI 연동
└── github.ts              # GitHub CLI 연동
```
