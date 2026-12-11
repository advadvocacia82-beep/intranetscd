/** Scheduled delivery accepts only the managed cron credential or an internal service caller. */
export function authorizeFollowupRequest(
  request: Request,
  serviceKey: string,
  verifyCron: (request: Request) => Response | null,
): Response | null {
  const bearer = /^Bearer ([^\s,]+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (serviceKey && bearer === serviceKey) return null;
  return verifyCron(request);
}