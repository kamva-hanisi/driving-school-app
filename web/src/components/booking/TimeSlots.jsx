import { useEffect, useState } from "react";
import API from "../../services/api";
import { bookingAccess } from "../../services/bookingAccess";

export default function TimeSlots({ date, schoolId, code, service, offerId, bookingReference, selectedTime, setTime }) {
  const [result, setResult] = useState(null);
  const key = [date, schoolId, code, service, offerId, bookingReference].join("|");
  const current = result?.key === key ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    const path = bookingReference ? "/bookings/public/" + bookingReference + "/availability" : "/bookings/availability";
    API.get(path, {
      params: { date, school_id: schoolId, code, service, offer_id: offerId },
      signal: controller.signal,
      ...(bookingReference ? bookingAccess(bookingReference) : {}),
    }).then(({ data }) => setResult({ key, slots: data }))
      .catch((error) => {
        if (!controller.signal.aborted) setResult({
          key, error: error.response?.data?.message || "Unable to load available times.",
        });
      });
    return () => controller.abort();
  }, [date, schoolId, code, service, offerId, bookingReference, key]);

  return (
    <div className="time-slots-wrap">
      {!current ? <p role="status" className="field__hint">Loading available times…</p> : null}
      {current?.error ? <p role="alert" className="form-status form-status--error">{current.error}</p> : null}
      {current?.slots?.length === 0 ? <p className="field__hint">No times are available on this date.</p> : null}
      <div className="time-slots">
        {current?.slots?.map((time) => (
          <button key={time} className={selectedTime === time ? "selected" : ""}
            aria-pressed={selectedTime === time} onClick={() => setTime(time)} type="button">
            {time}
          </button>
        ))}
      </div>
    </div>
  );
}
