import { useRef, useState } from "react";

const API_URL =
  import.meta.env.VITE_API_URL ||
  (typeof window !== "undefined" &&
  (window.location.port === "5173" || window.location.protocol === "https:")
    ? ""
    : typeof window !== "undefined" && window.location.hostname
      ? `http://${window.location.hostname}:3001`
      : "http://localhost:3001");

const INITIAL_VALUES = {
  fullName: "",
  email: "",
  subject: "",
  message: ""
};

function validateField(name, value) {
  const trimmed = value.trim();
  if (name === "fullName") {
    if (trimmed.length < 2) return "Please enter your full name (at least 2 characters).";
  }
  if (name === "email") {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Enter a valid email address in the format you@example.com.";
    }
  }
  if (name === "subject") {
    if (trimmed.length < 3) return "Please enter a short subject (at least 3 characters).";
  }
  if (name === "message") {
    if (trimmed.length < 10) return "Please write a message of at least 10 characters.";
  }
  return "";
}

export default function ContactSection() {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitState, setSubmitState] = useState(null);

  const nameRef = useRef(null);
  const emailRef = useRef(null);
  const subjectRef = useRef(null);
  const messageRef = useRef(null);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));

    if (errors[name]) {
      const nextError = validateField(name, value);
      setErrors((prev) => ({ ...prev, [name]: nextError }));
    }
  };

  const handleBlur = (e) => {
    const { name, value } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
    setErrors((prev) => ({ ...prev, [name]: validateField(name, value) }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitState(null);

    const nextErrors = {
      fullName: validateField("fullName", values.fullName),
      email: validateField("email", values.email),
      subject: validateField("subject", values.subject),
      message: validateField("message", values.message)
    };
    setErrors(nextErrors);
    setTouched({ fullName: true, email: true, subject: true, message: true });

    const fieldRefs = [
      ["fullName", nameRef],
      ["email", emailRef],
      ["subject", subjectRef],
      ["message", messageRef]
    ];

    for (const [key, ref] of fieldRefs) {
      if (nextErrors[key]) {
        ref.current?.focus();
        return;
      }
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values)
      });

      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.error || "Unable to submit message right now.");
      }

      setValues(INITIAL_VALUES);
      setTouched({});
      setErrors({});
      setSubmitState({
        type: "success",
        text: "Thank you! Your message has been saved by the SyncDesk backend."
      });
    } catch (err) {
      setSubmitState({
        type: "error",
        text:
          err.message === "Failed to fetch"
            ? "Could not reach the backend server at localhost:3001. Start the Phase 3 backend server and try again."
            : err.message
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="contact-layout">
      <div>
        <p className="eyebrow">GET IN TOUCH</p>
        <h2>Questions, Feedback, or Partnership Inquiries?</h2>
        <p className="muted">
          Send us a note using the form. When the local SyncDesk backend server is running,
          your inquiry is validated and stored safely in SQLite.
        </p>
      </div>

      <form className="contact-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="fullName">Full name</label>
          <input
            ref={nameRef}
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            required
            value={values.fullName}
            onChange={handleChange}
            onBlur={handleBlur}
            aria-invalid={Boolean(touched.fullName && errors.fullName)}
            aria-describedby={touched.fullName && errors.fullName ? "fullName-error" : undefined}
          />
          {touched.fullName && errors.fullName && (
            <span id="fullName-error" className="error-msg">
              Error: {errors.fullName}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="email">Email address</label>
          <span id="email-hint" className="hint">
            Format: you@example.com
          </span>
          <input
            ref={emailRef}
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            required
            value={values.email}
            onChange={handleChange}
            onBlur={handleBlur}
            aria-invalid={Boolean(touched.email && errors.email)}
            aria-describedby={touched.email && errors.email ? "email-hint email-error" : "email-hint"}
          />
          {touched.email && errors.email && (
            <span id="email-error" className="error-msg">
              Error: {errors.email}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="subject">Subject</label>
          <input
            ref={subjectRef}
            id="subject"
            name="subject"
            type="text"
            required
            value={values.subject}
            onChange={handleChange}
            onBlur={handleBlur}
            aria-invalid={Boolean(touched.subject && errors.subject)}
            aria-describedby={touched.subject && errors.subject ? "subject-error" : undefined}
          />
          {touched.subject && errors.subject && (
            <span id="subject-error" className="error-msg">
              Error: {errors.subject}
            </span>
          )}
        </div>

        <div className="field">
          <label htmlFor="message">Message</label>
          <textarea
            ref={messageRef}
            id="message"
            name="message"
            rows={4}
            required
            value={values.message}
            onChange={handleChange}
            onBlur={handleBlur}
            aria-invalid={Boolean(touched.message && errors.message)}
            aria-describedby={touched.message && errors.message ? "message-error" : undefined}
          />
          {touched.message && errors.message && (
            <span id="message-error" className="error-msg">
              Error: {errors.message}
            </span>
          )}
        </div>

        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "Sending..." : "Send Message"}
        </button>

        <div aria-live="polite">
          {submitState && (
            <p className={`form-status ${submitState.type}`}>{submitState.text}</p>
          )}
        </div>
      </form>
    </div>
  );
}
