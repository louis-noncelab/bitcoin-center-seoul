import "server-only";
import { createHash } from "node:crypto";
import type { Payment } from "@/generated/prisma/client";
import { prisma, type Tx } from "@/server/db";
import { HttpError } from "@/server/http";
import { notifyOrder } from "@/server/commerce/notifications";
import { scheduleEmailDelivery } from "@/server/email/queue";
import { applyPaymentOutcome } from "@/server/orders/payment-outcome";
import { metadataSchema, type Invoice, type Observation } from "./types";

export async function lockPayment(tx: Tx, id: string): Promise<Payment> {
  await tx.$queryRaw`SELECT id FROM "Payment" WHERE id = ${id} FOR UPDATE`;
  const payment = await tx.payment.findUnique({ where: { id } });
  if (!payment) throw new HttpError(404, "PAYMENT_NOT_FOUND", "결제를 찾을 수 없습니다 / Payment not found");
  return payment;
}

function checkoutLinkReview(payment: Payment) {
  return payment.provider === "ZAPRITE" && payment.status === "REVIEW" && payment.reviewReason === "UNTRUSTED_PROVIDER_URL";
}

async function resumeVerifiedCheckout(tx: Tx, payment: Payment) {
  if (!checkoutLinkReview(payment) || !payment.orderId || !payment.externalId || payment.paidAt || payment.creationUnknown) return false;
  // Only resume holds whose history consists entirely of waiting and the checkout-link error.
  const history = await tx.paymentEvent.findMany({ where: { paymentId: payment.id }, select: { summary: true } });
  if (!history.every(({ summary }) => summary && typeof summary === "object" && !Array.isArray(summary)
    && (summary.status === "PENDING" || (summary.status === "REVIEW" && summary.reason === "UNTRUSTED_PROVIDER_URL")))) return false;
  const held = await tx.order.updateMany({ where: {
    id: payment.orderId, status: { in: ["REVIEW", "PENDING_PAYMENT"] }, holdExpiresAt: { not: null }, checkedInAt: null,
    refundStatus: "NONE", fulfillmentStatus: "UNFULFILLED", privacyRedactedAt: null, payments: { every: { id: payment.id } },
  }, data: { status: "PENDING_PAYMENT" } });
  return held.count === 1;
}

export async function persistInvoice(id: string, invoice: Invoice): Promise<Payment> {
  return prisma.$transaction(async (tx) => {
    const payment = await lockPayment(tx, id);
    if (payment.externalId) return payment;
    if (payment.status !== "CREATING" && !payment.creationUnknown) return payment;
    const metadata = metadataSchema.parse(payment.metadata);
    const updated = await tx.payment.update({ where: { id }, data: {
      externalId: invoice.externalId, expiresAt: invoice.expiresAt, checkoutUrl: invoice.checkoutUrl,
      paymentRequest: invoice.paymentRequest, paymentHash: invoice.paymentHash, verifyUrl: invoice.verifyUrl,
      metadata: { ...metadata, ...(invoice.lnurlMetadata ? { lnurlMetadata: invoice.lnurlMetadata } : {}) },
      status: checkoutLinkReview(payment) ? "REVIEW" : "PENDING", creationUnknown: false,
      reviewReason: checkoutLinkReview(payment) ? payment.reviewReason : null,
    } });
    await applyPaymentOutcome(tx, updated, "PROCESSING");
    return updated;
  });
}
export async function applyObservation(id: string, observation: Observation, eventKey?: string): Promise<Payment> {
  let notifyPaid = false;
  const payment = await prisma.$transaction(async (tx) => {
    let payment = await lockPayment(tx, id);
    if (observation.reason === "NO_INVOICE_ISSUED" && payment.status !== "NEW") return payment;
    const resumed = observation.status !== "REVIEW" && await resumeVerifiedCheckout(tx, payment);
    if (resumed) payment = await tx.payment.update({ where: { id }, data: { status: "PENDING", reviewReason: null } });
    const key = `${eventKey ?? "poll"}:${id}:${createHash("sha256").update(JSON.stringify(observation)).digest("hex")}`;
    const inserted = await tx.paymentEvent.createMany({ data: { paymentId: id, provider: payment.provider, mode: payment.mode, eventKey: key, summary: { status: observation.status, reason: observation.reason ?? null } }, skipDuplicates: true });
    if ((!inserted.count && !resumed) || payment.status === "PAID") return payment;
    if (observation.status === "PENDING") return payment;
    const terminal = ["EXPIRED", "FAILED", "REVIEW"].includes(payment.status);
    if (terminal && observation.status === "EXPIRED") return payment;
    if (payment.status === "PROCESSING" && observation.status === "EXPIRED") return payment;
    const outcome = terminal && observation.status !== "REVIEW" ? "REVIEW" : observation.status;
    const fulfillment = await applyPaymentOutcome(tx, payment, outcome);
    const updated = await tx.payment.update({ where: { id }, data: {
      status: fulfillment === "REVIEW" ? "REVIEW" : outcome,
      reviewReason: fulfillment === "REVIEW" ? observation.reason ?? "LATE_OR_CONFLICTING_PAYMENT" : observation.reason ?? null,
      ...(outcome === "EXPIRED" || observation.status === "PAID" ? { checkoutUrl: null } : {}),
      ...(observation.status === "PAID" ? { paidAt: payment.paidAt ?? new Date() } : {}),
    } });
    notifyPaid = observation.status === "PAID" && fulfillment !== "REVIEW" && Boolean(payment.orderId);
    return updated;
  });
  if (notifyPaid && payment.orderId) {
    void notifyOrder(payment.orderId, "결제 완료");
    scheduleEmailDelivery();
  }
  return payment;
}
