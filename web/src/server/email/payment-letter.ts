import "server-only";
import type { Tx } from "@/server/db";
import { getServerConfig } from "@/server/config";
import { paidOnlineSessions } from "@/server/events";
import { getCommerceSettings } from "@/server/commerce/settings";
import { enqueue } from "@/server/email";
import { acceptedContractCopy } from "./contract-copy";
import { purchaseKind, ticketEventId } from "@/lib/commerce-kind";

type Locale = "ko" | "en";
type Unit = "KRW" | "SATS" | "BTC";
type Item = { readonly titleKo: string; readonly titleEn: string; readonly quantity: number; readonly sku?: string };
type OrderMail = {
  readonly contractAcceptance?: unknown;
  readonly id: string;
  readonly status: string;
  readonly amountSats: bigint;
  readonly amountKrw: bigint | null;
  readonly confirmationCode: string | null;
  readonly fulfillment: "PICKUP" | "DOMESTIC" | "INTERNATIONAL";
  readonly items: readonly Item[];
};

const fulfillment = {
  ko: { PICKUP: "센터 수령", DOMESTIC: "국내 배송", INTERNATIONAL: "해외 배송" },
  en: { PICKUP: "Pickup at the center", DOMESTIC: "Delivery in Korea", INTERNATIONAL: "International shipping" },
} as const;

const paidLead = {
  PICKUP: ["결제가 확인되었습니다. 아래 주문 페이지에서 수령 준비가 끝났는지 확인해 주세요.", "Payment is confirmed. Check the order page below to see when it is ready for pickup."],
  DOMESTIC: ["결제가 확인되었습니다. 국내 배송을 준비합니다. 아래 페이지에서 주문 상태를 확인해 주세요.", "Payment is confirmed. We will prepare delivery in Korea. Check your order status on the page below."],
  INTERNATIONAL: ["결제가 확인되었습니다. 해외 배송을 준비합니다. 아래 페이지에서 주문 상태를 확인해 주세요.", "Payment is confirmed. We will prepare international shipping. Check your order status on the page below."],
  MEETUP: ["예약 결제가 확인되어 자리가 확정되었습니다. 아래 페이지에서 행사 정보를 확인해 주세요.", "Your reservation payment is confirmed and your seat is secured. Check the event details on the page below."],
  ONLINE_MEETUP: ["예약 결제가 확인되어 자리가 확정되었습니다. 아래 온라인 참여 링크와 안내를 확인해 주세요.", "Your reservation payment is confirmed and your seat is secured. Use the online join link and instructions below."],
} as const;

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character] ?? character);
}

function formatAmount(unit: Unit, amountSats: bigint, amountKrw: bigint | null, locale: Locale): string {
  const language = locale === "ko" ? "ko-KR" : "en-GB";
  if (unit === "KRW" && amountKrw !== null) {
    return new Intl.NumberFormat(language, { style: "currency", currency: "KRW", maximumFractionDigits: 0 }).format(amountKrw);
  }
  if (unit === "BTC") {
    const whole = amountSats / 100_000_000n;
    const fraction = (amountSats % 100_000_000n).toString().padStart(8, "0").replace(/0+$/, "");
    return `${fraction ? `${whole.toString()}.${fraction}` : whole.toString()} BTC`;
  }
  return `${new Intl.NumberFormat(language).format(amountSats)} sats`;
}

type OnlineJoin = { readonly url: string; readonly note: string; readonly noteEn: string };

