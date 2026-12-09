// components/mainPageComponents/sidebar/locations/Locations.jsx
import React, { useState } from "react";
import ConfirmModal from "../../../ConfirmModal";
import SingleLocation from "./singleLocation/SingleLocation";
import AddressInput from "./AddressInput";
import EditLocationModal from "./EditLocationModal";
import styles from "./locations.module.css";

export default function Locations({ userLocations = [], fetchLocations }) {
  // Controlled inputs for the "add location" form
  const [newLocationName, setNewLocationName] = useState("");
  const [newLocationIcon, setNewLocationIcon] = useState("📍");
  const [newLocationAddress, setNewLocationAddress] = useState("");

  // Modal state for editing an existing location
  const [editingLocation, setEditingLocation] = useState(null);
  const [showModal, setShowModal] = useState(false);

  // Optional coords from AddressInput
  const [newLocationCoords, setNewLocationCoords] = useState({
    lat: null,
    lng: null,
  });

  const [pendingDelete, setPendingDelete] = useState(null);
  const [addError, setAddError] = useState("");

  // Create a new location
  const handleAdd = async () => {
    const trimmedName = newLocationName.trim();
    const trimmedAddress = newLocationAddress.trim();
    setAddError("");
    if (!trimmedName || !trimmedAddress) {
      setAddError("Enter a location name and address.");
      return;
    }

    try {
      const res = await fetch(
        "http://localhost:8801/api/locations/add-location",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            location_name: trimmedName,
            location_address: trimmedAddress,
            icon: newLocationIcon,
            latitude: newLocationCoords.lat,
            longitude: newLocationCoords.lng,
          }),
        }
      );

      const data = await res.json();
      if (data.success) {
        await fetchLocations(); // pull fresh data from server
        // reset the form
        setNewLocationName("");
        setNewLocationAddress("");
        setNewLocationCoords({ lat: null, lng: null });
        setNewLocationIcon("📍");
      } else {
        setAddError(data.message || "Could not add this location.");
      }
    } catch (err) {
      setAddError("Could not save this location. Check your connection and try again.");
    }
  };

  // Delete a location by id. Then refresh the list.
  const handleDelete = async (locationId) => {
    try {
      const res = await fetch(
        `http://localhost:8801/api/locations/${locationId}`,
        {
          method: "DELETE",
          credentials: "include",
        }
      );

      const data = await res.json();
      if (!data.success) {
        alert(data.message || "Failed to delete location");
        return;
      }

      await fetchLocations();
    } catch (err) {
      console.error("Error deleting location:", err);
      alert("Error communicating with server.");
    }
  };

  // Open edit modal for the selected location
  const handleEdit = (locationId) => {
    const current = userLocations.find((loc) => loc.location_id === locationId);
    if (current) {
      setEditingLocation(current);
      setShowModal(true);
    }
  };

  // Close modal after a successful save from EditLocationModal and refresh
  const handleLocationUpdate = async (location) => {
    const response = await fetch("http://localhost:8801/api/locations/update-location", {
      method: "PUT", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        location_id: location.location_id, new_name: location.location_name.trim(),
        new_icon: location.icon,
        latitude: location.coordinates?.lat, longitude: location.coordinates?.lng,
        new_address: location.location_address !== editingLocation.location_address
          ? location.location_address.trim() : undefined,
      }),
    });
    const data = await response.json();
    if (!response.ok || !data.success) throw new Error(data.message || "Could not update location.");

    setShowModal(false);
    setEditingLocation(null);
    fetchLocations();
  };

  // Update icon only. Then refresh
  const handleIconChange = async (locationId, newIcon) => {
    try {
      const res = await fetch(
        "http://localhost:8801/api/locations/update-location",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            location_id: locationId,
            new_icon: newIcon,
          }),
        }
      );

      const data = await res.json();
      if (!data.success) {
        alert(data.message || "Failed to update icon");
        return;
      }

      await fetchLocations();
    } catch (err) {
      console.error("Error updating icon:", err);
      alert("Error communicating with server.");
    }
  };

  // Update color only. Then refresh.
  const handleColorChange = async (locationId, newColor) => {
    try {
      const res = await fetch(
        "http://localhost:8801/api/locations/update-location",
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            location_id: locationId,
            new_color: newColor,
          }),
        }
      );

      const data = await res.json();
      if (!data.success) {
        alert(data.message || "Failed to update color");
        return;
      }

      await fetchLocations();
    } catch (err) {
      console.error("Error updating color:", err);
      alert("Error communicating with server.");
    }
  };

  return (
    <div className={styles.wrapper}>
      {/* List of saved locations*/}
      <ul className={styles.locationList}>
        {userLocations.map((loc) => (
          <SingleLocation
            key={loc.location_id}
            id={loc.location_id}
            name={loc.location_name}
            icon={loc.icon}
            color={loc.color}
            onEdit={handleEdit}
            onDelete={() => setPendingDelete(loc)}
            onIconChange={handleIconChange}
            onColorChange={handleColorChange}
          />
        ))}
      </ul>

      {pendingDelete && (
        <ConfirmModal
          message={`Delete "${pendingDelete.location_name}" from your saved locations? Tasks using it will lose their location.`}
          confirmLabel="Delete location"
          onCancel={() => setPendingDelete(null)}
          onConfirm={() => {
            const id = pendingDelete.location_id;
            setPendingDelete(null);
            handleDelete(id);
          }}
        />
      )}

      {/* Add-location form */}
      <div className={styles.addForm}>
        <label>
          Location name:
          <input
            type="text"
            placeholder="Home, Work, Gym..."
            value={newLocationName}
            onChange={(e) => setNewLocationName(e.target.value)}
          />
        </label>

        <label>
          Address:
          {/* AddressInput should call onSelectCoords with {lat,lng} when the user picks a suggestion */}
          <AddressInput
            value={newLocationAddress}
            onChange={setNewLocationAddress}
            onSelectCoords={setNewLocationCoords}
            placeholder="e.g. 100 HaTishbi St, Haifa, Israel"
          />
        </label>

        <label>
          Icon:
          {/* Simple emoji select */}
          <select
            value={newLocationIcon}
            onChange={(e) => setNewLocationIcon(e.target.value)}
          >
            <option value="📍">📍</option>
            <option value="🏠">🏠</option>
            <option value="🚗">🚗</option>
            <option value="🖥️">🖥️</option>
            <option value="🏢">🏢</option>
          </select>
        </label>

        {addError && <p role="alert">{addError}</p>}
        <button onClick={handleAdd}>Add</button>
      </div>

      {/* Edit modal: opened by handleEdit; closes on onClose or after onSave */}
      {showModal && editingLocation && (
        <EditLocationModal isOpen={showModal}
          location={editingLocation}
          onClose={() => {
            setShowModal(false);
            setEditingLocation(null);
          }}
          onSave={handleLocationUpdate}
        />
      )}
    </div>
  );
}
