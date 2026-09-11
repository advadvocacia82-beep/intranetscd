import { describe, expect, it } from "vitest";
import { mergeWhatsAppMessagePages, type WMessage } from "@/hooks/useWhatsapp";

const message = (id: string, created_at: string): WMessage => ({
  id,
  conversation_id: "conversation",
  user_id: "user",
  message_type: "text",
  content: id,
  is_from_contact: true,
  is_ai_response: false,
  zapi_message_id: id,
  status: "delivered",
  channel: "whatsapp",
  channel_message_id: null,
  created_at,
});

describe("mergeWhatsAppMessagePages", () => {
  it("une páginas, remove duplicatas e mantém a ordem cronológica", () => {
    const result = mergeWhatsAppMessagePages(
      [message("b", "2026-09-11T20:01:00Z"), message("c", "2026-09-11T20:02:00Z")],
      [message("a", "2026-09-11T20:00:00Z"), message("b", "2026-09-11T20:01:00Z")],
    );
    expect(result.map((item) => item.id)).toEqual(["a", "b", "c"]);
  });
});