/** Single account for birthday greetings, retries and report groups. */
export const BIRTHDAY_SECTOR = "atendimento" as const;

export function birthdayMessageSector(birthdayLog: unknown, requested: unknown): "atendimento" | "comercial" {
  return birthdayLog ? BIRTHDAY_SECTOR : requested === "comercial" ? "comercial" : "atendimento";
}