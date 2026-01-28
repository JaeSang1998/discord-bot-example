import "dotenv/config";
import {
  Client,
  GatewayIntentBits,
  Events,
  Interaction,
  ThreadChannel,
} from "discord.js";
import { fetchThreadTranscript } from "./transcript.js";
import { generateIssueFromTranscript } from "./gemini.js";
import { createIssue } from "./github.js";

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    // 스레드 메시지 읽기/가져오기에 필요
    GatewayIntentBits.GuildMessages,
    // 메시지 content/attachments 등이 비어있지 않게 하려면 필요할 수 있음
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
      // ThreadManager#fetch: 스레드 ID로 가져오기
      const fetched = await ch.threads.fetch(threadId);
      if (!fetched)
        throw new Error("해당 thread_id의 스레드를 찾지 못했습니다.");
      thread = fetched as ThreadChannel;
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
  } catch (e: unknown) {
    const message = e instanceof Error ? e.message : String(e);
    await interaction.editReply(`❌ 실패: ${message}`);
  }
});

client.once(Events.ClientReady, (c) => {
  console.log(`✅ Logged in as ${c.user.tag}`);
});

client.login(process.env.DISCORD_TOKEN);