export function buildPaymentLetter(locale: Locale, order: OrderMail, url: string, unit: Unit, origin: string, joins: readonly OnlineJoin[] = []) {
  const ko = locale === "ko";
  const index = ko ? 0 : 1;
  const purchase = purchaseKind(order.items);
  const meetup = purchase !== "goods";
  const meetupOnly = purchase === "meetup";
  const freeRegistration = meetupOnly && order.amountSats === 0n;
  const subject = freeRegistration ? (ko ? "무료 행사 신청이 확정되었습니다" : "Your free event registration is confirmed")
    : meetupOnly ? (ko ? "예약 결제가 확인되었습니다" : "Your reservation payment is confirmed")
    : (ko ? "결제가 확인되었습니다" : "Your payment is confirmed");
  const meetupLead = paidLead[joins.length ? "ONLINE_MEETUP" : "MEETUP"][index];
  const lead = freeRegistration ? (ko ? "자리가 확정되었습니다. 아래에서 행사 정보를 확인해 주세요." : "Your seat is confirmed. Check the event details below.")
    : [meetupOnly ? "" : paidLead[order.fulfillment][index], meetup ? meetupLead : ""].filter(Boolean).join(" ");
  const action = freeRegistration ? (ko ? "신청 확인 열기" : "Open registration confirmation")
    : (ko ? (meetupOnly ? "예약 확인 열기" : "결제 확인 열기") : "Open confirmation");
  const amount = freeRegistration ? (ko ? "무료" : "Free") : formatAmount(unit, order.amountSats, order.amountKrw, locale);
  const place = meetupOnly ? (joins.length ? (ko ? "온라인 밋업" : "Online meetup") : (ko ? "밋업 참여" : "Meetup attendance")) : fulfillment[locale][order.fulfillment];
  const rows = order.items.map((item) => {
    const title = ko ? item.titleKo || item.titleEn : item.titleEn || item.titleKo;
    const attendee = ticketEventId(item.sku) !== null;
    const quantity = ko ? `${item.quantity}${attendee ? "명" : "개"}` : attendee ? `${item.quantity} attendee${item.quantity === 1 ? "" : "s"}` : `Qty ${item.quantity}`;
    return { title, quantity };
  });
  const contractCopy = acceptedContractCopy(order.contractAcceptance);
  const plain = [
    ko ? "비트코인 센터 서울" : "Bitcoin Center Seoul",
    subject,
    lead,
    `${ko ? "금액" : "Amount"}: ${amount}`,
    `${meetupOnly ? (ko ? "참여" : "Attendance") : (ko ? "수령 및 배송" : "Fulfillment")}: ${place}`,
    ...rows.map((row) => `${row.title}, ${row.quantity}`),
    `${meetupOnly ? (ko ? "신청 번호" : "Registration") : (ko ? "주문 번호" : "Order")}: ${order.id}`,
    url,
    ...joins.flatMap((join) => [`${ko ? "온라인 참여" : "Join online"}: ${join.url}`, ko ? join.note : join.noteEn || join.note].filter(Boolean)),
    ...(contractCopy ? [contractCopy] : []),
  ].join("\n\n");
  const font = "'Pretendard Variable','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
  const itemRows = rows.map((row) => `<tr><td style="padding:14px 0;border-top:1px solid #d8dcd3;font-size:16px;line-height:1.5;color:#20211f;">${escapeHtml(row.title)}</td><td style="padding:14px 0;border-top:1px solid #d8dcd3;font-size:16px;line-height:1.5;color:#62675f;text-align:right;white-space:nowrap;">${escapeHtml(row.quantity)}</td></tr>`).join("");
  const html = `<!DOCTYPE html><html lang="${locale}"><body style="margin:0;background:#fafaf8;color:#20211f;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafaf8;"><tr><td align="center" style="padding:40px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 0 28px;border-top:4px solid #ff7609;font-family:${font};">
<img src="${escapeHtml(origin)}/brand/bcs-horizontal-color.png" width="168" height="48" alt="${ko ? "비트코인 센터 서울" : "Bitcoin Center Seoul"}" style="display:block;width:168px;height:auto;border:0;">
</td></tr>
<tr><td style="font-family:${font};">
<p style="margin:0;font-size:15px;line-height:1.5;color:#62675f;">${freeRegistration ? (ko ? "신청 확인" : "Registration") : (ko ? "결제 안내" : "Payment")}</p>
<h1 style="margin:8px 0 0;font-size:32px;line-height:1.25;font-weight:600;letter-spacing:-0.035em;">${escapeHtml(subject)}</h1>
<p style="margin:16px 0 0;max-width:38em;font-size:17px;line-height:1.75;color:#20211f;">${escapeHtml(lead)}</p>
</td></tr>
<tr><td style="padding:28px 0 0;font-family:${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f1ec;border-radius:12px;"><tr><td style="padding:22px 24px;">
<p style="margin:0;font-size:15px;line-height:1.5;color:#62675f;">${freeRegistration ? (ko ? "참가비" : "Registration") : (ko ? "결제 금액" : "Amount")}</p>
<p style="margin:4px 0 0;font-size:36px;line-height:1.15;font-weight:600;letter-spacing:-0.035em;">${escapeHtml(amount)}</p>
<p style="margin:10px 0 0;font-size:16px;line-height:1.5;color:#20211f;">${escapeHtml(place)}</p>
</td></tr></table>
</td></tr>
<tr><td style="padding:8px 0 0;font-family:${font};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRows}</table></td></tr>
<tr><td style="padding:28px 0 0;font-family:${font};">
<a href="${escapeHtml(url)}" style="display:inline-block;background:#e2e6dc;color:#20211f;text-decoration:none;border-radius:8px;padding:14px 22px;font-size:16px;line-height:1.5;font-weight:500;">${escapeHtml(action)}</a>
${joins.map((join) => `<p style="margin:16px 0 0;"><a href="${escapeHtml(join.url)}" style="display:inline-block;background:#20211f;color:#fafaf8;text-decoration:none;border-radius:8px;padding:14px 22px;font-size:16px;line-height:1.5;font-weight:500;">${ko ? "온라인 참여" : "Join online"}</a></p>${(ko ? join.note : join.noteEn || join.note) ? `<p style="margin:8px 0 0;font-size:15px;line-height:1.6;color:#62675f;">${escapeHtml(ko ? join.note : join.noteEn || join.note)}</p>` : ""}`).join("")}
</td></tr>
<tr><td style="padding:28px 0 0;border-top:1px solid #d8dcd3;font-family:${font};">
<p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#62675f;">${meetupOnly ? (ko ? "신청 번호" : "Registration") : (ko ? "주문 번호" : "Order")} ${escapeHtml(order.id)}<br><a href="${escapeHtml(url)}" style="color:#32699f;text-decoration:underline;">${escapeHtml(url)}</a></p>
<p style="margin:16px 0 0;font-size:14px;line-height:1.6;color:#62675f;">${ko ? "비트코인 센터 서울, 서울 마포구" : "Bitcoin Center Seoul, Mapo, Seoul"}</p>
</td></tr>
${contractCopy ? `<tr><td style="padding:24px 0;font-family:${font};"><pre style="margin:0;white-space:pre-wrap;overflow-wrap:anywhere;font-family:inherit;font-size:14px;line-height:1.7;color:#20211f;">${escapeHtml(contractCopy)}</pre></td></tr>` : ""}
</table></td></tr></table></body></html>`;
  return { subject, text: plain, html };
}

