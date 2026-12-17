export function saveBookingAccess(reference, token) {
  if (token) sessionStorage.setItem("driveeasy_booking_" + reference.toUpperCase(), token);
}

export function bookingAccess(reference, token = sessionStorage.getItem("driveeasy_booking_" + reference.toUpperCase())) {
  return token ? { headers: { Authorization: "Bearer " + token } } : {};
}
