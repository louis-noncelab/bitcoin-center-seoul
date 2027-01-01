import { Resolver } from "node:dns/promises";
import { z } from "zod";

const singleLine = (max: number) => z.string().trim().min(1).max(max).refine((value) => !/[\r\n\u0000-\u001f\u007f]/.test(value));

export const collaborationSchema = z.strictObject({
  locale: z.enum(["ko", "en"]),
  type: z.enum(["event", "content", "community", "other"]),
  name: singleLine(80),
  email: z.email().max(254).refine((value) => !/[\r\n]/.test(value)),
  organization: z.string().trim().max(120).refine((value) => !/[\r\n\u0000-\u001f\u007f]/.test(value)),
  message: z.string().trim().min(10).max(3000).refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)),
  consent: z.literal(true),
});

const resolver = new Resolver({ timeout: 3_000, tries: 1 });

/**
 * False only when DNS answers that the domain takes no mail: it does not exist, has no MX (also
 * typos such as gmial.com) or publishes the RFC 7505 null MX (example.com). A DNS outage returns
 * true so it cannot cost a real proposal. This does not prove the mailbox itself exists.
 */
export async function domainAcceptsMail(email: string): Promise<boolean> {
  try {
    const records = await resolver.resolveMx(email.slice(email.lastIndexOf("@") + 1));
    return records.some(({ exchange }) => exchange !== "");
  } catch (error) {
    return !(error instanceof Error && "code" in error && (error.code === "ENOTFOUND" || error.code === "ENODATA"));
  }
}
