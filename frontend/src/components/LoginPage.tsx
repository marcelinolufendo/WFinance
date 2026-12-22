import { useState } from "react";
import { login, saveToken } from "../api";
import { Button, Field } from "../ui";

export function LoginPage({ onLogin }: { onLogin: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await login(username, password);
      saveToken(data.token);
      onLogin(data.username);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao autenticar");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="login-page">
      <form className="sheet" style={{ maxWidth: 360 }} onSubmit={handleSubmit}>
        <img src="/wfinance-logo.svg" alt="WFinance" style={{ height: 44, alignSelf: "flex-start" }} />
        <h1>Entrar</h1>
        <span className="muted">Conversas, encomendas e entregas num só lugar.</span>
        <Field label="Utilizador">
          <input className="search" value={username} onChange={(e) => setUsername(e.target.value)} required autoFocus autoComplete="username" />
        </Field>
        <Field label="Palavra-passe">
          <input className="search" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        </Field>
        {error && <span className="error" role="alert">{error}</span>}
        <Button variant="primary" type="submit" disabled={loading}>{loading ? "A entrar…" : "Entrar"}</Button>
      </form>
    </main>
  );
}