type OperatorKind = "operator.created" | "operator.paid";
type OperatorContact = { readonly name: string; readonly email: string; readonly phone: string; readonly address: string };

const operatorCopy = {
  "operator.created": {
    subject: "새 주문이 들어왔습니다",
    lead: "결제가 끝나기 전입니다. 고객이 결제를 마치면 한 통 더 갑니다.",
    action: "주문 관리 열기",
  },
  "operator.paid": {
    subject: "주문 결제가 확인되었습니다",
    lead: "입금이 확인되었습니다. 수령이나 배송을 진행하면 됩니다.",
    action: "주문 관리 열기",
  },
} as const;

export function buildOperatorLetter(order: OrderMail, contact: OperatorContact, url: string, unit: Unit, origin: string, kind: OperatorKind) {
  const meetup = purchaseKind(order.items) === "meetup";
  const freeRegistration = meetup && order.amountSats === 0n;
  const base = operatorCopy[kind];
  const context = freeRegistration && kind === "operator.paid"
    ? { ...base, subject: "무료 밋업 신청이 확정되었습니다", lead: "결제 없이 자리가 확정되었습니다. 참석 인원을 확인하면 됩니다." }
    : meetup && kind === "operator.created"
    ? { ...base, subject: "새 밋업 예약이 들어왔습니다" }
    : meetup && kind === "operator.paid"
      ? { ...base, subject: "밋업 예약 결제가 확인되었습니다", lead: "입금이 확인되었습니다. 참석 인원을 확인하면 됩니다." }
      : base;
  const text = { ...context, action: meetup ? "신청 관리 열기" : context.action };
  const amount = freeRegistration ? "무료" : formatAmount(unit, order.amountSats, order.amountKrw, "ko");
  const place = meetup ? "밋업 참여" : fulfillment.ko[order.fulfillment as keyof typeof fulfillment.ko] ?? order.fulfillment;
  const rows = order.items.map((item) => ({ title: item.titleKo || item.titleEn, quantity: `${item.quantity}${ticketEventId(item.sku) !== null ? "명" : "개"}` }));
  const contacts = [
    ["이름", contact.name],
    ["이메일", contact.email],
    ["전화", contact.phone],
    ...(contact.address ? [["주소", contact.address] as const] : []),
  ];
  const plain = [
    "비트코인 센터 서울",
    text.subject,
    text.lead,
    `금액: ${amount}`,
    `${meetup ? "참여" : "수령"}: ${place}`,
    ...contacts.map(([label, value]) => `${label}: ${value}`),
    ...rows.map((row) => `${row.title}, ${row.quantity}`),
    `${meetup ? "신청 번호" : "주문 번호"}: ${order.id}`,
    url,
  ].join("\n\n");
  const font = "'Pretendard Variable','Apple SD Gothic Neo','Malgun Gothic',sans-serif";
  const contactRows = contacts.map(([label, value]) => `<tr><td style="padding:6px 0;font-size:15px;line-height:1.5;color:#62675f;width:72px;">${escapeHtml(label)}</td><td style="padding:6px 0;font-size:15px;line-height:1.5;color:#20211f;">${escapeHtml(value)}</td></tr>`).join("");
  const itemRows = rows.map((row) => `<tr><td style="padding:14px 0;border-top:1px solid #d8dcd3;font-size:16px;line-height:1.5;color:#20211f;">${escapeHtml(row.title)}</td><td style="padding:14px 0;border-top:1px solid #d8dcd3;font-size:16px;line-height:1.5;color:#62675f;text-align:right;white-space:nowrap;">${escapeHtml(row.quantity)}</td></tr>`).join("");
  const html = `<!DOCTYPE html><html lang="ko"><body style="margin:0;background:#fafaf8;color:#20211f;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#fafaf8;"><tr><td align="center" style="padding:40px 20px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;">
<tr><td style="padding:0 0 28px;border-top:4px solid ${kind === "operator.paid" ? "#ff7609" : "#32699f"};font-family:${font};">
<img src="${escapeHtml(origin)}/brand/bcs-horizontal-color.png" width="168" height="48" alt="비트코인 센터 서울" style="display:block;width:168px;height:auto;border:0;">
</td></tr>
<tr><td style="font-family:${font};">
<p style="margin:0;font-size:15px;line-height:1.5;color:#62675f;">관리자 알림</p>
<h1 style="margin:8px 0 0;font-size:32px;line-height:1.25;font-weight:600;letter-spacing:-0.035em;">${escapeHtml(text.subject)}</h1>
<p style="margin:16px 0 0;max-width:38em;font-size:17px;line-height:1.75;">${escapeHtml(text.lead)}</p>
</td></tr>
<tr><td style="padding:28px 0 0;font-family:${font};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f0f1ec;border-radius:12px;"><tr><td style="padding:22px 24px;">
<p style="margin:0;font-size:15px;line-height:1.5;color:#62675f;">${freeRegistration ? "참가비" : "결제 금액"}</p>
<p style="margin:4px 0 0;font-size:36px;line-height:1.15;font-weight:600;letter-spacing:-0.035em;">${escapeHtml(amount)}</p>
<p style="margin:10px 0 0;font-size:16px;line-height:1.5;">${escapeHtml(place)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:14px;">${contactRows}</table>
</td></tr></table>
</td></tr>
<tr><td style="padding:8px 0 0;font-family:${font};"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRows}</table></td></tr>
<tr><td style="padding:28px 0 0;font-family:${font};">
<a href="${escapeHtml(url)}" style="display:inline-block;background:#e2e6dc;color:#20211f;text-decoration:none;border-radius:8px;padding:14px 22px;font-size:16px;line-height:1.5;font-weight:500;">${escapeHtml(text.action)}</a>
</td></tr>
<tr><td style="padding:28px 0 0;border-top:1px solid #d8dcd3;font-family:${font};">
<p style="margin:20px 0 0;font-size:14px;line-height:1.6;color:#62675f;">${meetup ? "신청 번호" : "주문 번호"} ${escapeHtml(order.id)}<br><a href="${escapeHtml(url)}" style="color:#32699f;text-decoration:underline;">${escapeHtml(url)}</a></p>
<p style="margin:16px 0 0;font-size:14px;line-height:1.6;color:#62675f;">비트코인 센터 서울, 관리자 알림</p>
</td></tr>
</table></td></tr></table></body></html>`;
  return { subject: text.subject, text: plain, html };
}

