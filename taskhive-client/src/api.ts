const API_BASE = "http://localhost:5288"; // replace with your dotnet run https port

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        credentials: "include" // IMPORTANT: cookies
    });

    if (!res.ok) {
        const text = await res.text();
        throw new Error(text || res.statusText);
    }

    if (res.status === 204) return undefined as T;
    return res.json() as Promise<T>;
}