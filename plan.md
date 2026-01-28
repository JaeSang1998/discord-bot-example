## 구현: Discord 슬래시 커맨드 `/issue` 봇 (TypeScript)

### 폴더 구조

```
discord-issue-bot/
  .env
  package.json
  tsconfig.json
  src/
    register-commands.ts
    bot.ts
    transcript.ts
    gemini.ts
    github.ts

```

### 1) 설치

```bash
mkdir discord-issue-bot && cd discord-issue-bot
npm init -y
npm i discord.js dotenv
npm i -D typescript tsx @types/node
npx tsc --init

```

### 2) `.env`

```bash
DISCORD_TOKEN=...
DISCORD_CLIENT_ID=...
DISCORD_GUILD_ID=...      # 길드(서버) 커맨드 등록용(권장: 실습은 guild scope가 편함)
GITHUB_REPO=owner/repo    # 선택: gh --repo 고정

```

### 3) `src/register-commands.ts` (슬래시 커맨드 등록)

```tsx
import "dotenv/config";
import { REST, Routes, SlashCommandBuilder } from "discord.js";

const commands = [
  new SlashCommandBuilder()
    .setName("issue")
    .setDescription(
      "현재 스레드(또는 지정한 스레드) 대화로 GitHub Issue를 생성합니다.",
    )
    .addStringOption((opt) =>
      opt
        .setName("title")
        .setDescription("이슈 제목(비우면 AI가 생성)")
        .setRequired(false),
    )
    .addIntegerOption((opt) =>
      opt
        .setName("max_messages")
        .setDescription("읽을 최대 메시지 수(기본 300, 최대 1000 권장)")
        .setRequired(false),
    )
    .addStringOption((opt) =>
      opt
        .setName("thread_id")
        .setDescription("일반 채널에서 실행 시: 대상 스레드 ID(선택)")
        .setRequired(false),
    ),
].map((c) => c.toJSON());

async function main() {
  const rest = new REST({ version: "10" }).setToken(process.env.DISCORD_TOKEN!);

  const clientId = process.env.DISCORD_CLIENT_ID!;
  const guildId = process.env.DISCORD_GUILD_ID!;

  // 실습은 Guild 커맨드 등록이 반영이 즉시라서 편함.
  await rest.put(Routes.applicationGuildCommands(clientId, guildId), {
    body: commands,
  });
  console.log("✅ Slash commands registered.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

등록 실행:

```bash
npx tsx src/register-commands.ts

```

### 4) `src/transcript.ts` (스레드 메시지 “넓게” 긁기: 페이지네이션)

```tsx
import type { Message, ThreadChannel, TextBasedChannel } from "discord.js";

export type TranscriptOptions = {
  maxMessages: number; // 100~1000 권장
  includeEmbeds?: boolean;
  includeAttachments?: boolean;
};

function formatMessage(m: Message) {
  const ts = new Date(m.createdTimestamp).toISOString();
  const author = m.author?.username ?? "unknown";
  const content = (m.content ?? "").trim();

  const lines: string[] = [];
  lines.push(`[${ts}] ${author}: ${content || "(내용 없음)"}`);

  // 첨부파일
  if (m.attachments?.size) {
    for (const a of m.attachments.values()) {
      lines.push(`  - 첨부: ${a.name ?? "file"} (${a.url})`);
    }
  }

  // 임베드(간단히)
  if (m.embeds?.length) {
    for (const e of m.embeds) {
      const t = e.title ? `title="${e.title}"` : "";
      const u = e.url ? `url=${e.url}` : "";
      const d = e.description ? `desc="${e.description.slice(0, 120)}..."` : "";
      const meta = [t, u, d].filter(Boolean).join(" ");
      lines.push(`  - embed: ${meta || "(embed)"}`);
    }
  }

  return lines.join("\n");
}

/**
 * ThreadChannel의 메시지를 "maxMessages"까지 과거로 페이지네이션해서 가져온다.
 * discord API 한 번 fetch당 최대 100개 제한이 있으므로 반복 호출한다.
 */
