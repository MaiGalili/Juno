// components/ConfirmModal.jsx
import React from "react";
import styles from "./confirmModal.module.css";

export default function ConfirmModal({ message, onConfirm, onCancel }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const opener = document.activeElement;
    ref.current.showModal();
    return () => opener?.focus();
  }, []);
  return (
    // Full-screen overlay; centers modal and prevents interaction with background
    <div className={styles.overlay}>
      <dialog ref={ref} aria-label={message} onCancel={onCancel} className={styles.modal}>
        {/* Main prompt text */}
        <p>{message}</p>

        {/* Action buttons */}
        <div className={styles.buttons}>
          <button onClick={onCancel}>Cancel</button>
          <button onClick={onConfirm}>Yes</button>
        </div>
      </dialog>
    </div>
  );
}
