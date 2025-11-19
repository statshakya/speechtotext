import React, { useEffect, useState, useRef } from "react";
import "./App.css";

const WS_URL = "ws://192.168.1.73:8000"; // <-- change to ws://<your-backend-ip>:8000 for other devices

function App() {
  const [displayText, setDisplayText] = useState("Waiting for speech...");
  const [partialText, setPartialText] = useState("");
  const [connected, setConnected] = useState(false);
  const wsRef = useRef(null);
  const lastUpdateRef = useRef(Date.now());

  useEffect(() => {
    let reconnectTimer = null;

    function connect() {
      const ws = new WebSocket(WS_URL);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("WebSocket connected");
        setConnected(true);
      };

      ws.onmessage = (ev) => {
        // backend is sending partial and full strings (we treat all messages)
        const text = ev.data || "";
        lastUpdateRef.current = Date.now();

        // Heuristic: treat short frequent updates as partial, longer as full.
        // If backend sends explicit PARTIAL/FULL markers, adjust accordingly.
        if (text.length > 0) {
          // For this project we'll show partial in faded line and replace when full appears.
          // If your backend sends final sentences only as stable text, this still works.
          setPartialText(text);
          // If you want to consider the message as final when it ends with punctuation, you could:
          if (/[\.\?\!]$/.test(text.trim())) {
            setDisplayText(text);
            setPartialText("");
          }
        }
      };

      ws.onclose = () => {
        console.log("WebSocket closed — will reconnect");
        setConnected(false);
        // try reconnect with backoff
        reconnectTimer = setTimeout(connect, 1500);
      };

      ws.onerror = (err) => {
        console.error("WebSocket error", err);
        ws.close();
      };
    }

    connect();

    // cleanup
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  // auto-fade partial after a few seconds of silence
  useEffect(() => {
    const t = setInterval(() => {
      if (Date.now() - lastUpdateRef.current > 2500) {
        setPartialText("");
      }
    }, 500);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="stage">
      <div className="topbar">
        <div className={`status ${connected ? "online" : "offline"}`}>
          {connected ? "Connected" : "Disconnected"}
        </div>
      </div>

      <div className="caption-wrap">
        <div className="final-text" aria-live="polite">{displayText}</div>
        {partialText && <div className="partial-text">{partialText}</div>}
      </div>

      <div className="footer">Wedding live captions — press F11 for fullscreen</div>
    </div>
  );
}

export default App;
