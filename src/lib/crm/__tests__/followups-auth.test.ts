import { describe, expect, it, vi } from "vitest";
import { authorizeFollowupRequest } from "../../../../supabase/functions/crm-followups-auto/auth";

describe("follow-up scheduled authorization", () => {
  it("accepts the managed cron credential", () => {
    const verify = vi.fn(() => null);
    expect(authorizeFollowupRequest(new Request("https://example.test"), "internal-test", verify)).toBeNull();
    expect(verify).toHaveBeenCalledOnce();
  });
  it("accepts an internal service bearer", () => {
    const verify = vi.fn(() => new Response(null, { status: 401 }));
    expect(authorizeFollowupRequest(new Request("https://example.test", { headers: { Authorization: "Bearer internal-test" } }), "internal-test", verify)).toBeNull();
    expect(verify).not.toHaveBeenCalled();
  });
  it("rejects an ordinary user instead of permitting approved staff to run scheduled delivery", () => {
    const verify = () => new Response(null, { status: 401 });
    expect(authorizeFollowupRequest(new Request("https://example.test", { headers: { Authorization: "Bearer ordinary-test" } }), "internal-test", verify)?.status).toBe(401);
  });
  it("rejects missing credentials even when the service key is unset", () => {
    expect(authorizeFollowupRequest(new Request("https://example.test"), "", () => new Response(null, { status: 401 }))?.status).toBe(401);
  });
});