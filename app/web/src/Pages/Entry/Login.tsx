import { useNavigate } from 'react-router';
import { useState, type FormEvent } from 'react';
import GoogleAuthButton from './GoogleAuthButton';
import { api, TOKEN_KEY } from '../../api';

function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    setLoading(true);
    try {
      const result = await api.login(email.trim(), password);
      sessionStorage.setItem(TOKEN_KEY, result.token);
      navigate("/home");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Une erreur inattendue est survenue.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-temp-dark bg-bg flex items-center justify-center">
      <div className="flex flex-col w-3/9 min-h-125 bg-bg-secondary rounded-xl p-8 shadow-2xl inset-shadow-2xs gap-15">
        <div className="w2/4 h-full text-text text-center text-3xl">
          Login
        </div>
        <form className="flex flex-col items-center w-full gap-10" onSubmit={handleLogin}>

          <input
            id="email"
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="flex flex-1 rounded-xl p-5 w-2/3 h-7 border-2 text-text border-text"
          />

          <input
            id="password"
            type="password"
            required
            placeholder="Password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="flex flex-1 rounded-xl p-5 w-2/3 h-7 border-2 text-text border-text"
          />

          {error && (
            <p
              role="alert"
              className="w-2/3 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-red-200 text-center"
            >
              {error}
            </p>
          )}

          <button
            disabled={loading}
            className='flex-row flex text-text shadow-xs shadow-white gap-2 cursor-pointer bg-bg rounded-2xl hover:scale-[1.20] duration-500 transition-all p-2.5 w-2/5 justify-center items-center text-2xl disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:scale-100'
            type="submit"
          >
            {loading ? "Connexion..." : "Login"}
          </button>
          <div className="flex w-2/3 items-center gap-4 text-sm text-text/70">
            <span className="h-px flex-1 bg-text/30" />
            <span>ou</span>
            <span className="h-px flex-1 bg-text/30" />
          </div>
          </form>
          <GoogleAuthButton />
        </div>

    </div>
  )
};

export default Login
