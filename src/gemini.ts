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
 * - gemini 자체 JSON에는 { response, stats, error } 구조가 온다.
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

  // 혹시라도 \`\`\`json ... \`\`\` 같은 게 오면 제거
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
