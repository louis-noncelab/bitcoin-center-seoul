import { getCommerceSettings } from "@/server/commerce/settings";
import { prisma, disconnectDatabase } from "@/server/db";
import { enqueue } from "@/server/email";

async function main() {
  const usage = process.argv[2];
  if (!usage || !/^(unknown|[0-9]{1,3})$/.test(usage)) throw new Error("Invalid web memory reading");
  const { notificationEmail } = await getCommerceSettings();
  const message = usage === "unknown" ? "웹 서비스의 메모리 사용량 또는 한도를 읽을 수 없습니다."
    : `웹 서비스의 메모리가 한도의 ${usage}%에 도달했습니다.`;
  const hour = new Date().toISOString().slice(0, 13);
  await prisma.$transaction(tx => enqueue(tx, `host:memory:${hour}`, notificationEmail, "ko", "host.memory", {
    title: "비트코인센터 서울 웹 메모리 경보", message,
  }));
}

main().catch(() => { console.error("host.memory_alert_failed"); process.exitCode = 1; }).finally(disconnectDatabase);
