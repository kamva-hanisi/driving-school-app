BEGIN;

CREATE TABLE IF NOT EXISTS school_website_settings (
  school_id bigint PRIMARY KEY,
  settings jsonb NOT NULL DEFAULT '{}'::jsonb
);

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS change_request jsonb,
  ADD COLUMN IF NOT EXISTS reminder_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS deposit_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS deposit_amount_cents integer,
  ADD COLUMN IF NOT EXISTS duration_minutes integer NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS booked_offer jsonb,
  ADD COLUMN IF NOT EXISTS payment_reference text,
  ADD COLUMN IF NOT EXISTS payment_provider_id text,
  ADD COLUMN IF NOT EXISTS checkout_url text;

ALTER TABLE contact_messages ADD COLUMN IF NOT EXISTS school_id bigint;
CREATE INDEX IF NOT EXISTS contact_messages_school_idx ON contact_messages (school_id);
CREATE INDEX IF NOT EXISTS bookings_school_slot_idx ON bookings (school_id, booking_date, booking_time)
  WHERE status <> 'cancelled';
CREATE UNIQUE INDEX IF NOT EXISTS bookings_payment_reference_idx ON bookings (payment_reference)
  WHERE payment_reference IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bookings_payment_provider_id_idx ON bookings (payment_provider_id)
  WHERE payment_provider_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS booking_access_requests (
  booking_reference text PRIMARY KEY,
  requested_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP
);

COMMIT;
