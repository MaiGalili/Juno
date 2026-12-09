// components/ConfirmModal.jsx
import React from "react";
import styles from "./confirmModal.module.css";

export default function ConfirmModal({ message, confirmLabel = "Confirm", onConfirm, onCancel }) {
  const ref = React.useRef(null);
  React.useEffect(() => {
    const opener = document.activeElement;
    const dialog = ref.current;
    dialog.showModal();
    return () => { dialog.close(); opener?.focus(); };
  }, []);
  return (
    // Full-screen overlay; centers modal and prevents interaction with background
    <>
      <dialog ref={ref} aria-label={message} onCancel={onCancel} className={styles.modal}>
        {/* Main prompt text */}
        <p>{message}</p>

        {/* Action buttons */}
        <div className={styles.buttons}>
          <button type="button" onClick={onCancel}>Cancel</button>
          <button type="button" onClick={() => onConfirm()}>{confirmLabel}</button>
        </div>
      </dialog>
    </>
  );
}
