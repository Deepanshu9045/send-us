import { useEffect, useMemo, useState } from "react";
import { onAuthStateChanged, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { auth, db } from "./firebase";
import { sendSms } from "./textbee";

const EMAIL = import.meta.env.VITE_AUTH_EMAIL;
// Firebase rejects passwords shorter than 6 characters, so the app adds a
// fixed suffix. You type 12345; Firebase sees "12345" + SUFFIX.
const SUFFIX = "#sendus";
const CHUNK_SIZE = 50;
const STORE_KEY = "send-us:numbers";
const DEFAULT_MESSAGE = `Thank you for choosing Gup Shup Cafe!

We truly appreciate your visit and support. We hope you enjoyed your purchase and had a great experience with us.

We would love to hear your feedback. Please take a moment to share your experience on Google:

Google Review: https://share.google/pD4bjAse9CRX3yWjc

Stay connected with us on Instagram for the latest updates, special offers, and new arrivals:

Instagram: https://www.instagram.com/thegupshupcafe24x7/

We look forward to serving you again.

Regards,
Team Gup Shup Cafe
Eat. Chill. Connect. Repeat.`;

const loadNumbers = () => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { return []; }
};
const chunk = (arr, n) =>
  Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));
const clean = (v) => v.replace(/[^\d+]/g, "");

function Login() {
  const [pw, setPw] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      await signInWithEmailAndPassword(auth, EMAIL, pw + SUFFIX);
    } catch {
      setErr("Wrong password. Try again.");
    }
    setBusy(false);
  };

  return (
    <main className="login">
      <h1>Send&nbsp;Us</h1>
      <p className="muted">Enter the password to open your message desk.</p>
      <form onSubmit={submit}>
        <label htmlFor="pw">Password</label>
        <input id="pw" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
        {err && <p className="status err">{err}</p>}
        <button disabled={busy || !pw}>{busy ? "Checking…" : "Sign in"}</button>
      </form>
    </main>
  );
}

function SingleSend({ numbers, setNumbers }) {
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState(DEFAULT_MESSAGE);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  const send = async (e) => {
    e.preventDefault();
    const num = clean(phone);
    if (num.length < 8) return setStatus({ ok: false, text: "Enter a valid mobile number with country code, e.g. +919876543210." });
    setBusy(true); setStatus(null);
    try {
      await sendSms([num], msg);
      if (!numbers.includes(num)) setNumbers([...numbers, num]);
      setPhone(""); setMsg(DEFAULT_MESSAGE);
      let saveError;
      try {
        await addDoc(collection(db, "sentMessages"), {
          phoneNumber: num,
          date: serverTimestamp(),
        });
      } catch (er) {
        saveError = er.message;
      }
      setStatus(saveError
        ? { ok: false, text: `Sent to ${num}, but saving the number to the database failed: ${saveError}` }
        : { ok: true, text: `Sent to ${num}. Number saved for bulk sending.` });
    } catch (er) {
      setStatus({ ok: false, text: er.message });
    }
    setBusy(false);
  };

  return (
    <section className="panel send-panel">
      <h2>Send a message</h2>
      <form onSubmit={send}>
        <label htmlFor="phone">Mobile number</label>
        <input id="phone" inputMode="tel" placeholder="+919876543210" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <label htmlFor="msg">Message</label>
        <textarea id="msg" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} />
        {status && <p className={`status ${status.ok ? "ok" : "err"}`}>{status.text}</p>}
        <button disabled={busy || !phone || !msg}>{busy ? "Sending…" : "Send message"}</button>
      </form>
    </section>
  );
}

function BulkSend({ numbers, setNumbers }) {
  const [msg, setMsg] = useState("");
  const [results, setResults] = useState({}); // chunkIndex -> {state, text}
  const groups = useMemo(() => chunk(numbers, CHUNK_SIZE), [numbers]);

  const sendChunk = async (i) => {
    setResults((r) => ({ ...r, [i]: { state: "busy", text: "Sending…" } }));
    try {
      await sendSms(groups[i], msg);
      setResults((r) => ({ ...r, [i]: { state: "ok", text: `Sent to ${groups[i].length} numbers` } }));
    } catch (er) {
      setResults((r) => ({ ...r, [i]: { state: "err", text: er.message } }));
    }
  };

  const remove = (n) => { setNumbers(numbers.filter((x) => x !== n)); setResults({}); };

  return (
    <section className="panel">
      <h2>Bulk message</h2>
      <label htmlFor="bulk">Message for everyone</label>
      <textarea id="bulk" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />

      {groups.length === 0 && <p className="muted">No saved numbers yet. Numbers you message above appear here.</p>}

      {groups.map((g, i) => (
        <details className="chunk" key={i}>
          <summary>
            <span>Group {i + 1}: {g.length} numbers</span>
            {results[i] && <span className={`status ${results[i].state}`}>{results[i].text}</span>}
          </summary>
          <ul>
            {g.map((n) => (
              <li key={n}>{n} <button className="link" onClick={() => remove(n)}>Remove</button></li>
            ))}
          </ul>
          <button disabled={!msg || results[i]?.state === "busy"} onClick={() => sendChunk(i)}>
            Send to group {i + 1}
          </button>
        </details>
      ))}
    </section>
  );
}

export default function App() {
  const [user, setUser] = useState(undefined);
  const [numbers, setNumbers] = useState(loadNumbers);

  useEffect(() => onAuthStateChanged(auth, setUser), []);
  useEffect(() => { localStorage.setItem(STORE_KEY, JSON.stringify(numbers)); }, [numbers]);

  if (user === undefined) return <main className="login"><p className="muted">Loading…</p></main>;
  if (!user) return <Login />;

  return (
    <main className="desk">
      <header>
        <h1>Send&nbsp;Us</h1>
        <button className="link" onClick={() => signOut(auth)}>Sign out</button>
      </header>
      <div className="cols">
        <SingleSend numbers={numbers} setNumbers={setNumbers} />
        <BulkSend numbers={numbers} setNumbers={setNumbers} />
      </div>
    </main>
  );
}
