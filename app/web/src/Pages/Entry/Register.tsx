import { useNavigate } from 'react-router';
import { useState, type FormEvent } from 'react';
import GoogleAuthButton from './GoogleAuthButton';
import { api, TOKEN_KEY } from '../../api';

function Register() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);


  const handleRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (password !== confirm) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    setLoading(true);

    try {
      const result = await api.register(email.trim(), username.trim(), password);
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
          Register
        </div>
        <form className="flex flex-col items-center w-full gap-10" onSubmit={handleRegister}>
          <input
            id="username"
            type="username"
            required
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            placeholder="Name"
            className="flex flex-1 rounded-xl p-5 w-2/3 h-7 border-2 text-text border-text"
          />

          <input
            id="email"
            type="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="Email"
            className="flex flex-1 rounded-xl p-5 w-2/3 h-7 border-2 text-text border-text"
          />

          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="Password"
            className="flex flex-1 rounded-xl p-5 w-2/3 h-7 border-2 text-text border-text"
          />

          <input
            id="passwordConfirm"
            type="password"
            required
            value={confirm}
            onChange={(event) => setConfirm(event.target.value)}
            placeholder="Confirm password"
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
            {loading ? "Création..." : "Register"}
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

export default Register;
