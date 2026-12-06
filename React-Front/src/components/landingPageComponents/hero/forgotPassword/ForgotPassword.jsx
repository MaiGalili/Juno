// components/landingPageComponents/hero/forgotPassword/ForgotPassword.jsx
import React, { useState } from "react";
import styles from "./forgotPassword.module.css";

export default function ForgotPassword({ onSwitch }) {
  // State for form inputs
  const [step, setStep] = useState(1);
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // State for error messages
  const [message, setMessage] = useState({ error: "", successMessage: "" });

  //Step 1: Send reset code to user's email
  const handleSendCode = async () => {
    setMessage({ error: "", successMessage: "" });
    try {
      const res = await fetch("http://localhost:8801/api/auth/sendResetCode", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json();


      if (data.success) {
        setStep(2); // Move to the next step
      } else {
        setMessage({
          error: data.message || "Error sending reset code",
          successMessage: "",
        });
      }
    } catch (err) {
      console.error("Error sending reset code:", err);
      setMessage({ error: "Network error", successMessage: "" });
    }
  };

  //Step 2: Verify the code entered by the user
  const handleVerifyCode = async () => {
    setMessage({ error: "", successMessage: "" });
    try {
      const response = await fetch("http://localhost:8801/api/auth/verifyResetCode", {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code }),
      });
      const data = await response.json();
      if (data.success) setStep(3);
      else setMessage({ error: data.message, successMessage: "" });
    } catch {
      setMessage({ error: "Could not verify the code. Try again.", successMessage: "" });
    }
  };

  //Step 3: Reset the user's password
  const handleResetPassword = async () => {
    setMessage({ error: "", successMessage: "" });

    if (password.length < 8 || password.length > 20 || !/[a-z]/i.test(password) || !/\d/.test(password)) {
      return setMessage({ error: "Use 8 to 20 characters including a letter and a number.", successMessage: "" });
    }
    // Password match validation
    if (password !== confirmPassword) {
      return setMessage({
        error: "Passwords do not match",
        successMessage: "",
      });
    }

    try {
      const res = await fetch("http://localhost:8801/api/auth/resetPassword", {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();


      if (data.success) {
        setMessage({
          error: "",
          successMessage: "Password reset successfully",
        });
        // Redirect to login after short delay
        setTimeout(() => onSwitch("login"), 2000);
      } else {
        setMessage({
          error: data.message || "Error resetting password",
          successMessage: "",
        });
      }
    } catch (err) {
      console.error("Reset password error:", err);
      setMessage({ error: "Network error", successMessage: "" });
    }
  };

  return (
    <form className={styles.forgotPasswordBox} onSubmit={event => {
      event.preventDefault();
      if (step === 1) handleSendCode();
      else if (step === 2) handleVerifyCode();
      else handleResetPassword();
    }}>
      <h2 className={styles.title}>Reset Password</h2>

      {message.error && <p role="alert" className={styles.error}>{message.error}</p>}
      {message.successMessage && (
        <p role="status" className={styles.successMessage}>{message.successMessage}</p>
      )}

      {step === 1 && (
        <>
          <div className={styles.textField}>
            <input
              className={styles.inputEmail}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-label="Email" placeholder="Email"
            />
          </div>
          <button className={styles.sendCodeButton} type="submit">
            <span className={styles.labelText}>Send Code</span>
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <div className={styles.textField}>
            <input
              required inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="Enter Code Received In Mail" placeholder="Enter Code Received In Mail"
              className={styles.inputEmail}
            />
          </div>
          <button className={styles.sendCodeButton} type="submit">
            <span className={styles.labelText}>Verify Code</span>
          </button>
        </>
      )}

      {step === 3 && (
        <>
          <div className={styles.textField}>
            <input
              type="password" required autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-label="New Password" placeholder="New Password"
              className={styles.inputEmail}
            />
          </div>
          <div className={styles.textField}>
            <input
              type="password" required autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              aria-label="Confirm Password" placeholder="Confirm Password"
              className={styles.inputEmail}
            />
          </div>
          <button
            className={styles.sendCodeButton}
            type="submit"
          >
            <span className={styles.labelText}>Reset Password</span>
          </button>
        </>
      )}

      <button type="button" className={styles.backButton} onClick={() => onSwitch("login")}>
        <span className={styles.labelText}>Back to Login</span>
      </button>
    </form>
  );
}
