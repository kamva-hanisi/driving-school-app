import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import API from "../services/api";
import { bookingAccess, saveBookingAccess } from "../services/bookingAccess";
import { downloadBookingCard } from "../utils/downloadBookingCard";
import useSchoolLink from "../hooks/useSchoolLink";
import TimeSlots from "../components/booking/TimeSlots";

const meanings = {
  pending: "The school received your request and will confirm your booking.",
  confirmed: "The school approved your booking.",
  completed: "The school marked the booking as completed.",
  cancelled: "This booking was cancelled.",
};
const rand = new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" });
const dateLabel = (date) => new Intl.DateTimeFormat("en-ZA", { dateStyle: "long", timeZone: "UTC" }).format(new Date(date));
const today = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Johannesburg" }).format(new Date());

export default function BookingStatus() {
  const { reference } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const fragmentToken = new URLSearchParams(location.hash.slice(1)).get("access");
  const [booking, setBooking] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [isBusy, setIsBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [change, setChange] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const cardRef = useRef(null);
  const { withSchoolId } = useSchoolLink();

  useEffect(() => {
    if (!fragmentToken) return;
    saveBookingAccess(reference, fragmentToken);
    navigate(location.pathname + location.search, { replace: true });
  }, [fragmentToken, reference, location.pathname, location.search, navigate]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      try {
        const config = fragmentToken ? bookingAccess(reference, fragmentToken) : bookingAccess(reference);
        const response = await API.get("/bookings/public/" + reference, config);
        if (!ignore) {
          setBooking(response.data);
          setError("");
        }
      } catch (requestError) {
        if (!ignore) setError(requestError.response?.data?.message || "Could not load the booking status.");
      }
    };

    load();
    const interval = window.setInterval(load, 15000);
    return () => {
      ignore = true;
      window.clearInterval(interval);
    };
  }, [reference, fragmentToken]);

  async function runAction(event, action) {
    event.preventDefault();
    setIsBusy(true);
    setMessage("");
    try {
      await action();
    } catch (requestError) {
      setMessage(requestError.response?.data?.message || "Could not complete the request. Please try again.");
    } finally {
      setIsBusy(false);
    }
  }

  function sendAccess(event) {
    return runAction(event, async () => {
      const response = await API.post("/bookings/public/" + reference + "/access", { email });
      setMessage(response.data.message);
    });
  }

  function sendChange(event) {
    return runAction(event, async () => {
      const response = await API.post("/bookings/public/" + reference + "/change", { type: change, date, time }, bookingAccess(reference));
      setBooking((previous) => ({ ...previous, ...response.data }));
      setChange("");
      setMessage("The school received your change request. Your current booking stays in place until the school approves it.");
    });
  }

  function payDeposit(event) {
    return runAction(event, async () => {
      const { data } = await API.post("/payments/" + reference + "/checkout", {}, bookingAccess(reference));
      const form = document.createElement("form");
      form.method = "POST";
      form.action = data.url;
      for (const [name, value] of Object.entries(data.fields)) {
        const input = document.createElement("input");
        input.type = "hidden";
        input.name = name;
        input.value = value;
        form.append(input);
      }
      document.body.append(form);
      form.submit();
    });
  }

  const view = booking?.reference === reference.toUpperCase() ? booking : null;
  const active = view && ["pending", "confirmed"].includes(view.status);
  const details = view?.verified;
  const schoolQuery = details && view.school_id ? "?school_id=" + view.school_id : "";
  const showDeposit = details && view.depositAmount;
  const paymentResult = new URLSearchParams(location.search).get("payment");

  return (
    <main className="booking-page booking-status-page">
      <section className="booking-card booking-status-card">
        <h1 className="booking-card__title">Booking status</h1>
        {error ? <p role="alert" className="form-status form-status--error">{error}</p> : null}
        {!view && !error ? <p role="status">Loading booking status…</p> : null}
        {view ? (
          <>
            <div className="booking-reference-poster" ref={cardRef}>
              <div className="booking-status-card__header">
                <strong className="booking-status-card__reference">{view.reference}</strong>
                <span className={"status status--" + view.status}>{view.status}</span>
              </div>
              <p>{meanings[view.status]}</p>
              {details ? (
                <dl className="booking-status-grid">
                  <div className="booking-detail"><dt>Client</dt><dd>{view.name}</dd></div>
                  <div className="booking-detail"><dt>School</dt><dd>{view.schoolName || "Driving school"}</dd></div>
                  <div className="booking-detail"><dt>Service</dt><dd>{view.code} · {view.offer?.title || view.service}</dd></div>
                  <div className="booking-detail"><dt>Booking time</dt><dd>{dateLabel(view.date)}, {view.time}</dd></div>
                  {view.meetingPoint ? <div className="booking-detail"><dt>Meeting point</dt><dd>{view.meetingPoint}</dd></div> : null}
                  {view.whatToBring ? <div className="booking-detail"><dt>What to bring</dt><dd>{view.whatToBring}</dd></div> : null}
                  {view.depositPaidAt ? <div className="booking-detail"><dt>Deposit receipt</dt><dd>{rand.format(view.depositAmount / 100)} paid</dd><dd>{view.paymentReference}</dd></div> : null}
                </dl>
              ) : null}
            </div>
            {!details ? (
              <form className="booking-manage" onSubmit={sendAccess}>
                <p>Use the email on your booking to open your details or request a change.</p>
                <label className="field">
                  Booking email
                  <input className="field__input" type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
                </label>
                <button className="btn btn--dark" type="submit" disabled={isBusy}>Email me a secure link</button>
                <Link to={withSchoolId("/contact")}>Contact the school for help</Link>
              </form>
            ) : (
              <div className="booking-manage">
                {view.paymentInstructions ? <p className="business-copy">{view.paymentInstructions}</p> : null}
                {showDeposit && active && !view.depositPaidAt ? (
                  <form onSubmit={payDeposit}>
                    {paymentResult === "returned" ? <p role="status">Waiting for Payfast confirmation. Check your receipt here before paying again.</p> : null}
                    {paymentResult === "cancelled" ? <p role="status">Checkout was cancelled. Your deposit is still due.</p> : null}
                    {paymentResult !== "returned" ? <button className="btn btn--dark" type="submit" disabled={isBusy}>Pay {rand.format(view.depositAmount / 100)} deposit with Payfast</button> : null}
                  </form>
                ) : null}
                {view.changeRequest ? (
                  <p>The school is reviewing your {view.changeRequest.type === "cancel" ? "cancellation" : "rescheduling"} request.</p>
                ) : active ? (
                  <form className="booking-manage" onSubmit={sendChange}>
                    <label className="field">
                      Change your booking
                      <select className="field__input" value={change} onChange={(event) => setChange(event.target.value)}>
                        <option value="">Choose an option</option>
                        <option value="reschedule">Request a different time</option>
                        <option value="cancel">Request cancellation</option>
                      </select>
                    </label>
                    {change === "reschedule" ? (
                      <>
                        <label className="field">
                          Preferred date
                          <input className="field__input" type="date" min={today()} value={date} onChange={(event) => {
                            setDate(event.target.value);
                            setTime("");
                          }} required />
                        </label>
                        {date ? <TimeSlots date={date} bookingReference={reference} selectedTime={time} setTime={setTime} /> : null}
                      </>
                    ) : null}
                    {change ? <button className="btn btn--dark" type="submit" disabled={isBusy || (change === "reschedule" && !time)}>Send request</button> : null}
                  </form>
                ) : null}
                <div className="booking-status-card__actions">
                  <Link to={"/booking/review/" + reference + schoolQuery} className="btn btn--secondary">Review details</Link>
                  <button className="btn btn--secondary" type="button" onClick={() =>
                    downloadBookingCard({ element: cardRef.current, filename: reference + "-booking.png" })
                  }>Download booking card</button>
                  <Link to={"/contact" + schoolQuery}>Contact the school</Link>
                </div>
              </div>
            )}
            {message ? <p role="status">{message}</p> : null}
          </>
        ) : null}
      </section>
    </main>
  );
}
