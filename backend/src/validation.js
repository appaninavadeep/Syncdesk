const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateContactInput(body) {
  if (!body || typeof body !== "object") {
    return { valid: false, error: "Request body must be JSON." };
  }

  const fullName = String(body.fullName ?? "").trim();
  const email = String(body.email ?? "").trim();
  const subject = String(body.subject ?? "").trim();
  const message = String(body.message ?? "").trim();

  if (fullName.length < 2 || fullName.length > 100) {
    return { valid: false, error: "Full name must be between 2 and 100 characters." };
  }
  if (!EMAIL_PATTERN.test(email) || email.length > 160) {
    return { valid: false, error: "Please provide a valid email address." };
  }
  if (subject.length < 3 || subject.length > 150) {
    return { valid: false, error: "Subject must be between 3 and 150 characters." };
  }
  if (message.length < 10 || message.length > 2000) {
    return { valid: false, error: "Message must be between 10 and 2000 characters." };
  }

  return {
    valid: true,
    data: { fullName, email, subject, message }
  };
}
