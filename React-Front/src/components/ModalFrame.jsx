import React, { useEffect, useRef } from "react";

export default function ModalFrame({ label, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} className="juno-dialog"
      onCancel={event => { event.preventDefault(); onClose?.(); }}>
      {children}
    </dialog>
  );
}
