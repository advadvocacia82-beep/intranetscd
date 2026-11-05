# ScD Connect — Claude Code

## Status
React/Vite existing app preserved (not Next.js). Managed OAuth authorization server enabled with DCR and existing managed auth. MCP SDK catalog extracted; publication remains required. No financial transaction, message or destructive test was performed. No deployment or publication performed in this change.

## Connect after publication
Obtain the MCP endpoint from the app's Agent integrations panel after publication. Do not use the frontend URL as the MCP URL or paste session tokens.

```bash
claude mcp add --transport http scd-connect <MCP_ENDPOINT_FROM_AGENT_INTEGRATIONS>
```
Run `/mcp` in Claude Code and complete OAuth in the browser. Sign in with the existing approved intranet account and review the consent. Revoke the connection through the client/account authorization controls. Credentials are not in configuration files.
Official reference: https://code.claude.com/docs/en/mcp

## Tools
- `list_clients`, `list_processes`, `list_tasks`, `list_contracts`: selected existing local fields, pagination and RLS.
- `list_transactions`: revenue/expense filters, excludes logically deleted rows.
- `list_charges`, `list_financial_clients`: local financial cache and sync dates.
- `consult_asaas`: bounded live balance, customers, payments, existing payment, boleto identification field and PIX QR. Uses configured server-side Asaas API client. No generic path/method/body proxy.
- `financial_report`: RLS-scoped totals by due-date period, not a bank reconciliation report. Paid/received subset is shown separately.
- `request_financial_operation`: prepare boleto/PIX for an existing unpaid revenue linked to verified ADVBox client, update active charge, cancel/delete individual unpaid charge. Requires caller financial operator/manager; cancel/delete requires manager. Use a stable UUID `request_key` for retries.
- `get_operation_status`: read request status/result, no execution.

## Human authorization
Every financial write only creates an immutable request expiring after 30 minutes. Sueli personally opens **Integrações → Autorizações MCP**, reviews exact record, amount, due date and client, then authorizes or rejects. Database verifies her immutable account ID and protected admin role; OAuth client tokens cannot decide, even if they belong to Sueli. Row locking ensures one execution claim. Create inputs are derived from existing records and rechecked against approved snapshot before invoking the existing charge function. Provider unpaid status is checked before updating/canceling. DELETE is provider individual-payment cancellation, not refund or subscription cancellation. Local history is preserved.

Requests with unconfirmed outcomes become `uncertain`; never automatically retry. Check Asaas and local synchronization before submitting a different request. A request stuck `executing` after a function timeout also requires reconciliation; no automatic replay.

Existing asymmetric signing is already active; no signing migration was needed. Existing managed backend and user authentication were already present; only OAuth server/DCR were newly activated. Auxiliary Asaas functions and MCP hosting remain un-deployed pending explicit authorization.

## Security boundaries and exclusions
Caller JWT validated against canonical issuer, authenticated audience and OAuth client claim. RLS stays unchanged, no service-role clients in MCP source. Financial tools check live financial permissions. Audit rows store actor, client, tool, outcome and time, not arguments/results/secrets. Operation payloads are private and read only by requester or admin. No SQL arbitrary tools, credential exports, HR/private messages, arbitrary API calls, transfers, refunds, recurring/subscription deletion, or generic CRUD are exposed. "All intranet functionality" is NOT enabled: each additional capability needs a permission/security review before inclusion. Existing Asaas handlers remain untouched; new boundary performs stricter permission checks before reuse.

## Examples
- “Consulte os pagamentos de hoje”: use Fortaleza date and `consult_asaas` payments with `paymentDate` filter; follow `hasMore` paging.
- “Gere um boleto para João”: search verified client; reject ambiguous name; find exact unpaid revenue; request creation with its UUID and BOLETO; wait for Sueli.
- “Cancele esta cobrança”: exact payment ID + reason, prepare request; wait for Sueli.
- “Relatório financeiro”: explicit date interval; totals from local ledger by due date; separately consult Asaas if bank/provider reconciliation is wanted.

## Validation
Tests cover OAuth return-path safety, missing OAuth client, approval/financial access, creation from existing records only, no arbitrary/manual paid operations, valid dates, no tool self-approval and SQL claim/master-user/expiry guards. No real financial writes tested. End-to-end external OAuth, valid approve/deny and real Asaas read require published MCP and separately authorized function deployment; remain unverified until then. Missing/invalid consent routes and signed-in UI are locally testable.
