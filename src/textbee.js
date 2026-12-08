const API_KEY = import.meta.env.VITE_TEXTBEE_API_KEY;
const DEVICE_ID = import.meta.env.VITE_TEXTBEE_DEVICE_ID;

// Sends one message to one or many recipients (TextBee accepts an array).
export async function sendSms(recipients, message) {
  const res = await fetch(
    `https://api.textbee.dev/api/v1/gateway/devices/${DEVICE_ID}/send-sms`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-api-key": API_KEY },
      body: JSON.stringify({ recipients, message }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `TextBee error ${res.status}`);
  return data;
}
