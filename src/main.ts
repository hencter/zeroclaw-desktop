const API_URL = "http://localhost:8080";
const WS_URL = "ws://localhost:8080/ws";

interface Message {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: number;
}

let ws: WebSocket | null = null;
let messages: Message[] = [];

const chatContainer = document.getElementById("chat-container") as HTMLDivElement;
const messagesEl = document.getElementById("messages") as HTMLDivElement;
const chatForm = document.getElementById("chat-form") as HTMLFormElement;
const messageInput = document.getElementById("message-input") as HTMLInputElement;
const connectionStatus = document.getElementById("connection-status") as HTMLSpanElement;

function addMessage(message: Message) {
  messages.push(message);
  const msgEl = document.createElement("div");
  msgEl.className = `message ${message.role}`;
  msgEl.innerHTML = `
    <div class="message-content">${escapeHtml(message.content)}</div>
    <div class="message-time">${new Date(message.timestamp).toLocaleTimeString()}</div>
  `;
  messagesEl.appendChild(msgEl);
  chatContainer.scrollTop = chatContainer.scrollHeight;
}

function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function updateStatus(status: "connected" | "disconnected" | "connecting") {
  connectionStatus.textContent = status === "connected" ? "🟢 Connected" : 
                                  status === "connecting" ? "🟡 Connecting..." : "🔴 Disconnected";
  connectionStatus.className = `status ${status}`;
}

async function sendMessage(content: string) {
  const userMessage: Message = {
    id: crypto.randomUUID(),
    role: "user",
    content,
    timestamp: Date.now()
  };
  addMessage(userMessage);
  messageInput.value = "";

  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify({ type: "message", content }));
  } else {
    try {
      const response = await fetch(`${API_URL}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [...messages, userMessage] })
      });
      
      if (response.ok) {
        const data = await response.json();
        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.response || data.message || JSON.stringify(data),
          timestamp: Date.now()
        };
        addMessage(assistantMessage);
      } else {
        addMessage({
          id: crypto.randomUUID(),
          role: "system",
          content: `Error: ${response.status} ${response.statusText}`,
          timestamp: Date.now()
        });
      }
    } catch (error) {
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: `Connection failed. Make sure ZeroClaw server is running on localhost:8080`,
        timestamp: Date.now()
      });
      updateStatus("disconnected");
    }
  }
}

function connectWebSocket() {
  updateStatus("connecting");
  
  try {
    ws = new WebSocket(WS_URL);
    
    ws.onopen = () => {
      updateStatus("connected");
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: "Connected to ZeroClaw server via WebSocket",
        timestamp: Date.now()
      });
    };
    
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "response" || data.content) {
          addMessage({
            id: crypto.randomUUID(),
            role: "assistant",
            content: data.content || data.response || JSON.stringify(data),
            timestamp: Date.now()
          });
        }
      } catch {
        addMessage({
          id: crypto.randomUUID(),
          role: "assistant",
          content: event.data,
          timestamp: Date.now()
        });
      }
    };
    
    ws.onclose = () => {
      updateStatus("disconnected");
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: "WebSocket connection closed. Will retry in 5 seconds...",
        timestamp: Date.now()
      });
      setTimeout(connectWebSocket, 5000);
    };
    
    ws.onerror = () => {
      updateStatus("disconnected");
    };
  } catch (error) {
    updateStatus("disconnected");
  }
}

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const content = messageInput.value.trim();
  if (content) {
    sendMessage(content);
  }
});

window.addEventListener("DOMContentLoaded", () => {
  connectWebSocket();
  
  setTimeout(() => {
    if (connectionStatus.textContent === "Connecting...") {
      addMessage({
        id: crypto.randomUUID(),
        role: "system",
        content: "Could not connect to WebSocket. Try sending a message to use HTTP fallback.",
        timestamp: Date.now()
      });
    }
  }, 3000);
});
