import { describe, expect, it } from "vitest";
import { BIRTHDAY_SECTOR, birthdayMessageSector } from "../../supabase/functions/_shared/birthday-routing";

describe("Birthday Office routing", () => {
  it("uses Office for automatic and manual greetings", () => {
    expect(BIRTHDAY_SECTOR).toBe("atendimento");
    expect(birthdayMessageSector({ sentType: "automatic" }, "comercial")).toBe("atendimento");
  });
  it("routes birthday retries from old Commercial clients to Office", () => {
    expect(birthdayMessageSector({ sentType: "manual" }, "comercial")).toBe("atendimento");
  });
  it("keeps non-birthday Commercial messages on Commercial", () => {
    expect(birthdayMessageSector(undefined, "comercial")).toBe("comercial");
  });
});