
const API_URL = "http://localhost:5000/api";

async function handleResponse(response) {
  const contentType = response.headers.get("content-type") || "";

  if (!contentType.includes("application/json")) {
    const body = await response.text();
    console.error("Non-JSON API response:", body);
    throw new Error(
      `Server returned a non-JSON response (HTTP ${response.status}). Check your backend routes.`
    );
  }

  const result = await response.json();

  if (!response.ok || result.success === false) {
    throw new Error(result.message || `Request failed (${response.status})`);
  }

  return result;
}

export async function getClients() {
  const response = await fetch(`${API_URL}/clients`);
  const result = await handleResponse(response);
  return Array.isArray(result.data) ? result.data : result;
}

export async function createClient(client) {
  const response = await fetch(`${API_URL}/clients`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(client),
  });

  const result = await handleResponse(response);
  return result.data ?? result;
}

export async function updateClient(id, client) {
  if (!id) {
    throw new Error("Client ID is missing.");
  }

  const response = await fetch(
    `${API_URL}/clients/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        clientCode: client.clientCode,
        name: client.name,
        category: client.category,
      }),
    }
  );

  const result = await handleResponse(response);
  return result.data ?? result;
}

export async function deleteClient(id) {
  if (!id) {
    throw new Error("Client ID is missing.");
  }

  const response = await fetch(
    `${API_URL}/clients/${encodeURIComponent(id)}`,
    { method: "DELETE" }
  );

  return await handleResponse(response);
}
