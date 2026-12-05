export type EventUpdateChannel = "email" | "sms";

export default function VolunteerContactPreferences({
  channels,
  onChange,
}: {
  channels: EventUpdateChannel[];
  onChange: (channels: EventUpdateChannel[]) => void;
}) {
  return (
    <fieldset className="signup-field">
      <legend>Notifications for upcoming Nerd Fest + Expo events</legend>
      {(
        [
          { value: "email", label: "Email" },
          { value: "sms", label: "Text message" },
        ] as const
      ).map(({ value, label }) => (
        <label className="signup-update-choice" key={value}>
          <input
            type="checkbox"
            name="event_updates"
            value={value}
            checked={channels.includes(value)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? [...channels, value]
                  : channels.filter((channel) => channel !== value),
              )
            }
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
