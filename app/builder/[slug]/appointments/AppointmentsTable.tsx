"use client";

import { useState } from "react";
import type { BookingRecord } from "@/lib/bookingsStore";
import { formatDateLabel, formatTimeLabel } from "@/lib/appointmentSchedule";

export default function AppointmentsTable({ bookings: initialBookings }: { bookings: BookingRecord[] }) {
  const [bookings, setBookings] = useState(initialBookings);
  const [cancelling, setCancelling] = useState<string | null>(null);

  async function handleCancel(id: string) {
    setCancelling(id);
    try {
      const res = await fetch(`/api/appointments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "cancelled" }),
      });
      if (res.ok) {
        setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, status: "cancelled" } : b)));
      }
    } finally {
      setCancelling(null);
    }
  }

  if (bookings.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-gray-300 bg-white p-10 text-center text-sm text-gray-400">
        No appointments yet — once someone books a slot, it&apos;ll show up here.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-400">
              <th className="whitespace-nowrap px-4 py-2 font-medium">Date</th>
              <th className="whitespace-nowrap px-4 py-2 font-medium">Time</th>
              <th className="px-4 py-2 font-medium">Details</th>
              <th className="whitespace-nowrap px-4 py-2 font-medium">Status</th>
              <th className="px-4 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {bookings.map((booking) => (
              <tr key={booking.id} className="border-b border-gray-50 align-top last:border-0">
                <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                  {booking.date ? formatDateLabel(booking.date) : "—"}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-gray-700">
                  {booking.time ? formatTimeLabel(booking.time) : "—"}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{booking.summary || "—"}</td>
                <td className="whitespace-nowrap px-4 py-3">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                      booking.status === "cancelled" ? "bg-gray-100 text-gray-500" : "bg-green-100 text-green-700"
                    }`}
                  >
                    {booking.status === "cancelled" ? "Cancelled" : "Confirmed"}
                  </span>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right">
                  {booking.status !== "cancelled" && (
                    <button
                      type="button"
                      disabled={cancelling === booking.id}
                      onClick={() => handleCancel(booking.id)}
                      className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
