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
 * 일반 채널에서 "부모 채널 최근 메시지"까지 참고하고 싶으면 추가 구현 가능.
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
