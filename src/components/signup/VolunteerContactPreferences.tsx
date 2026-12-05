export type EventUpdateChannel = "email" | "sms";

export default function VolunteerContactPreferences({
  channels,
  onChange,
}: {
  channels: EventUpdateChannel[];
  onChange: (channels: EventUpdateChannel[]) => void;
}) {
  return (
    <label className="signup-update-choice">
      Notifications
      <input
        type="checkbox"
        role="switch"
        name="event_updates"
        checked={channels.length > 0}
        onChange={(event) => onChange(event.target.checked ? ["email"] : [])}
      />
    </label>
  );
}
