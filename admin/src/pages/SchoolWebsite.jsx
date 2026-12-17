import { useContext, useEffect, useState } from "react";
import Sidebar from "../components/layout/Sidebar";
import { AuthContext } from "../context/AuthContext";
import API from "../services/api";
import "../styles/_school-website.scss";

const codes = ["Code 8", "Code 10", "Code 14"];
const serviceTypes = ["Driving Lesson", "Test Booking", "Car Hire"];
const weekdays = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const groups = [
  ["School and contact", [
    ["name", "Public school name", "text"], ["email", "Public email", "email"],
    ["phone", "Phone in international format", "tel"], ["whatsapp", "WhatsApp in international format", "tel"],
    ["address", "Street address"], ["hours", "Office hours"], ["serviceAreas", "Areas served"],
    ["directionsUrl", "Directions link", "url"], ["instagramUrl", "Instagram profile", "url"],
    ["reviewsUrl", "Verified review profile", "url"],
  ]],
  ["Lesson details", [
    ["instructorDetails", "Instructors and credentials"], ["vehicleDetails", "Training vehicles"],
    ["meetingPoint", "Lesson meeting point"], ["whatToBring", "What learners should bring"],
    ["paymentInstructions", "When and how learners pay"],
  ]],
  ["Policies", [
    ["privacyPolicy", "Published privacy policy"],
    ["bookingTerms", "Published booking, rescheduling, cancellation and refund terms"],
  ]],
];

const newService = { code: codes[0], service: serviceTypes[0], title: "", description: "", price: "", duration: "", deposit: "" };

function ScheduleRows({ dated, slots, change, add, remove }) {
  const timeLabel = dated ? "Override time" : "Slot time";
  return (
    <>
      {slots.map((slot, index) => (
        <div className="school-row school-row--schedule" key={slot.editorKey || index}>
          {dated ? (
            <label>Date<input className="field__input" type="date" value={slot.date} onChange={(event) => change(index, "date", event.target.value)} required /></label>
          ) : (
            <label>Day<select className="field__input" value={slot.day} onChange={(event) => change(index, "day", Number(event.target.value))}>
              {weekdays.map((day, number) => <option key={day} value={number}>{day}</option>)}
            </select></label>
          )}
          <label>{timeLabel}<input className="field__input" type="time" value={slot.time} onChange={(event) => change(index, "time", event.target.value)} required /></label>
          <label>Capacity<input className="field__input" type="number" min={dated ? 0 : 1} max={20} value={slot.capacity}
            onChange={(event) => change(index, "capacity", event.target.value)} required /></label>
          <fieldset>
            <legend>Licence codes</legend>
            {codes.map((code) => (
              <label className="school-checkbox" key={code}>
                <input type="checkbox" checked={slot.codes.includes(code)} onChange={(event) => change(index, "codes",
                  event.target.checked ? [...slot.codes, code] : slot.codes.filter((value) => value !== code)
                )} />{code}
              </label>
            ))}
          </fieldset>
          <button className="btn btn--secondary" type="button" onClick={() => remove(index)}>Remove</button>
        </div>
      ))}
      <button className="btn btn--secondary" type="button" onClick={add}>{dated ? "Add dated change" : "Add weekly slot"}</button>
    </>
  );
}

