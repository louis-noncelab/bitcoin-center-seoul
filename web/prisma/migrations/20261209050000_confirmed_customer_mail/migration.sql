BEGIN;
ALTER TYPE "EmailStatus" ADD VALUE 'SUPPRESSED';
COMMIT;

-- Retain the delivery history while taking discontinued customer notices out of every retry path.
UPDATE "EmailOutbox"
SET status = 'SUPPRESSED', "claimedAt" = NULL, "claimToken" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE kind IN ('order.created', 'order.review', 'order.expired', 'order.cancelled', 'order.fulfillment')
  AND status IN ('CAPTURED', 'PENDING', 'PROCESSING', 'FAILED');
