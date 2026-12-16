import { NextResponse } from "next/server";
import { z } from "zod";
import { writtenIn } from "@/components/learning/chat-lang";
import { can, PERMISSIONS } from "@/lib/permissions";
import { getViewer } from "@/server/session";
import { firstJson } from "@/server/study-ai";
import { typhoon, TYPHOON_CHAT_MODEL, typhoonConfigured } from "@/server/typhoon";

/**
 * Writes the other language of something an administrator typed in one. The
 * result goes into the form for them to check; nothing is saved here.
 */
export const maxDuration = 60;

const body = z.object({
  texts: z.array(z.string().trim().min(1).max(8000)).min(1).max(12),
  to: z.enum(["en", "th"]),
  /** the field it is for: a name is not translated like a paragraph */
  what: z.string().max(120).default(""),
});

/** Anyone who fills in forms with two languages. */
const MAY = [
  PERMISSIONS.MANAGE_LMS,
  PERMISSIONS.MANAGE_REWARDS,
  PERMISSIONS.MANAGE_CYCLE,
  PERMISSIONS.MANAGE_FRAMEWORK,
  PERMISSIONS.MANAGE_USERS,
  PERMISSIONS.SEND_ANNOUNCEMENTS,
];

export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer || viewer.status === "SUSPENDED" || !MAY.some((p) => can(viewer.permissions, p))) {
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  }
  if (!typhoonConfigured()) return NextResponse.json({ error: "off" }, { status: 503 });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || parsed.data.texts.join("").length > 12_000) {
    return NextResponse.json({ error: "bad" }, { status: 400 });
  }
  const { texts, to, what } = parsed.data;
  const system =
    `You translate the text of a company's learning and HR system into ${to === "th" ? "Thai" : "English"}. ` +
    "Write it the way a careful native writer would: natural, plain and polite, not word for word. " +
    "Keep product names, people's names, code and the technical terms that the trade says in English. " +
    "Keep the line breaks, numbers and lists. A short name stays a short name, with no full stop added. " +
    "Add nothing, explain nothing and answer nothing: a question is translated, not answered. " +
    'Reply with JSON only: {"texts": [one translation for each text, in the same order]}';

  const ask = async () => {
    const res = await typhoon().chat.completions.create(
      {
        model: TYPHOON_CHAT_MODEL,
        temperature: 0.2,
        max_tokens: 6000,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: JSON.stringify({ ...(what ? { field: what } : {}), texts }) },
        ],
      },
      { timeout: 28_000, maxRetries: 0 },
    );
    const out = (firstJson(res.choices[0]?.message?.content ?? "") as { texts?: unknown }).texts;
    if (!Array.isArray(out) || out.length !== texts.length || out.some((t) => typeof t !== "string" || !t.trim())) {
      throw new Error("Not a usable translation.");
    }
    const done = (out as string[]).map((t) => t.trim());
    if (!writtenIn(done.join(" "), to)) throw new Error("Still in the other language.");
    return done;
  };
  try {
    return NextResponse.json({ texts: await ask().catch(ask) });
  } catch {
    return NextResponse.json({ error: "failed" }, { status: 502 });
  }
}
