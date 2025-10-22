// utils.js
export function showToast(msg, type="info", duration=2500) {
  const toast = document.getElementById("toast") || createToast();
  toast.textContent = msg;
  toast.className = "toast show " + type;
  setTimeout(() => (toast.className = "toast"), duration);
}

function createToast() {
  const div = document.createElement("div");
  div.id = "toast";
  div.className = "toast";
  document.body.appendChild(div);
  return div;
}
