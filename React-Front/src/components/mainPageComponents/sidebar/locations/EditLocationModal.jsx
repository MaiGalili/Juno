// EditLocationModal.jsx
import React, { useState, useEffect } from "react";
import styles from "./locations.module.css";
import AddressInput from "./AddressInput";
import { Dialog } from "@headlessui/react";

export default function EditLocationModal({
  isOpen,
  onClose,
  location,
  onSave,
}) {
  const [name, setName] = useState(location.location_name);
  const [address, setAddress] = useState(location.location_address);
  const [coordinates, setCoordinates] = useState(null);
  const [icon, setIcon] = useState(location.icon);

  useEffect(() => {
    setName(location.location_name);
    setAddress(location.location_address);
    setIcon(location.icon);
  }, [location]);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const handleSave = async () => {
    if (!name.trim() || !address.trim()) return setError("Enter a name and address.");
    setSaving(true);
    try {
      await onSave({
      ...location,
      coordinates,
      location_name: name,
      location_address: address,
      icon,
    });
    } catch (error) {
      setError(error.message);
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onClose={onClose}
      className={styles.modal}
    >
      <>
        <Dialog.Panel className={styles.modalContent}>
          <Dialog.Title className="text-xl font-bold mb-4">
            Edit Location
          </Dialog.Title>

          <label className="block font-medium mb-1">Name:</label>
          <input
            type="text"
            aria-label="Location name" value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-3"
          />

          <label className="block font-medium mb-1">Address:</label>
          <AddressInput
            value={address}
            onChange={setAddress}
            onSelectCoords={setCoordinates}
            placeholder="Enter address"
          />

          <label className="block font-medium mb-1 mt-3">Icon:</label>
          <select
            aria-label="Location icon" value={icon}
            onChange={(e) => setIcon(e.target.value)}
            className="w-full border border-gray-300 rounded px-3 py-2 mb-4"
          >
            <option value="📍">📍</option>
            <option value="🏠">🏠</option>
            <option value="🚗">🚗</option>
            <option value="🖥️">🖥️</option>
            <option value="🏢">🏢</option>
          </select>

          <div className={styles.modalActions}>
            <button onClick={onClose} className="px-4 py-2 bg-gray-200 rounded">
              Cancel
            </button>
            <button
              disabled={saving} onClick={handleSave}
              className="px-4 py-2 bg-purple-600 text-white rounded"
            >
              Save
            </button>
          </div>
        {error && <p role="alert">{error}</p>}
        </Dialog.Panel>
      </>
    </Dialog>
  );
}
