import { describe, expect, it } from "vitest";
import { BIRTHDAY_SECTOR, birthdayMessageSector } from "../../supabase/functions/_shared/birthday-routing";
import { secretNames } from "../../supabase/functions/_shared/zapi-client";

describe("Birthday Office routing", () => {
  it("uses Office credentials for automatic and manual greetings", () => {
    expect(BIRTHDAY_SECTOR).toBe("atendimento");
    expect(secretNames(BIRTHDAY_SECTOR)).toEqual({ instanceId: "ZAPI_INSTANCE_ID", token: "ZAPI_TOKEN", clientToken: "ZAPI_CLIENT_TOKEN" });
  });
  it("routes birthday retries from old Commercial clients to Office", () => {
    expect(birthdayMessageSector({ sentType: "manual" }, "comercial")).toBe("atendimento");
  });
  it("keeps non-birthday Commercial messages on Commercial", () => {
    expect(birthdayMessageSector(undefined, "comercial")).toBe("comercial");
  });
});