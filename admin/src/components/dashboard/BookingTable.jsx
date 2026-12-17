const formatDate = (value) =>
  new Intl.DateTimeFormat("en-ZA", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(new Date(value));

const formatTime = (value) => String(value).slice(0, 5);
const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });
const hasLongValue = (values) =>
  values.some((value) => String(value || "").trim().length > 16);

const formatDateTime = (value) => {
  if (!value) {
    return "No activity yet";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "No activity yet";
  }

  return new Intl.DateTimeFormat("en-ZA", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

export default function BookingTable({
  bookings,
  onStatusChange,
  showAdmin = false,
}) {
  if (bookings.length === 0) {
    return <p className="field__hint">No bookings match the current filters.</p>;
  }

  return (
    <div className="booking-list">
      {bookings.map((booking) => {
        const compactDetails = hasLongValue([
          booking.customer_phone,
          booking.customer_email,
          booking.code,
          booking.service,
          formatDate(booking.booking_date),
          formatTime(booking.booking_time),
        ]);

        return (
        <article
          className={`booking-card-item${compactDetails ? " booking-card-item--compact" : ""}`}
          key={booking.id}
        >
          <div className="booking-card-item__top">
            <div>
              <p className="booking-card-item__eyebrow">Client booking</p>
              <h3 className="booking-card-item__name">{booking.customer_name}</h3>
              {showAdmin ? (
                <p className="booking-card-item__last-seen">
                  {booking.admin_name || "Unassigned admin"} | School{" "}
                  {booking.school_id || "none"}
                </p>
              ) : null}
              <p className="booking-card-item__last-seen">
                Last seen {formatDateTime(booking.updated_at || booking.created_at)}
              </p>
            </div>
            <span className={`status status--${booking.status.toLowerCase()}`}>
              {booking.status}
            </span>
          </div>

          <div className="booking-card-item__grid">
            <div className="booking-detail">
              <span className="booking-detail__label">Phone</span>
              <strong>{booking.customer_phone}</strong>
            </div>

            <div className="booking-detail booking-detail--email">
              <span className="booking-detail__label">Email</span>
              <strong className="booking-detail__value booking-detail__value--email">
                {booking.customer_email || "No email provided"}
              </strong>
            </div>

            <div className="booking-detail">
              <span className="booking-detail__label">Code</span>
              <strong>{booking.code}</strong>
            </div>

            <div className="booking-detail">
              <span className="booking-detail__label">Service</span>
              <strong>{booking.booked_offer?.title || booking.service}</strong>
            </div>

            <div className="booking-detail">
              <span className="booking-detail__label">Date</span>
              <strong>{formatDate(booking.booking_date)}</strong>
            </div>

            <div className="booking-detail">
              <span className="booking-detail__label">Time</span>
              <strong>{formatTime(booking.booking_time)}</strong>
            </div>
            {booking.deposit_amount_cents ? (
              <div className="booking-detail">
                <span className="booking-detail__label">Online deposit</span>
                <strong>{rand.format(booking.deposit_amount_cents / 100)} {booking.deposit_paid_at ? "paid" : "due"}</strong>
              </div>
            ) : null}
          </div>

          {booking.change_request ? (
            <div className="booking-card-item__footer">
              <p>{booking.change_request.type === "cancel" ? "Cancellation requested" :
                `Reschedule requested for ${formatDate(booking.change_request.date)} at ${booking.change_request.time}`}</p>
              <button className="btn btn--dark" type="button" onClick={() => onStatusChange(booking.id, "approve")}>Approve request</button>
              <button className="btn btn--secondary" type="button" onClick={() => onStatusChange(booking.id, "decline")}>Decline request</button>
            </div>
          ) : null}
          <div className="booking-card-item__footer">
            <label className="booking-card-item__control">
              <span className="booking-detail__label">Update status</span>
              <select
                className="booking-table__status-select"
                onChange={(event) =>
                  onStatusChange(booking.id, event.target.value)
                }
                value={booking.status}
              >
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </label>

            <button
              className="btn btn--danger booking-table__delete"
              onClick={() => onStatusChange(booking.id, "delete")}
              type="button"
            >
              Delete booking
            </button>
          </div>
        </article>
        );
      })}
    </div>
  );
}
