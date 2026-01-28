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