export async function enqueueOperatorLetter(tx: Tx, input: { readonly eventKey: string; readonly kind: OperatorKind; readonly order: OrderMail; readonly contact: OperatorContact }): Promise<void> {
  const settings = await getCommerceSettings(tx);
  const to = settings.notificationEmail.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) return;
  const origin = getServerConfig().appOrigin;
  const url = `${origin}/ko/admin/orders`;
  const rendered = buildOperatorLetter(input.order, input.contact, url, settings.productDisplayUnit, origin, input.kind);
  await enqueue(tx, input.eventKey, to, "ko", input.kind, {
    id: input.order.id,
    status: input.order.status,
    url,
    amount: formatAmount(settings.productDisplayUnit, input.order.amountSats, input.order.amountKrw, "ko"),
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  });
}

export async function enqueuePaidOrderLetter(tx: Tx, order: OrderMail & { readonly locale: string }, to: string): Promise<void> {
  const locale = order.locale === "en" ? "en" : "ko";
  const settings = await getCommerceSettings(tx);
  const origin = getServerConfig().appOrigin;
  const url = order.confirmationCode ? `${origin}/${locale}/orders/confirm/${order.confirmationCode}` : `${origin}/${locale}/orders/${order.id}`;
  const joins = await paidOnlineSessions(order.items.flatMap((item) => item.sku ? [item.sku] : []));
  const rendered = buildPaymentLetter(locale, order, url, settings.productDisplayUnit, origin, joins);
  await enqueue(tx, `order:${order.id}:PAID`, to, locale, "order.paid", {
    id: order.id, status: "PAID", url,
    amount: formatAmount(settings.productDisplayUnit, order.amountSats, order.amountKrw, locale),
    ...rendered,
  });
}