export async function fetchThreadTranscript(
  thread: ThreadChannel,
  opts: TranscriptOptions,
): Promise<string> {
  const maxMessages = Math.min(Math.max(opts.maxMessages, 10), 1000);

  // 안전하게 봇을 스레드에 join (가능할 때만)
  if ("joinable" in thread && thread.joinable) {
    try {
      await thread.join();
    } catch {
      // join 실패해도 fetch는 되는 경우가 많아서 무시
    }
  }

  // starter message(스레드 시작 메시지)도 같이 넣으면 맥락이 좋아짐
  let starterBlock = "";
  try {
    const starter = await thread.fetchStarterMessage();
    if (starter) {
      starterBlock = `---\n[스레드 시작 메시지]\n${formatMessage(starter)}\n---\n`;
    }
  } catch {
    // 무시
  }

  const collected: Message[] = [];
  let before: string | undefined;

  while (collected.length < maxMessages) {
    const batch = await thread.messages.fetch({
      limit: Math.min(100, maxMessages - collected.length),
      ...(before ? { before } : {}),
    });

    if (batch.size === 0) break;

    // discord.js Collection은 최신→과거 순으로 오는 편이라, values()를 그대로 넣고 마지막을 before로 잡는다
    const arr = [...batch.values()];
    collected.push(...arr);
    before = arr[arr.length - 1]?.id;
  }

  // 시간순(오래된→최신) 정렬
  collected.sort((a, b) => a.createdTimestamp - b.createdTimestamp);

  const body = collected.map(formatMessage).join("\n");
  return `# Thread: ${thread.name}\n${starterBlock}${body}`;
}

/**
 * 일반 채널에서 “부모 채널 최근 메시지”까지 참고하고 싶으면 추가 구현 가능.
 * (오늘 실습은 thread 중심)
 */
export async function fetchChannelTail(
  channel: TextBasedChannel,
  limit: number,
): Promise<string> {
  const batch = await channel.messages.fetch({ limit: Math.min(limit, 100) });
  const msgs = [...batch.values()].sort(
    (a, b) => a.createdTimestamp - b.createdTimestamp,
  );
  return msgs.map(formatMessage).join("\n");
}
```

> 스레드의 개념/이벤트/아카이브 처리 등은 discord.js guide에도 정리되어 있다. (Discord.js Guide)

### 5) `src/gemini.ts` (Gemini CLI 헤드리스 실행 + JSON 파싱)

Gemini CLI는 headless mode에서 `--prompt/-p`로 실행 가능하고, `--output-format json`이 가능하다. ([google-gemini.github.io](https://google-gemini.github.io/gemini-cli/docs/cli/headless.html))

````tsx
import { spawn } from "node:child_process";

function run(cmd: string, args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });

    let out = "";
    let err = "";

    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));

    p.on("close", (code) => {
      if (code === 0) return resolve(out.trim());
      reject(new Error(`${cmd} ${args.join(" ")} failed (${code})\n${err}`));
    });

    if (stdin) p.stdin.write(stdin);
    p.stdin.end();
  });
}

/**
 * Gemini CLI headless JSON 출력 파서:
 * - gemini 자체 JSON에는 { response, stats, error } 구조가 온다. :contentReference[oaicite:18]{index=18}
 */
export async function geminiHeadless(prompt: string): Promise<string> {
  const raw = await run("gemini", ["-p", prompt, "--output-format", "json"]);
  const parsed = JSON.parse(raw);
  return (parsed.response ?? "").trim();
}

/**
 * 모델에게 "STRICT JSON(title, body)"를 만들게 해서 파싱한다.
 * 안전하게 코드펜스 제거도 해준다.
 */
export async function generateIssueFromTranscript(
  transcript: string,
  forcedTitle?: string,
): Promise<{ title: string; body: string }> {
  const p = `
너는 시니어 개발 리드다.
아래 Discord 스레드 대화 기록을 바탕으로 GitHub Issue를 생성하라.

요구사항:
- 출력은 반드시 JSON 한 덩어리만. (코드펜스/마크다운 금지)
- JSON 키: title, body
- title: 한 줄, 한국어, 60자 이내
- body: GitHub 마크다운
- body 형식은 아래 템플릿을 따른다.
- 대화에서 나온 오류 메시지/재현 방법/결정사항/할 일 목록을 빠짐없이 포함한다.
- 불확실한 내용은 "추정"이라고 표시한다.
- 서명/푸터/모델 언급 금지.

Issue Body 템플릿:
## 문제 설명
- 배경/맥락:
- 현재 문제:
- 기대 동작:
- 실제 동작:

