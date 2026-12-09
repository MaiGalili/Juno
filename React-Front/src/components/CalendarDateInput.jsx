import React from "react";
import DatePicker from "react-datepicker";
import { format, parseISO } from "date-fns";
import "react-datepicker/dist/react-datepicker.css";

export default function CalendarDateInput({ value, onChange, ...props }) {
  return <DatePicker {...props} calendarStartDay={0} dateFormat="dd/MM/yyyy"
    selected={value ? parseISO(value) : null}
    onChange={date => onChange(date ? format(date, "yyyy-MM-dd") : "")} />;
}
