import { describe, expect, it } from "vitest";
import { extractMentionedUserIds } from "./NotesWithMentions";

const perfis = [
  { user_id: "u1", full_name: "Maria Silva" },
  { user_id: "u2", full_name: "João Pedro" },
  { user_id: "u3", full_name: "Maria" },
] as any[];

describe("extractMentionedUserIds", () => {
  it("reconhece nome composto e acento", () => {
    expect(extractMentionedUserIds("Oi @Maria Silva, veja isso", perfis).sort()).toEqual(["u1", "u3"].sort());
    expect(extractMentionedUserIds("@João Pedro confirma?", perfis)).toEqual(["u2"]);
  });
  it("não confunde prefixo de outra palavra", () => {
    expect(extractMentionedUserIds("@Mariana", perfis)).toEqual([]);
  });
  it("sem menção, nada", () => {
    expect(extractMentionedUserIds("sem menção", perfis)).toEqual([]);
  });
});