## 재현 방법
1.
2.
3.

## 추가 정보
- 로그/에러:
- 관련 링크/참고:
- 영향 범위:

## 작업 항목
- [ ]

대화 기록:
${transcript}

${forcedTitle ? `\n추가 지시: title은 반드시 "${forcedTitle}"로 설정한다.` : ""}
`.trim();

  const response = await geminiHeadless(p);

  // 혹시라도 ```json ... ``` 같은 게 오면 제거
  const cleaned = response
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```$/g, "")
    .trim();

  const obj = JSON.parse(cleaned);
  if (!obj.title || !obj.body) {
    throw new Error("Gemini 응답 JSON에 title/body가 없습니다.");
  }
  return { title: obj.title, body: obj.body };
}
````

### 6) `src/github.ts` (gh issue create: stdin 사용)

`gh issue create`는 `--body-file -`로 stdin을 받을 수 있다. ([GitHub CLI](https://cli.github.com/manual/gh_issue_create))

```tsx
import { spawn } from "node:child_process";

function run(cmd: string, args: string[], stdin?: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ["pipe", "pipe", "pipe"] });

    let out = "";
    let err = "";
    p.stdout.on("data", (d) => (out += d.toString()));
    p.stderr.on("data", (d) => (err += d.toString()));

    p.on("close", (code) => {
      if (code === 0) return resolve(out.trim());
      reject(new Error(`${cmd} ${args.join(" ")} failed (${code})\n${err}`));
    });

    if (stdin) p.stdin.write(stdin);
    p.stdin.end();
  });
}

export async function createIssue(title: string, body: string, repo?: string) {
  const args = ["issue", "create", "--title", title, "--body-file", "-"];
  if (repo) args.push("--repo", repo);
  return run("gh", args, body);
}
```

### 7) `src/bot.ts` (메인 봇)

```tsx
import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Events,
  Interaction,
  ThreadChannel,
} from "discord.js";
import { fetchThreadTranscript } from "./transcript";
import { generateIssueFromTranscript } from "./gemini";
import { createIssue } from "./github";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    // 스레드 메시지 읽기/가져오기에 필요
    GatewayIntentBits.GuildMessages,
    // 메시지 content/attachments 등이 비어있지 않게 하려면 필요할 수 있음 :contentReference[oaicite:20]{index=20}
    GatewayIntentBits.MessageContent,
  ],
});

client.on(Events.InteractionCreate, async (interaction: Interaction) => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName !== "issue") return;

  await interaction.deferReply({ ephemeral: true });

  const forcedTitle = interaction.options.getString("title") ?? undefined;
  const maxMessages = interaction.options.getInteger("max_messages") ?? 300;
  const threadId = interaction.options.getString("thread_id") ?? undefined;

  try {
    let thread: ThreadChannel | null = null;

    // 1) 스레드 안에서 실행
    if (interaction.channel?.isThread()) {
      thread = interaction.channel as ThreadChannel;
    }

    // 2) 일반 채널에서 thread_id로 지정
    if (!thread && threadId) {
      const ch = interaction.channel;
      if (!ch || !("threads" in ch)) {
        throw new Error(
          "이 채널에서는 thread_id로 스레드를 가져올 수 없습니다.",
        );
      }
      // ThreadManager#fetch: 스레드 ID로 가져오기 :contentReference[oaicite:21]{index=21}
      const fetched = await ch.threads.fetch(threadId);
      if (!fetched)
        throw new Error("해당 thread_id의 스레드를 찾지 못했습니다.");
      thread = fetched;
    }

    if (!thread) {
      throw new Error("스레드 안에서 실행하거나 thread_id를 지정해 주세요.");
    }

    const transcript = await fetchThreadTranscript(thread, { maxMessages });

    const { title, body } = await generateIssueFromTranscript(
      transcript,
      forcedTitle,
    );

    const url = await createIssue(title, body, process.env.GITHUB_REPO);

    await interaction.editReply(`✅ Issue 생성 완료: ${url}`);
  } catch (e: any) {
    await interaction.editReply(`❌ 실패: ${e.message}`);
  }
});

client.login(process.env.DISCORD_TOKEN);
```

실행:

```bash
npx tsx src/bot.ts

```