export default function SchoolWebsite({ inbox = false }) {
  const { user } = useContext(AuthContext);
  const [settings, setSettings] = useState(null);
  const [messages, setMessages] = useState([]);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    API.get(inbox ? "/schools/messages" : "/schools/settings", { signal: controller.signal })
      .then(({ data }) => inbox ? setMessages(data) : setSettings(data))
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.response?.data?.message || "Unable to load the school’s information.");
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [inbox]);

  const setField = (field, value) => setSettings((current) => ({ ...current, [field]: value }));
  const setRow = (collection, index, field, value) => {
    setSettings((current) => ({
      ...current, [collection]: current[collection].map((row, i) => i === index ? { ...row, [field]: value } : row),
    }));
  };
  const addRow = (collection, row) => {
    const editorKey = crypto.randomUUID();
    setSettings((current) => ({ ...current, [collection]: [...current[collection], { ...row, editorKey }] }));
  };
  const removeRow = (collection, index) => {
    setSettings((current) => ({ ...current, [collection]: current[collection].filter((_, i) => i !== index) }));
  };
  const scheduleActions = (collection, newSlot) => ({
    slots: settings[collection] || [],
    add: () => addRow(collection, newSlot),
    change: (index, field, value) => setRow(collection, index, field, value),
    remove: (index) => removeRow(collection, index),
  });

  async function save(event) {
    event.preventDefault();
    setFeedback("");
    setError("");
    setSaving(true);
    try {
      const { data } = await API.put("/schools/settings", {
        ...settings, closedDates: settings.closedDates.map((date) => date.trim()).filter(Boolean),
      });
      setSettings(data);
      setFeedback("Website and booking schedule saved.");
    } catch (err) {
      setError(err.response?.data?.message || "Unable to save changes.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="dashboard-layout">
      <Sidebar />
      <main className="dashboard-main">
        <header className="dashboard-hero">
          <div><h1>{inbox ? "Customer enquiries" : "School website and schedule"}</h1></div>
        </header>
        {loading ? <p role="status">Loading…</p> : null}
        {error ? <p role="alert" className="form-status form-status--error">{error}</p> : null}
        {feedback ? <p role="status" className="form-status form-status--success">{feedback}</p> : null}
        {inbox && !loading && !error ? (
          <section className="school-editor">
            {!messages.length ? <p>No customer enquiries yet.</p> : null}
            {messages.map((item) => (
              <article className="dashboard-panel school-enquiry" key={item.id}>
                <h2>{item.subject}</h2>
                <p>{item.name} · <a href={"mailto:" + item.email}>{item.email}</a>{item.phone ? " · " + item.phone : ""}</p>
                <p>{item.message}</p>
              </article>
            ))}
          </section>
        ) : null}
        {!inbox && settings ? (
          <form className="school-editor" onSubmit={save}>
            {user?.role !== "owner" ? <p>Only the school owner can edit these settings.</p> : null}
            <fieldset className="school-fields" disabled={user?.role !== "owner" || saving}>
              {groups.map(([heading, fields]) => (
                <section className="dashboard-panel" key={heading}>
                  <h2>{heading}</h2>
                  <div className="school-form-grid">
                    {fields.map(([key, label, type]) => <label key={key}>{label}
                      {type ? (
                        <input className="field__input" type={type} value={settings[key]} onChange={(event) => setField(key, event.target.value)} required={key === "name"} maxLength={254} />
                      ) : (
                        <textarea className="field__input" rows={key.endsWith("Policy") || key.endsWith("Terms") ? 6 : 3}
                          value={settings[key]} onChange={(event) => setField(key, event.target.value)} maxLength={5000} />
                      )}
                    </label>)}
                  </div>
                </section>
              ))}
              <section className="dashboard-panel">
                <h2>Services and packages</h2>
                <p>Prices are in rand. Set an online deposit on each offer that requires one.</p>
                {settings.services.map((item, index) => (
                  <div className="school-row" key={item.editorKey || index}>
                    <label>Code<select className="field__input" value={item.code} onChange={(event) => setRow("services", index, "code", event.target.value)}>
                      {codes.map((code) => <option key={code}>{code}</option>)}
                    </select></label>
                    <label>Service<select className="field__input" value={item.service} onChange={(event) => setRow("services", index, "service", event.target.value)}>
                      {serviceTypes.map((type) => <option key={type}>{type}</option>)}
                    </select></label>
                    {[
                      ["title", "Package name", "text"], ["price", "Price (R)", "number", "0.01"],
                      ["duration", "Duration in minutes", "number", "1"], ["deposit", "Online deposit (R)", "number", "0.01"],
                    ].map(([field, label, type, step]) => (
                      <label key={field}>{label}<input className="field__input" type={type} step={step} min={type === "number" ? 0 : undefined}
                        value={item[field] ?? ""} onChange={(event) => setRow("services", index, field, event.target.value)} /></label>
                    ))}
                    <label className="school-description">What is included<textarea className="field__input" rows="2" maxLength={500} value={item.description}
                      onChange={(event) => setRow("services", index, "description", event.target.value)} /></label>
                    <button className="btn btn--secondary" type="button" onClick={() => removeRow("services", index)}>Remove offer</button>
                  </div>
                ))}
                <button className="btn btn--secondary" type="button" onClick={() => addRow("services", newService)}>Add an offer</button>
              </section>
              <section className="dashboard-panel">
                <h2>Weekly availability</h2>
                <p>Use South African time. Set each slot’s capacity to the number of bookings the available instructors and vehicles can cover.</p>
                <ScheduleRows {...scheduleActions("schedule", { day: 1, time: "09:00", capacity: 1, codes })} />
              </section>
              <section className="dashboard-panel">
                <h2>Dated changes</h2>
                <p>Override a slot for instructor or vehicle availability. Capacity 0 closes that time.</p>
                <ScheduleRows dated {...scheduleActions("scheduleOverrides", { date: "", time: "09:00", capacity: 0, codes })} />
                <label>Closed dates, one per line (YYYY-MM-DD)
                  <textarea className="field__input" rows="4" value={settings.closedDates.join("\n")}
                    onChange={(event) => setField("closedDates", event.target.value.split("\n"))}
                    onBlur={() => setField("closedDates", settings.closedDates.map((date) => date.trim()).filter(Boolean))} />
                </label>
              </section>
              <button className="btn btn--dark" type="submit">{saving ? "Saving…" : "Save website and schedule"}</button>
            </fieldset>
          </form>
        ) : null}
      </main>
    </div>
  );
}
