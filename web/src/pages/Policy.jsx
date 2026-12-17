import { Link } from "react-router-dom";
import { useSchool } from "../context/schoolContext";
import useSchoolLink from "../hooks/useSchoolLink";

export default function Policy({ kind }) {
  const privacy = kind === "privacy";
  const { profile, name } = useSchool();
  const { withSchoolId } = useSchoolLink();
  const policy = privacy ? profile?.privacyPolicy : profile?.bookingTerms;

  return (
    <main className="business-page">
      <h1>{privacy ? "Privacy policy" : "Booking terms"}</h1>
      {policy ? <div className="business-copy">{policy}</div> : privacy ? (
        <>
          <h2>Information used for your booking</h2>
          <p>{name} receives your name, phone number, any email address you supply, and your lesson details when you book. If you send a contact message, the school receives the contact details and message you submit.</p>
          <h2>How the information is used</h2>
          <p>The school uses these details to respond, arrange and manage bookings, and send booking updates. A booking reference shows the booking status. A secure access link unlocks personal details and booking changes.</p>
          {profile?.onlinePayments ? <p>Payfast processes online deposits on its checkout page. The school records the amount and payment outcome.</p> : null}
          <p>Contact the school with questions about your information or to request a correction.</p>
        </>
      ) : (
        <>
          <h2>Booking and confirmation</h2>
          <p>Your booking starts as a request. Check your booking status for confirmation before travelling to a lesson.</p>
          <h2>Changes and payments</h2>
          <p>You can ask the school to reschedule or cancel through your secure booking page. The school needs to approve the request. Ask the school about payment deadlines, late changes, missed lessons and refunds before paying.</p>
        </>
      )}
      <p><Link to={withSchoolId("/contact")}>Contact the school</Link></p>
    </main>
  );
}
